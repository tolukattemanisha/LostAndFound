import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const stringOrEmpty = z.preprocess(
  (val) => (val === null || val === undefined ? "" : String(val)),
  z.string()
);

const stringArrayOrEmpty = z.preprocess(
  (val) => (Array.isArray(val) ? val.map((item) => String(item ?? "").trim()).filter(Boolean) : []),
  z.array(z.string())
);

export const aiAttributesSchema = z.object({
  category: stringOrEmpty.transform((val) => val || "other"),
  subcategory: stringOrEmpty,
  colors: stringArrayOrEmpty,
  brand: stringOrEmpty,
  material: stringOrEmpty,
  condition: stringOrEmpty,
  distinguishingFeatures: stringArrayOrEmpty,
  visibleText: stringOrEmpty,
  suggestedTitle: stringOrEmpty,
  description: stringOrEmpty,
  confidence: z.preprocess(
    (val) => {
      const num = Number(val);
      if (Number.isNaN(num)) return 0;
      return Math.min(1, Math.max(0, num));
    },
    z.number().min(0).max(1)
  ),
});

export const createFallbackAiAttributes = () => ({
  category: "other",
  subcategory: "",
  colors: [],
  brand: "",
  material: "",
  condition: "",
  distinguishingFeatures: [],
  visibleText: "",
  suggestedTitle: "",
  description: "",
  confidence: 0,
});

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const stripCodeFences = (rawText) => {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
};

const INTAKE_PROMPT = `Analyze this image of a lost or found campus item.
Respond with ONLY a valid JSON object (no markdown fences, no extra text) matching this exact shape:
{
  "category": "string (e.g. id card, wallet, bank card, passport, electronics, accessories, documents, clothing, bags, keys, other)",
  "subcategory": "string (e.g. smartphone, water bottle, backpack, headphones)",
  "colors": ["array of dominant color strings"],
  "brand": "string (visible brand or empty string if unknown)",
  "material": "string (e.g. metal, plastic, leather, fabric, or empty string)",
  "condition": "string (e.g. new, good, worn, damaged, or empty string)",
  "distinguishingFeatures": ["array of notable marks, stickers, scratches, patterns, etc."],
  "visibleText": "string (any readable text/labels on the item, or empty string)",
  "suggestedTitle": "string (concise 3-7 word title for a lost & found listing)",
  "description": "string (clear 1-2 sentence description of the item)",
  "confidence": 0.0
}
confidence must be a number between 0 and 1.`;

const INTAKE_MODEL = "gemini-2.5-flash";

const loadImageForGemini = async (filePathOrUrl) => {
  if (filePathOrUrl.startsWith("http://") || filePathOrUrl.startsWith("https://")) {
    const res = await fetch(filePathOrUrl);
    if (!res.ok) {
      throw new Error(`Image fetch failed (${res.status})`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    const mimeType = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
    return { mimeType, data: buffer.toString("base64") };
  }

  const ext = path.extname(filePathOrUrl).toLowerCase();
  const mimeType = MIME_BY_EXT[ext] || "image/jpeg";
  const fileBuffer = await fs.readFile(filePathOrUrl);
  return { mimeType, data: fileBuffer.toString("base64") };
};

export const analyzeItemImage = async (filePath) => {
  if (!filePath) {
    return createFallbackAiAttributes();
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  console.log("[IntakeAgent] GEMINI_API_KEY loaded:", Boolean(apiKey), "| model:", INTAKE_MODEL);
  if (!apiKey) {
    console.warn("GEMINI_API_KEY is not set; returning fallback AI attributes.");
    return createFallbackAiAttributes();
  }

  try {
    const { mimeType, data: base64Data } = await loadImageForGemini(filePath);

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: INTAKE_MODEL,
      contents: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        INTAKE_PROMPT,
      ],
    });

    const rawText = response?.text ?? "";
    console.log("[IntakeAgent] Raw Gemini response:", rawText);
    const cleaned = stripCodeFences(rawText);
    const parsedJson = JSON.parse(cleaned);
    const validated = aiAttributesSchema.safeParse(parsedJson);

    if (!validated.success) {
      console.error("[IntakeAgent] Zod validation failed:", validated.error.flatten());
      return createFallbackAiAttributes();
    }

    return validated.data;
  } catch (error) {
    console.error("[IntakeAgent] Gemini call failed:", error?.status || "", error?.message || error);
    return createFallbackAiAttributes();
  }
};
