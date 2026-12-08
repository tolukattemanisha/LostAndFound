import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import Item from "../models/Item.js";
import { sanitizePublicText } from "../utils/privacy.js";

const VERIFY_MODEL = "gemini-2.5-flash";

const questionsResponseSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.preprocess((v, ctx) => (v ? String(v) : `q${ctx?.path?.[1] ?? 1}`), z.string()),
        text: z.string().min(5),
      })
    )
    .length(3),
});

const gradeResponseSchema = z.object({
  perQuestion: z
    .array(
      z.object({
        pass: z.preprocess((v) => Boolean(v), z.boolean()),
        reason: z.preprocess((v) => (v == null ? "" : String(v)), z.string()),
      })
    )
    .min(1),
  passed: z.preprocess((v) => Boolean(v), z.boolean()),
  confidence: z.preprocess((v) => {
    const n = Number(v);
    return Number.isNaN(n) ? 0 : Math.min(1, Math.max(0, n));
  }, z.number().min(0).max(1)),
});

const stripCodeFences = (rawText) => {
  const trimmed = String(rawText || "").trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
};

const FALLBACK_QUESTIONS = [
  { id: "q1", text: "Describe any unique marks, stickers, scratches, or damage on this item." },
  { id: "q2", text: "What specific text, serial suffix, wallpaper, or contents are associated with the item?" },
  { id: "q3", text: "Approximately when and in what exact area did you lose the item?" },
];

const loadFoundItemWithSecrets = async (match) => {
  const foundId = match?.foundItemId?._id || match?.foundItemId;
  if (!foundId) return null;
  return Item.findById(foundId).select("+privateDetails");
};

const buildPrivateContext = (foundItem) => {
  const ai = foundItem?.aiAttributes || {};
  return {
    title: foundItem?.title || "",
    description: foundItem?.description || "",
    locationText: foundItem?.locationText || foundItem?.reportedAt || "",
    eventTime: foundItem?.eventTime || "",
    privateDetails: foundItem?.privateDetails || "",
    visibleText: ai.visibleText || "",
    distinguishingFeatures: Array.isArray(ai.distinguishingFeatures) ? ai.distinguishingFeatures : [],
    brand: ai.brand || "",
    material: ai.material || "",
    colors: Array.isArray(ai.colors) ? ai.colors : [],
  };
};

/**
 * Generates 3 non-leading ownership verification questions from a found item's
 * private details and non-public AI attributes without leaking answers.
 */
export const generateQuestions = async (match) => {
  const foundItem = await loadFoundItemWithSecrets(match);
  if (!foundItem) {
    return FALLBACK_QUESTIONS.map((q) => ({ ...q }));
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return FALLBACK_QUESTIONS.map((q) => ({ ...q }));
  }

  const ctx = buildPrivateContext(foundItem);
  const prompt = `You are an ownership verification agent for a campus Lost & Found platform.
Given the FOUND item's private and non-public details below, write EXACTLY 3 specific questions that only the true owner could answer.
CRITICAL RULES:
- Base questions on privateDetails, visibleText, and distinguishingFeatures when available.
- NEVER reveal, quote, or hint at the expected answers inside any question.
- Do not include ID numbers, names, phone numbers, or verbatim secret strings in the questions.
- Return ONLY JSON in this exact shape (no markdown fences):
{"questions":[{"id":"q1","text":"..."},{"id":"q2","text":"..."},{"id":"q3","text":"..."}]}

Found item context:
${JSON.stringify(ctx)}`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: VERIFY_MODEL,
      contents: prompt,
    });
    const cleaned = stripCodeFences(response?.text ?? "");
    const parsed = JSON.parse(cleaned);
    const validated = questionsResponseSchema.safeParse(parsed);
    if (!validated.success) {
      return FALLBACK_QUESTIONS.map((q) => ({ ...q }));
    }

    return validated.data.questions.map((q, idx) => ({
      id: `q${idx + 1}`,
      text: sanitizePublicText(q.text, [foundItem]),
    }));
  } catch (error) {
    console.error("[VerificationAgent] generateQuestions failed:", error?.message || error);
    return FALLBACK_QUESTIONS.map((q) => ({ ...q }));
  }
};

/**
 * Grades a claimant's answers against the found item's private details and
 * non-public attributes using Gemini, enforcing >=2/3 pass and redacted reasons.
 */
export const gradeAnswers = async (match, questionAnswerPairs) => {
  const foundItem = await loadFoundItemWithSecrets(match);
  const pairs = Array.isArray(questionAnswerPairs) ? questionAnswerPairs : [];
  const fallbackGrade = {
    perQuestion: pairs.map(() => ({
      pass: false,
      reason: "Verification could not be completed automatically.",
    })),
    passed: false,
    confidence: 0,
  };

  if (!foundItem || pairs.length === 0) {
    return fallbackGrade;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return fallbackGrade;
  }

  const ctx = buildPrivateContext(foundItem);
  const prompt = `You are an ownership verification grader for a Lost & Found system.
Compare the claimant's answers against the FOUND item's privateDetails and AI attributes.
CRITICAL RULES:
- Grade each question fairly (allow minor phrasing differences or partial detail if clearly consistent).
- "passed" must be true if and only if at least 2 of 3 answers pass.
- In "reason", NEVER quote or reveal the expected answer, privateDetails, or visibleText verbatim. Explain generally (e.g. "Matches the recorded detail" or "Does not match the item's markings").
- Return ONLY JSON in this exact shape (no markdown fences):
{"perQuestion":[{"pass":boolean,"reason":"..."}],"passed":boolean,"confidence":0.0}

Found item ground truth:
${JSON.stringify(ctx)}

Claimant Q&A:
${JSON.stringify(pairs)}`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: VERIFY_MODEL,
      contents: prompt,
    });
    const cleaned = stripCodeFences(response?.text ?? "");
    const parsed = JSON.parse(cleaned);
    const validated = gradeResponseSchema.safeParse(parsed);
    if (!validated.success) {
      return fallbackGrade;
    }

    const sanitizedPerQuestion = validated.data.perQuestion
      .slice(0, pairs.length)
      .map((entry) => ({
        pass: Boolean(entry.pass),
        reason: sanitizePublicText(entry.reason, [foundItem]) || "Evaluated.",
      }));

    while (sanitizedPerQuestion.length < pairs.length) {
      sanitizedPerQuestion.push({ pass: false, reason: "Insufficient detail provided." });
    }

    const passCount = sanitizedPerQuestion.filter((q) => q.pass).length;
    return {
      perQuestion: sanitizedPerQuestion,
      passed: passCount >= 2,
      confidence: validated.data.confidence,
    };
  } catch (error) {
    console.error("[VerificationAgent] gradeAnswers failed:", error?.message || error);
    return fallbackGrade;
  }
};
