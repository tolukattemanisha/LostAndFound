import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import Item from "../models/Item.js";
import Match from "../models/Match.js";
import { UPLOADS_DIR } from "../uploads/upload.js";
import { ensureItemEmbedding } from "./embeddingService.js";

const COMPARE_MODEL = "gemini-2.5-flash";
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const STOPWORDS = new Set([
  "the", "and", "for", "with", "this", "that", "from", "near", "item",
  "found", "lost", "are", "was", "were", "has", "have", "into", "onto",
]);

const sanitizePublicText = (text, items = []) => {
  let out = String(text || "").trim();
  if (!out) return "";

  // Strip phone/ID-like digit runs (6+ digits) and emails
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted]");
  out = out.replace(/\b\d[\d\s-]{4,}\d\b/g, "[redacted]");

  // Strip any verbatim visibleText tokens >= 4 chars
  for (const item of items) {
    const vt = String(item?.aiAttributes?.visibleText || "").trim();
    if (!vt) continue;
    const tokens = vt.split(/[\s,;:/|]+/).filter((t) => t.length >= 4);
    for (const tok of tokens) {
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[redacted-text]");
    }
  }

  return out;
};

const imageVerdictSchema = z.object({
  sameItem: z.preprocess((v) => Boolean(v), z.boolean()),
  confidence: z.preprocess(
    (v) => {
      const n = Number(v);
      return Number.isNaN(n) ? 0 : Math.min(1, Math.max(0, n));
    },
    z.number().min(0).max(1)
  ),
  evidence: z.preprocess(
    (v) => (v == null ? "" : String(v)),
    z.string()
  ),
  differences: z.preprocess(
    (v) => (Array.isArray(v) ? v.map((d) => String(d ?? "").trim()).filter(Boolean) : []),
    z.array(z.string())
  ),
});

const FALLBACK_IMAGE_VERDICT = {
  sameItem: false,
  confidence: 0,
  evidence: "Image comparison unavailable",
  differences: [],
};

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const norm = (val) => String(val || "").trim().toLowerCase();

const tokenize = (text) => {
  const words = norm(text).match(/[a-z0-9]{2,}/g) || [];
  return new Set(words.filter((w) => !STOPWORDS.has(w)));
};

const diceSimilarity = (setA, setB) => {
  if (!setA.size || !setB.size) return 0;
  let shared = 0;
  for (const token of setA) {
    if (setB.has(token)) shared += 1;
  }
  return (2 * shared) / (setA.size + setB.size);
};

const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
};

const cleanLocation = (item) => {
  const raw = norm(item?.locationText || item?.reportedAt);
  if (!raw || raw === "lost" || raw === "found") return "";
  return raw;
};

const toUtcDayStart = (d) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
};

