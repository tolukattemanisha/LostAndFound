import fs from "node:fs/promises";
import path from "node:path";
import { Jimp, JimpMime } from "jimp";
import { UPLOADS_DIR } from "../uploads/upload.js";
import { loadImageBytes } from "./imageLoader.js";

const BLUR_CACHE_DIR = path.join(UPLOADS_DIR, "blurred");

export const stripCodeFences = (rawText) => {
  const trimmed = String(rawText || "").trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
};

const COMMON_WORDS = new Set([
  "back", "front", "side", "left", "right", "under", "near", "inside", "outside",
  "with", "from", "have", "that", "this", "there", "black", "white", "blue",
  "green", "gold", "silver", "engraved", "sticker", "scratch", "label", "mark",
]);

export const sanitizePublicText = (text, items = []) => {
  let out = String(text || "").trim();
  if (!out) return "";

  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted]");
  out = out.replace(/\b\d[\d\s-]{4,}\d\b/g, "[redacted]");

  for (const item of items) {
    const contactSecrets = [
      String(item?.contactPhone || "").trim(),
      String(item?.contactName || "").trim(),
    ].filter(Boolean);

    for (const secret of contactSecrets) {
      const tokens = secret.split(/[\s,;:/|]+/).filter((t) => t.length >= 3);
      for (const tok of tokens) {
        const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[redacted]");
      }
    }

    const aiSecrets = [
      String(item?.aiAttributes?.visibleText || "").trim(),
      String(item?.privateDetails || "").trim(),
    ].filter(Boolean);

    for (const secret of aiSecrets) {
      if (secret.length >= 6) {
        const escapedFull = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        out = out.replace(new RegExp(escapedFull, "gi"), "[redacted]");
      }
      const tokens = secret.split(/[\s,;:/|]+/).filter((t) => {
        if (t.length < 4) return false;
        if (COMMON_WORDS.has(t.toLowerCase())) return false;
        return /\d/.test(t) || t.length >= 5;
      });
      for (const tok of tokens) {
        const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[redacted]");
      }
    }
  }

  return out;
};

const SENSITIVE_RULES = [
  {
    canonicalCategory: "id card",
    keywords: [
      "student id",
      "id card",
      "id-card",
      "identity card",
      "national id",
      "driver license",
      "drivers license",
      "driving license",
      "aadhaar",
      "pan card",
    ],
    resolveLabel: (text) => (text.includes("student") ? "Student ID card" : "ID card"),
  },
  {
    canonicalCategory: "bank card",
    keywords: ["bank card", "credit card", "debit card", "atm card", "visa card", "mastercard"],
    resolveLabel: () => "Bank card",
  },
  {
    canonicalCategory: "wallet",
    keywords: ["wallet", "purse"],
    resolveLabel: () => "Wallet",
  },
  {
    canonicalCategory: "passport",
    keywords: ["passport"],
    resolveLabel: () => "Passport",
  },
];

export const getSensitiveInfo = (item) => {
  const haystack = [
    item?.aiAttributes?.category,
    item?.aiAttributes?.subcategory,
    item?.title,
    item?.description,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  for (const rule of SENSITIVE_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return {
        isSensitive: true,
        canonicalCategory: rule.canonicalCategory,
        sensitiveLabel: rule.resolveLabel(haystack),
      };
    }
  }

  return {
    isSensitive: false,
    canonicalCategory: null,
    sensitiveLabel: "",
  };
};

export const maskSensitiveDescription = (item, sensitiveLabel) => {
  const action = item?.type === "lost" ? "lost" : "found";
  const location = (item?.locationText || item?.reportedAt || "").trim();
  return location
    ? `${sensitiveLabel} ${action} near ${location}`
    : `${sensitiveLabel} ${action} on campus`;
};

export const toPublicItemDTO = (item) => {
  const sensitive = getSensitiveInfo(item);
  const category = item?.aiAttributes?.category || sensitive.canonicalCategory || "other";
  const generalLocation = (item?.locationText || item?.reportedAt || "").trim();
  const publicImage = item?.image
    ? sensitive.isSensitive
      ? `/api/items/${item._id}/thumbnail`
      : item.image
    : "";

  return {
    _id: item._id,
    image: publicImage,
    title: item.title,
    category,
    description: sensitive.isSensitive
      ? maskSensitiveDescription(item, sensitive.sensitiveLabel)
      : item.description || "",
    type: item.type,
    date: item.date,
    locationText: generalLocation,
    status: item.status || "open",
    isSensitive: sensitive.isSensitive,
  };
};

const FALLBACK_BLUR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e5e7eb"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
  </defs>
  <rect width="240" height="160" fill="url(#g)"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="13">Sensitive Thumbnail Hidden</text>
</svg>`;

export const generateBlurredThumbnailBuffer = async (imagePathOrUrl, cacheKey = "") => {
  if (!imagePathOrUrl) {
    return { buffer: Buffer.from(FALLBACK_BLUR_SVG), contentType: "image/svg+xml" };
  }

  const safeKey = String(cacheKey || "").replace(/[^a-zA-Z0-9_-]/g, "");
  const cachePath = safeKey ? path.join(BLUR_CACHE_DIR, `${safeKey}.jpg`) : "";

  if (cachePath) {
    try {
      const cached = await fs.readFile(cachePath);
      return { buffer: cached, contentType: "image/jpeg" };
    } catch {
      // cache miss
    }
  }

  try {
    const loaded = await loadImageBytes(imagePathOrUrl);
    if (!loaded) {
      throw new Error("Unsupported image path");
    }

    const img = await Jimp.read(loaded.buffer);
    img.resize({ w: 240 }).blur(18);
    const buffer = await img.getBuffer(JimpMime.jpeg);

    if (cachePath) {
      await fs.mkdir(BLUR_CACHE_DIR, { recursive: true });
      await fs.writeFile(cachePath, buffer).catch(() => {});
    }

    return { buffer, contentType: "image/jpeg" };
  } catch (error) {
    console.error("Thumbnail blur fallback:", error.message);
    return { buffer: Buffer.from(FALLBACK_BLUR_SVG), contentType: "image/svg+xml" };
  }
};
