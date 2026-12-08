import mongoose from "mongoose";
import AgentLog from "../models/AgentLog.js";
import Item from "../models/Item.js";
import Match from "../models/Match.js";
import Notification from "../models/Notification.js";
import Verification from "../models/Verification.js";
import { generateQuestions, gradeAnswers } from "../agents/verificationAgent.js";

const MAX_ATTEMPTS = 2;
const LOCK_DURATION_MS = 24 * 60 * 60 * 1000;

const logVerificationStep = async ({ itemId, action, summary, startTime }) => {
  try {
    await AgentLog.create({
      itemId,
      agent: "verificationAgent",
      action,
      summary,
      durationMs: Math.max(0, Date.now() - startTime),
    });
  } catch (error) {
    console.error("[Verification] Failed to log AgentLog:", error.message);
  }
};

const loadMatchForClaimant = async (matchId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(matchId)) {
    return { errorStatus: 400, errorMessage: "Invalid match ID" };
  }

  const match = await Match.findById(matchId)
    .populate("lostItemId")
    .populate("foundItemId");

  if (!match || !match.lostItemId || !match.foundItemId) {
    return { errorStatus: 404, errorMessage: "Match not found" };
  }

  if (match.lostItemId.ownerId.toString() !== userId) {
    return { errorStatus: 403, errorMessage: "Only the lost-item owner can verify ownership" };
  }

  return { match };
};