const computeLocalScore = (source, candidate) => {
  const catA = norm(source.aiAttributes?.category) || "other";
  const catB = norm(candidate.aiAttributes?.category) || "other";

  let categoryScore = 0;
  if (catA === catB && catA !== "other") {
    categoryScore = 20;
  } else if (catA === "other" && catB === "other") {
    categoryScore = 12;
  } else if (catA === "other" || catB === "other") {
    categoryScore = 8;
  }

  // Attributes (25): brand (8), colors (7), features (5), visibleText (5)
  const attrA = source.aiAttributes || {};
  const attrB = candidate.aiAttributes || {};
  const brandA = norm(attrA.brand);
  const brandB = norm(attrB.brand);
  const brandMismatch = Boolean(brandA && brandB && brandA !== brandB);

  let brandScore = 0;
  if (brandA && brandB && (brandA === brandB || brandA.includes(brandB) || brandB.includes(brandA))) {
    brandScore = 8;
  }

  const colorsA = new Set((attrA.colors || []).map(norm).filter(Boolean));
  const colorsB = new Set((attrB.colors || []).map(norm).filter(Boolean));
  const colorScore = Math.round(diceSimilarity(colorsA, colorsB) * 7);

  const featuresA = tokenize((attrA.distinguishingFeatures || []).join(" "));
  const featuresB = tokenize((attrB.distinguishingFeatures || []).join(" "));
  const featureScore = Math.round(diceSimilarity(featuresA, featuresB) * 5);

  const visA = tokenize(attrA.visibleText || "");
  const visB = tokenize(attrB.visibleText || "");
  const visibleTextScore = Math.round(diceSimilarity(visA, visB) * 5);

  const attributesScore = Math.min(25, brandScore + colorScore + featureScore + visibleTextScore);

  // Embedding cosine (25)
  const hasBothEmbeddings =
    Array.isArray(source.embedding) &&
    source.embedding.length > 0 &&
    Array.isArray(candidate.embedding) &&
    candidate.embedding.length > 0;
  const cos = hasBothEmbeddings
    ? Math.max(0, cosineSimilarity(source.embedding, candidate.embedding))
    : 0;
  const embeddingScore = Math.round(cos * 25);

  // Text keywords (10)
  const textA = tokenize(`${source.title || ""} ${source.description || ""}`);
  const textB = tokenize(`${candidate.title || ""} ${candidate.description || ""}`);
  const textScore = Math.round(diceSimilarity(textA, textB) * 10);

  // Time fit (10): found on or after lost
  const lostItem = source.type === "lost" ? source : candidate;
  const foundItem = source.type === "found" ? source : candidate;
  const lostDay = toUtcDayStart(lostItem.date || lostItem.createdAt);
  const foundDay = toUtcDayStart(foundItem.date || foundItem.createdAt);

  let timeScore = 5;
  if (lostDay !== null && foundDay !== null) {
    if (foundDay >= lostDay) {
      timeScore = 10;
    } else if (lostDay - foundDay <= 24 * 60 * 60 * 1000) {
      timeScore = 4;
    } else {
      timeScore = 0;
    }
  }

  // Location (10)
  const locA = cleanLocation(source);
  const locB = cleanLocation(candidate);
  let locationScore = 0;
  if (locA && locB) {
    if (locA === locB || locA.includes(locB) || locB.includes(locA)) {
      locationScore = 10;
    } else {
      locationScore = Math.round(diceSimilarity(tokenize(locA), tokenize(locB)) * 10);
    }
  }

  const total = categoryScore + attributesScore + embeddingScore + textScore + timeScore + locationScore;

  return {
    localScore: total,
    hasBothEmbeddings,
    brandMismatch,
    breakdown: {
      category: categoryScore,
      attributes: attributesScore,
      text: textScore,
      time: timeScore,
      location: locationScore,
      embedding: embeddingScore,
    },
  };
};

const stripCodeFences = (rawText) => {
  const trimmed = String(rawText || "").trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
};

const loadImageInlineData = async (imagePathOrUrl) => {
  if (!imagePathOrUrl) return null;
  try {
    if (imagePathOrUrl.startsWith("/uploads/")) {
      const safeFile = path.basename(imagePathOrUrl);
      const fullPath = path.join(UPLOADS_DIR, safeFile);
      const buf = await fs.readFile(fullPath);
      const ext = path.extname(safeFile).toLowerCase();
      return {
        inlineData: {
          mimeType: MIME_BY_EXT[ext] || "image/jpeg",
          data: buf.toString("base64"),
        },
      };
    }

    if (imagePathOrUrl.startsWith("http://") || imagePathOrUrl.startsWith("https://")) {
      const res = await fetch(imagePathOrUrl);
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      const contentType = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
      return {
        inlineData: {
          mimeType: contentType,
          data: buf.toString("base64"),
        },
      };
    }
    return null;
  } catch (error) {
    console.warn("[MatchingAgent] Could not load image:", error.message);
    return null;
  }
};

