import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticateToken } from "../middleware/auth.js";
import { findMatchesForItem } from "../controllers/matchController.js";
import {
  getVerifiedFinderContact,
  startVerification,
  submitVerificationAnswers,
} from "../controllers/verificationController.js";
import { generateQuestions, gradeAnswers } from "../agents/verificationAgent.js";
import Item from "../models/Item.js";
import Match from "../models/Match.js";
import Verification from "../models/Verification.js";
import AgentLog from "../models/AgentLog.js";
import Notification from "../models/Notification.js";
import { GoogleGenAI } from "@google/genai";

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(),
}));

const makeRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe("Auth, Ownership & Verification Agent Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "mock-gemini-key";
  });

  it("12. authenticateToken returns 401 when no token is provided", () => {
    const req = { header: vi.fn().mockReturnValue(undefined) };
    const res = makeRes();
    const next = vi.fn();

    authenticateToken(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe("No token provided");
    expect(next).not.toHaveBeenCalled();
  });

  it("13. authenticateToken returns 401 for malformed token header", () => {
    const req = { header: vi.fn().mockReturnValue("Bearer") };
    const res = makeRes();
    const next = vi.fn();

    authenticateToken(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe("Malformed token");
  });

  it("14. findMatchesForItem returns 403 when caller does not own the item", async () => {
    vi.spyOn(Item, "findById").mockResolvedValue({
      _id: "item-1",
      ownerId: { toString: () => "owner-A" },
    });

    const req = { params: { id: "item-1" }, authUser: { id: "other-user" } };
    const res = makeRes();

    await findMatchesForItem(req, res);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toBe("Not authorized");
  });

  it("15. startVerification returns 403 when caller does not own the lost item", async () => {
    const validMatchId = "507f1f77bcf86cd799439011";
    const populateFound = vi.fn().mockResolvedValue({
      _id: validMatchId,
      lostItemId: { _id: "l1", ownerId: { toString: () => "lost-owner" } },
      foundItemId: { _id: "f1", ownerId: { toString: () => "found-owner" } },
    });
    vi.spyOn(Match, "findById").mockReturnValue({
      populate: vi.fn().mockReturnValue({ populate: populateFound }),
    });

    const req = { params: { id: validMatchId }, authUser: { id: "found-owner" } };
    const res = makeRes();

    await startVerification(req, res);
    expect(res.statusCode).toBe(403);
  });

  it("16. generateQuestions returns 3 sanitized questions using mocked Gemini", async () => {
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: "f1",
        title: "Silver Watch",
        privateDetails: "Engraved MK2026 on back",
        aiAttributes: { visibleText: "MK2026", distinguishingFeatures: ["blue scratch"] },
      }),
    });

    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: '```json\n{"questions":[{"id":"q1","text":"What engraving is on the back?"},{"id":"q2","text":"Where is the scratch located?"},{"id":"q3","text":"What colour is the strap?"}]}\n```',
          }),
        },
      };
    });

    const questions = await generateQuestions({ foundItemId: "f1" });
    expect(questions).toHaveLength(3);
    expect(questions[0].text).toBe("What engraving is on the back?");
    expect(questions[0].text).not.toContain("MK2026");
  });

  it("17. gradeAnswers passes when >= 2 of 3 questions pass and redacts secret strings", async () => {
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: "f1",
        privateDetails: "SecretCode99",
        aiAttributes: { visibleText: "SecretCode99" },
      }),
    });

    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: JSON.stringify({
              perQuestion: [
                { pass: true, reason: "Matches SecretCode99" },
                { pass: true, reason: "Matches mark location" },
                { pass: false, reason: "Color slightly off" },
              ],
              passed: true,
              confidence: 0.88,
            }),
          }),
        },
      };
    });

    const result = await gradeAnswers({ foundItemId: "f1" }, [
      { id: "q1", question: "Q1", answer: "SecretCode99" },
      { id: "q2", question: "Q2", answer: "Back corner" },
      { id: "q3", question: "Q3", answer: "Red" },
    ]);

    expect(result.passed).toBe(true);
    expect(result.perQuestion[0].reason).not.toContain("SecretCode99");
  });

  it("18. gradeAnswers fails on partial (1 of 3) even if model sets passed=true", async () => {
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: "f1", privateDetails: "Sticker" }),
    });

    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: JSON.stringify({
              perQuestion: [
                { pass: true, reason: "Correct" },
                { pass: false, reason: "Wrong" },
                { pass: false, reason: "Wrong" },
              ],
              passed: true,
              confidence: 0.4,
            }),
          }),
        },
      };
    });

    const result = await gradeAnswers({ foundItemId: "f1" }, [
      { id: "q1", question: "Q1", answer: "A1" },
      { id: "q2", question: "Q2", answer: "A2" },
      { id: "q3", question: "Q3", answer: "A3" },
    ]);

    expect(result.passed).toBe(false);
  });

  it("19. submitVerificationAnswers marks Match verified, returns contact, and notifies finder on pass", async () => {
    const matchId = "507f1f77bcf86cd799439012";
    const matchSave = vi.fn().mockResolvedValue(true);
    const matchDoc = {
      _id: matchId,
      status: "pending",
      lostItemId: { _id: "l1", ownerId: { toString: () => "claimant-1" } },
      foundItemId: {
        _id: "f1",
        title: "Watch",
        ownerId: "finder-1",
        contactName: "Ravi",
        contactPhone: "9876500001",
        collectFrom: "Reception",
      },
      save: matchSave,
    };

    vi.spyOn(Match, "findById").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockResolvedValue(matchDoc),
      }),
    });

    const verificationDoc = {
      _id: "v1",
      attempts: 0,
      status: "pending",
      lockedUntil: null,
      questions: [
        { id: "q1", text: "Q1" },
        { id: "q2", text: "Q2" },
        { id: "q3", text: "Q3" },
      ],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Verification, "findOne").mockResolvedValue(verificationDoc);
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: "f1", privateDetails: "Star sticker" }),
    });
    const notifSpy = vi.spyOn(Notification, "findOneAndUpdate").mockResolvedValue({});
    vi.spyOn(AgentLog, "create").mockResolvedValue({});

    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: JSON.stringify({
              perQuestion: [
                { pass: true, reason: "Matches" },
                { pass: true, reason: "Matches" },
                { pass: true, reason: "Matches" },
              ],
              passed: true,
              confidence: 0.95,
            }),
          }),
        },
      };
    });

    const req = {
      params: { id: matchId },
      authUser: { id: "claimant-1" },
      body: { answers: ["Star sticker", "Silver", "Lobby"] },
    };
    const res = makeRes();

    await submitVerificationAnswers(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.passed).toBe(true);
    expect(res.body.status).toBe("passed");
    expect(res.body.contact).toEqual({
      contactName: "Ravi",
      contactPhone: "9876500001",
      collectFrom: "Reception",
    });
    expect(matchDoc.status).toBe("verified");
    expect(notifSpy).toHaveBeenCalled();
  });

  it("20. submitVerificationAnswers locks for 24h after 2nd failed attempt", async () => {
    const matchId = "507f1f77bcf86cd799439013";
    const matchDoc = {
      _id: matchId,
      status: "pending",
      lostItemId: { _id: "l1", ownerId: { toString: () => "claimant-1" } },
      foundItemId: { _id: "f1", ownerId: "finder-1" },
    };

    vi.spyOn(Match, "findById").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockResolvedValue(matchDoc),
      }),
    });

    const verificationDoc = {
      _id: "v2",
      attempts: 1,
      status: "failed",
      lockedUntil: null,
      questions: [
        { id: "q1", text: "Q1" },
        { id: "q2", text: "Q2" },
        { id: "q3", text: "Q3" },
      ],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Verification, "findOne").mockResolvedValue(verificationDoc);
    vi.spyOn(Item, "findById").mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: "f1", privateDetails: "Secret" }),
    });
    vi.spyOn(AgentLog, "create").mockResolvedValue({});

    GoogleGenAI.mockImplementation(function () {
      return {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: JSON.stringify({
              perQuestion: [
                { pass: false, reason: "Wrong" },
                { pass: false, reason: "Wrong" },
                { pass: false, reason: "Wrong" },
              ],
              passed: false,
              confidence: 0.1,
            }),
          }),
        },
      };
    });

    const req = {
      params: { id: matchId },
      authUser: { id: "claimant-1" },
      body: { answers: ["a", "b", "c"] },
    };
    const res = makeRes();

    await submitVerificationAnswers(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.passed).toBe(false);
    expect(res.body.status).toBe("locked");
    expect(res.body.attemptsRemaining).toBe(0);
    expect(res.body.lockedUntil).toBeInstanceOf(Date);
  });

  it("21. startVerification returns 423 when verification is currently locked", async () => {
    const matchId = "507f1f77bcf86cd799439014";
    vi.spyOn(Match, "findById").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockResolvedValue({
          _id: matchId,
          lostItemId: { _id: "l1", ownerId: { toString: () => "claimant-1" } },
          foundItemId: { _id: "f1" },
        }),
      }),
    });
    vi.spyOn(Verification, "findOne").mockResolvedValue({
      status: "locked",
      attempts: 2,
      lockedUntil: new Date(Date.now() + 60 * 60 * 1000),
    });

    const req = { params: { id: matchId }, authUser: { id: "claimant-1" } };
    const res = makeRes();

    await startVerification(req, res);
    expect(res.statusCode).toBe(423);
    expect(res.body.status).toBe("locked");
  });

  it("22. getVerifiedFinderContact blocks unverified match with 403", async () => {
    const matchId = "507f1f77bcf86cd799439015";
    vi.spyOn(Match, "findById").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockResolvedValue({
          _id: matchId,
          status: "pending",
          lostItemId: { _id: "l1", ownerId: { toString: () => "claimant-1" } },
          foundItemId: { _id: "f1", contactPhone: "9999999999" },
        }),
      }),
    });

    const req = { params: { id: matchId }, authUser: { id: "claimant-1" } };
    const res = makeRes();

    await getVerifiedFinderContact(req, res);
    expect(res.statusCode).toBe(403);
    expect(res.body.contactPhone).toBeUndefined();
  });
});