// POST /api/matches/:id/verify/start
export const startVerification = async (req, res) => {
  const startTime = Date.now();
  try {
    const { match, errorStatus, errorMessage } = await loadMatchForClaimant(
      req.params.id,
      req.authUser.id
    );
    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    let verification = await Verification.findOne({
      matchId: match._id,
      claimantId: req.authUser.id,
    });

    const now = new Date();
    if (verification?.status === "locked" && verification.lockedUntil && verification.lockedUntil > now) {
      return res.status(423).json({
        message: "Verification locked for 24 hours after too many failed attempts.",
        status: "locked",
        lockedUntil: verification.lockedUntil,
        attempts: verification.attempts,
        attemptsRemaining: 0,
      });
    }

    if (verification?.status === "passed" || match.status === "verified") {
      return res.status(200).json({
        verificationId: verification?._id,
        matchId: match._id,
        status: "passed",
        questions: verification?.questions || [],
        attempts: verification?.attempts ?? 0,
        attemptsRemaining: Math.max(0, MAX_ATTEMPTS - (verification?.attempts ?? 0)),
        lockedUntil: null,
      });
    }

    if (verification && verification.status === "locked" && (!verification.lockedUntil || verification.lockedUntil <= now)) {
      verification.attempts = 0;
      verification.status = "pending";
      verification.lockedUntil = null;
      verification.questions = await generateQuestions(match);
      await verification.save();
    } else if (!verification) {
      const questions = await generateQuestions(match);
      verification = await Verification.create({
        matchId: match._id,
        claimantId: req.authUser.id,
        questions,
        attempts: 0,
        status: "pending",
      });
    } else if (!verification.questions?.length) {
      verification.questions = await generateQuestions(match);
      await verification.save();
    }

    await logVerificationStep({
      itemId: match.lostItemId._id,
      action: "generate_questions",
      summary: `Prepared ${verification.questions.length} ownership questions for match ${match._id}`,
      startTime,
    });

    return res.status(200).json({
      verificationId: verification._id,
      matchId: match._id,
      status: verification.status,
      questions: verification.questions,
      attempts: verification.attempts,
      attemptsRemaining: Math.max(0, MAX_ATTEMPTS - verification.attempts),
      lockedUntil: verification.lockedUntil,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/matches/:id/verify/answer
export const submitVerificationAnswers = async (req, res) => {
  const startTime = Date.now();
  try {
    const { match, errorStatus, errorMessage } = await loadMatchForClaimant(
      req.params.id,
      req.authUser.id
    );
    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    const verification = await Verification.findOne({
      matchId: match._id,
      claimantId: req.authUser.id,
    });

    if (!verification || !verification.questions?.length) {
      return res.status(400).json({ message: "Verification has not been started yet" });
    }

    const now = new Date();
    if (verification.status === "locked" && verification.lockedUntil && verification.lockedUntil > now) {
      return res.status(423).json({
        message: "Verification locked for 24 hours after too many failed attempts.",
        status: "locked",
        lockedUntil: verification.lockedUntil,
        attempts: verification.attempts,
        attemptsRemaining: 0,
      });
    }

    if (verification.status === "locked" && (!verification.lockedUntil || verification.lockedUntil <= now)) {
      verification.attempts = 0;
      verification.status = "pending";
      verification.lockedUntil = null;
    }

    if (verification.status === "passed" || match.status === "verified") {
      return res.status(200).json({
        status: "passed",
        passed: true,
        attempts: verification.attempts,
        attemptsRemaining: Math.max(0, MAX_ATTEMPTS - verification.attempts),
        contact: {
          contactName: match.foundItemId.contactName || "",
          contactPhone: match.foundItemId.contactPhone || "",
          collectFrom: match.foundItemId.collectFrom || "",
        },
      });
    }

    const rawAnswers = req.body?.answers;
    if (!Array.isArray(rawAnswers) || rawAnswers.length < verification.questions.length) {
      return res.status(400).json({ message: "Please provide answers for all 3 verification questions" });
    }

    const pairs = verification.questions.map((q, idx) => {
      const provided = rawAnswers.find((a) => a?.id === q.id) ?? rawAnswers[idx];
      const answerText = typeof provided === "string" ? provided.trim() : String(provided?.answer || "").trim();
      return { id: q.id, question: q.text, answer: answerText };
    });

    if (pairs.some((p) => !p.answer)) {
      return res.status(400).json({ message: "All 3 answers must be non-empty" });
    }

    const grade = await gradeAnswers(match, pairs);
    verification.attempts += 1;

    if (grade.passed) {
      verification.status = "passed";
      verification.lockedUntil = null;
      await verification.save();

      match.status = "verified";
      await match.save();

      await Notification.findOneAndUpdate(
        { userId: match.foundItemId.ownerId, matchId: match._id },
        {
          $set: {
            message: `Ownership verified for "${match.foundItemId.title}". The claimant can now contact you to arrange return.`,
            read: false,
            createdAt: new Date(),
          },
        },
        { upsert: true }
      );

      await logVerificationStep({
        itemId: match.lostItemId._id,
        action: "verify_passed",
        summary: `Claimant passed ownership verification (${Math.round(grade.confidence * 100)}% confidence)`,
        startTime,
      });

      return res.status(200).json({
        status: "passed",
        passed: true,
        perQuestion: grade.perQuestion,
        confidence: grade.confidence,
        attempts: verification.attempts,
        attemptsRemaining: Math.max(0, MAX_ATTEMPTS - verification.attempts),
        lockedUntil: null,
        contact: {
          contactName: match.foundItemId.contactName || "",
          contactPhone: match.foundItemId.contactPhone || "",
          collectFrom: match.foundItemId.collectFrom || "",
        },
      });
    }

    if (verification.attempts >= MAX_ATTEMPTS) {
      verification.status = "locked";
      verification.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS);
    } else {
      verification.status = "failed";
    }
    await verification.save();

    await logVerificationStep({
      itemId: match.lostItemId._id,
      action: verification.status === "locked" ? "verify_locked" : "verify_failed",
      summary: `Ownership verification failed (attempt ${verification.attempts}/${MAX_ATTEMPTS}, status: ${verification.status})`,
      startTime,
    });

    return res.status(200).json({
      status: verification.status,
      passed: false,
      perQuestion: grade.perQuestion,
      confidence: grade.confidence,
      attempts: verification.attempts,
      attemptsRemaining: Math.max(0, MAX_ATTEMPTS - verification.attempts),
      lockedUntil: verification.lockedUntil,
      message:
        verification.status === "locked"
          ? "Maximum verification attempts reached. Locked for 24 hours."
          : "Answers did not sufficiently match. Please try again.",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/matches/:id/contact (claimant only, after match is verified)
export const getVerifiedFinderContact = async (req, res) => {
  try {
    const { match, errorStatus, errorMessage } = await loadMatchForClaimant(
      req.params.id,
      req.authUser.id
    );
    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    if (match.status !== "verified") {
      return res.status(403).json({
        message: "Ownership verification must be passed before viewing contact details",
      });
    }

    return res.status(200).json({
      matchId: match._id,
      status: match.status,
      contactName: match.foundItemId.contactName || "",
      contactPhone: match.foundItemId.contactPhone || "",
      collectFrom: match.foundItemId.collectFrom || "",
      lostItemStatus: match.lostItemId.status || "open",
      foundItemStatus: match.foundItemId.status || "open",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/matches/:id/mark-returned
export const markMatchReturned = async (req, res) => {
  const startTime = Date.now();
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid match ID" });
    }

    const match = await Match.findById(req.params.id)
      .populate("lostItemId")
      .populate("foundItemId");

    if (!match || !match.lostItemId || !match.foundItemId) {
      return res.status(404).json({ message: "Match not found" });
    }

    const userId = req.authUser.id;
    const isParticipant =
      match.lostItemId.ownerId.toString() === userId ||
      match.foundItemId.ownerId.toString() === userId;

    if (!isParticipant) {
      return res.status(403).json({ message: "Not authorized" });
    }

    if (match.status !== "verified") {
      return res.status(400).json({ message: "Match must be verified before marking as returned" });
    }

    await Item.updateMany(
      { _id: { $in: [match.lostItemId._id, match.foundItemId._id] } },
      { $set: { status: "claimed" } }
    );

    await logVerificationStep({
      itemId: match.lostItemId._id,
      action: "marked_returned",
      summary: "Both lost and found items marked as claimed",
      startTime,
    });

    return res.status(200).json({
      message: "Both items marked as claimed",
      matchId: match._id,
      itemStatus: "claimed",
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