const COMPARE_IMAGES_PROMPT = `Are these the same physical item? Compare brand, colour, shape, logos, text, damage.
Do NOT include any ID numbers, personal names, phone numbers, or verbatim visible text in evidence or differences.
If they differ in logo, dial detail, strap, colour, or damage, set sameItem to false and list concise visual differences.
Return only JSON matching this exact shape (no markdown fences):
{"sameItem": boolean, "confidence": 0.0, "evidence": "one concise sentence", "differences": ["array of visual differences or empty"]}`;

const compareItemImages = async (itemA, itemB) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { ...FALLBACK_IMAGE_VERDICT };
  }

  const [imgA, imgB] = await Promise.all([
    loadImageInlineData(itemA.image),
    loadImageInlineData(itemB.image),
  ]);

  if (!imgA || !imgB) {
    return {
      sameItem: false,
      confidence: 0,
      evidence: "One or both item images were unavailable for visual comparison.",
      differences: [],
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: COMPARE_MODEL,
      contents: [imgA, imgB, COMPARE_IMAGES_PROMPT],
    });

    const rawText = response?.text ?? "";
    console.log("[MatchingAgent] Raw Gemini image comparison:", rawText);
    const cleaned = stripCodeFences(rawText);
    const parsed = JSON.parse(cleaned);
    const validated = imageVerdictSchema.safeParse(parsed);

    if (!validated.success) {
      console.error("[MatchingAgent] Image comparison Zod failed:", validated.error.flatten());
      return { ...FALLBACK_IMAGE_VERDICT };
    }

    return {
      sameItem: validated.data.sameItem,
      confidence: validated.data.confidence,
      evidence: sanitizePublicText(validated.data.evidence, [itemA, itemB]),
      differences: validated.data.differences
        .map((d) => sanitizePublicText(d, [itemA, itemB]))
        .filter(Boolean),
    };
  } catch (error) {
    console.error("[MatchingAgent] Image comparison failed:", error?.message || error);
    return { ...FALLBACK_IMAGE_VERDICT };
  }
};

