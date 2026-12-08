import { GoogleGenAI } from "@google/genai";
import Item from "../models/Item.js";

const EMBEDDING_MODEL = "gemini-embedding-001";

export const buildEmbeddingText = (item) => {
  const ai = item?.aiAttributes || {};
  const parts = [
    item?.title || "",
    item?.description || "",
    ai.category ? `category: ${ai.category}` : "",
    ai.subcategory ? `subcategory: ${ai.subcategory}` : "",
    ai.brand ? `brand: ${ai.brand}` : "",
    ai.material ? `material: ${ai.material}` : "",
    ai.condition ? `condition: ${ai.condition}` : "",
    Array.isArray(ai.colors) && ai.colors.length ? `colors: ${ai.colors.join(", ")}` : "",
    Array.isArray(ai.distinguishingFeatures) && ai.distinguishingFeatures.length
      ? `features: ${ai.distinguishingFeatures.join(", ")}`
      : "",
    ai.visibleText ? `text: ${ai.visibleText}` : "",
  ];

  return parts.map((p) => String(p).trim()).filter(Boolean).join(" | ");
};

export const ensureItemEmbedding = async (itemOrId) => {
  const itemId = itemOrId?._id || itemOrId;
  const item = await Item.findById(itemId).select("+embedding +embeddingText");
  if (!item) {
    return { embedding: [], skipped: false, reason: "item_not_found" };
  }

  const text = buildEmbeddingText(item);
  if (!text) {
    return { embedding: [], skipped: true, reason: "empty_text" };
  }

  if (Array.isArray(item.embedding) && item.embedding.length > 0 && item.embeddingText === text) {
    return { embedding: item.embedding, skipped: true, reason: "unchanged" };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[EmbeddingService] GEMINI_API_KEY not set; skipping embedding.");
    return { embedding: [], skipped: false, reason: "missing_api_key" };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: text,
    });

    const values = response?.embeddings?.[0]?.values || [];
    if (!Array.isArray(values) || values.length === 0) {
      return { embedding: [], skipped: false, reason: "empty_embedding_response" };
    }

    await Item.updateOne(
      { _id: item._id },
      { $set: { embedding: values, embeddingText: text } }
    );

    return { embedding: values, skipped: false };
  } catch (error) {
    console.error("[EmbeddingService] Failed:", error?.message || error);
    return { embedding: [], skipped: false, reason: error?.message || "embed_failed" };
  }
};
