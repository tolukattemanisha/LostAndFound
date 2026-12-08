import path from "node:path";
import AgentLog from "../models/AgentLog.js";
import Item from "../models/Item.js";
import { UPLOADS_DIR } from "../uploads/upload.js";
import { analyzeItemImage } from "./intakeAgent.js";
import { ensureItemEmbedding } from "./embeddingService.js";
import { findMatches } from "./matchingAgent.js";
import { notifyMatch } from "./notificationAgent.js";

const logStep = async ({ itemId, agent, action, summary, startTime }) => {
  try {
    await AgentLog.create({
      itemId,
      agent,
      action,
      summary,
      durationMs: Math.max(0, Date.now() - startTime),
    });
  } catch (error) {
    console.error("[Orchestrator] Failed to write AgentLog:", error.message);
  }
};

export const runPipeline = async (itemOrId) => {
  const itemId = itemOrId?._id || itemOrId;
  if (!itemId) return null;

  try {
    let item = await Item.findById(itemId).select("+embedding +embeddingText");
    if (!item) return null;

    // 1. Intake (if missing)
    const intakeStart = Date.now();
    const hasAi = Boolean(
      item.aiAttributes &&
      (item.aiAttributes.suggestedTitle ||
        item.aiAttributes.description ||
        (item.aiAttributes.category && item.aiAttributes.category !== "other") ||
        (item.aiAttributes.confidence || 0) > 0)
    );

    const hasRemoteImage =
      item.image &&
      (item.image.startsWith("http://") || item.image.startsWith("https://"));

    if (!hasAi && item.image && (item.image.startsWith("/uploads/") || hasRemoteImage)) {
      const imageSource = item.image.startsWith("/uploads/")
        ? path.join(UPLOADS_DIR, path.basename(item.image))
        : item.image;
      const aiAttributes = await analyzeItemImage(imageSource);
      const updates = { aiAttributes };
      if ((!item.title || item.title === "Reported Item") && aiAttributes.suggestedTitle) {
        updates.title = aiAttributes.suggestedTitle;
      }
      if (!item.description && aiAttributes.description) {
        updates.description = aiAttributes.description;
      }
      item = await Item.findByIdAndUpdate(item._id, { $set: updates }, { new: true });
      await logStep({
        itemId: item._id,
        agent: "intakeAgent",
        action: "analyze_image",
        summary: `Extracted category "${aiAttributes.category}" (${Math.round(aiAttributes.confidence * 100)}% confidence)`,
        startTime: intakeStart,
      });
    } else {
      await logStep({
        itemId: item._id,
        agent: "intakeAgent",
        action: "intake_skipped",
        summary: hasAi ? "AI attributes already present" : "No local image to analyze",
        startTime: intakeStart,
      });
    }

    // 2. Embed
    const embedStart = Date.now();
    const embedResult = await ensureItemEmbedding(item);
    await logStep({
      itemId: item._id,
      agent: "embeddingService",
      action: embedResult.skipped ? "embed_cached" : "embed_generated",
      summary: embedResult.embedding?.length
        ? `Embedding ready (${embedResult.embedding.length} dims${embedResult.skipped ? ", cached" : ""})`
        : `Embedding skipped (${embedResult.reason || "unavailable"})`,
      startTime: embedStart,
    });

    // 3. Match
    const matchStart = Date.now();
    const matchResult = await findMatches(item);
    await logStep({
      itemId: item._id,
      agent: "matchingAgent",
      action: "find_matches",
      summary: `Evaluated ${matchResult.candidatesCount} candidates, shortlisted ${matchResult.shortlistedCount}, upserted ${matchResult.matches.length} matches`,
      startTime: matchStart,
    });

    // 4. Notify
    const notifyStart = Date.now();
    let totalNotified = 0;
    for (const newMatch of matchResult.newMatches) {
      const sent = await notifyMatch(newMatch);
      totalNotified += sent.length;
    }
    await logStep({
      itemId: item._id,
      agent: "notificationAgent",
      action: "notify_users",
      summary:
        matchResult.newMatches.length > 0
          ? `Sent ${totalNotified} notifications for ${matchResult.newMatches.length} new match(es)`
          : "No new matches to notify",
      startTime: notifyStart,
    });

    return matchResult;
  } catch (error) {
    console.error("[Orchestrator] Pipeline error:", error);
    await logStep({
      itemId,
      agent: "orchestrator",
      action: "pipeline_error",
      summary: error?.message || "Unexpected pipeline failure",
      startTime: Date.now(),
    });
    return null;
  }
};