export const findMatches = async (itemOrId) => {
  const itemId = itemOrId?._id || itemOrId;
  const source = await Item.findById(itemId).select("+embedding +embeddingText");

  if (!source || (source.status && source.status !== "open")) {
    console.log(
      `[MatchingAgent] Skip item ${itemId}: found=${Boolean(source)} status=${source?.status}`
    );
    return {
      candidatesCount: 0,
      comparedCount: 0,
      bestScore: 0,
      shortlistedCount: 0,
      matches: [],
      newMatches: [],
    };
  }

  if (!Array.isArray(source.embedding) || source.embedding.length === 0) {
    const embedded = await ensureItemEmbedding(source);
    source.embedding = embedded.embedding || [];
  }

  console.log(
    `[MatchingAgent] Source ${source._id} ("${source.title}") | type=${source.type} | status=${source.status || "open(unset)"} | owner=${source.ownerId} | cat=${source.aiAttributes?.category || "other"} | embedding=${Boolean(source.embedding?.length)}`
  );

  const oppositeType = source.type === "lost" ? "found" : "lost";
  const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);

  const totalPool = await Item.countDocuments({});
  const allOpposite = await Item.find({
    type: oppositeType,
  }).select("+embedding +embeddingText");

  const diffOwnerPool = allOpposite.filter(
    (cand) => String(cand.ownerId) !== String(source.ownerId)
  );
  const openPool = diffOwnerPool.filter(
    (cand) => (cand.status || "open") === "open"
  );
  const eligibleCandidates = [];

  for (const cand of allOpposite) {
    const reasons = [];
    const candStatus = cand.status || "open";
    if (String(cand.ownerId) === String(source.ownerId)) reasons.push("same_owner");
    if (candStatus !== "open") reasons.push(`status=${cand.status}`);
    const dt = new Date(cand.date || cand.createdAt);
    if (dt < cutoff) reasons.push(`date_outside_30d=${dt.toISOString()}`);

    const included = reasons.length === 0;
    console.log(
      `[MatchingAgent] Candidate ${cand._id} ("${cand.title}") | type=${cand.type} | status=${cand.status || "unset"} | owner=${cand.ownerId} | cat=${cand.aiAttributes?.category || "other"} | embedding=${Boolean(cand.embedding?.length)} | ${included ? "INCLUDED" : `EXCLUDED(${reasons.join(", ")})`}`
    );
    if (included) {
      eligibleCandidates.push(cand);
    }
  }

  console.log(
    `[MatchingAgent] Funnel: Pool ${totalPool} → opposite type ${allOpposite.length} → different owner ${diffOwnerPool.length} → status open ${openPool.length} → date window ${eligibleCandidates.length}`
  );

  // Generate missing embeddings on eligible candidates before scoring
  for (const cand of eligibleCandidates) {
    if (!Array.isArray(cand.embedding) || cand.embedding.length === 0) {
      const embedded = await ensureItemEmbedding(cand);
      cand.embedding = embedded.embedding || [];
    }
  }

  const scoredAll = eligibleCandidates
    .map((cand) => ({
      candidate: cand,
      ...computeLocalScore(source, cand),
    }))
    .sort((a, b) => b.localScore - a.localScore);

  for (const entry of scoredAll) {
    console.log(
      `[MatchingAgent] LocalScore for "${entry.candidate.title}" (${entry.candidate._id}): ${entry.localScore}/100 | breakdown=${JSON.stringify(entry.breakdown)} | bothEmbeddings=${entry.hasBothEmbeddings}`
    );
  }

  const shortlisted = scoredAll
    .filter((entry) => {
      const threshold = entry.hasBothEmbeddings ? 40 : 25;
      return entry.localScore > threshold;
    })
    .slice(0, 3);

  const matches = [];
  const newMatches = [];

  for (const entry of shortlisted) {
    const { candidate, localScore, brandMismatch, breakdown } = entry;
    const imageVerdict = await compareItemImages(source, candidate);

    let finalScore = Math.round(0.6 * localScore + 0.4 * (imageVerdict.confidence * 100));
    if (!imageVerdict.sameItem) {
      finalScore = Math.min(finalScore, 74);
    }
    if (brandMismatch) {
      finalScore = Math.min(finalScore, 40);
    }

    const lostItem = source.type === "lost" ? source : candidate;
    const foundItem = source.type === "found" ? source : candidate;

    const reasonParts = [
      `Local score ${localScore}/100`,
      `visual match ${Math.round(imageVerdict.confidence * 100)}%`,
    ];
    if (!imageVerdict.sameItem) {
      reasonParts.push("capped at 74 because visual comparison flagged differences");
    }
    if (brandMismatch) {
      reasonParts.push("capped at 40 due to brand mismatch");
    }

    const existing = await Match.findOne({
      lostItemId: lostItem._id,
      foundItemId: foundItem._id,
    });

    const matchDoc = await Match.findOneAndUpdate(
      { lostItemId: lostItem._id, foundItemId: foundItem._id },
      {
        $set: {
          score: finalScore,
          breakdown,
          reason: `${reasonParts.join("; ")}. ${imageVerdict.evidence || ""}`.trim(),
          imageVerdict,
        },
        $setOnInsert: {
          status: "pending",
          createdAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    matches.push(matchDoc);
    if (!existing) {
      newMatches.push({ match: matchDoc, lostItem, foundItem });
    }
  }

  await Item.updateOne(
    { _id: source._id },
    { $set: { lastMatchedAt: new Date() } }
  );

  const bestScore = matches.length > 0
    ? Math.max(...matches.map((m) => m.score))
    : (scoredAll[0]?.localScore || 0);

  return {
    candidatesCount: eligibleCandidates.length,
    comparedCount: eligibleCandidates.length,
    bestScore,
    shortlistedCount: shortlisted.length,
    matches,
    newMatches,
  };
};
