import path from "node:path";
import { config } from "dotenv";
import mongoose from "mongoose";
import Item from "../models/Item.js";
import AgentLog from "../models/AgentLog.js";
import { runPipeline } from "../agents/orchestrator.js";

config({ path: path.resolve(import.meta.dirname, "../.env") });

const DELAY_MS = 1500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const hasAiAttributes = (item) =>
  Boolean(
    item.aiAttributes &&
      (item.aiAttributes.suggestedTitle ||
        item.aiAttributes.description ||
        (item.aiAttributes.category && item.aiAttributes.category !== "other") ||
        (item.aiAttributes.confidence || 0) > 0)
  );

const runBackfill = async () => {
  if (!process.env.MONGO_URI) {
    console.error("[Backfill] Missing MONGO_URI environment variable.");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("[Backfill] Connected to MongoDB.");

  try {
    const items = await Item.find({})
      .select("+embedding +embeddingText")
      .sort({ createdAt: -1 });

    const loggedIds = new Set(
      (await AgentLog.distinct("itemId")).map((id) => id.toString())
    );

    const candidates = items.filter((item) => {
      if (Array.isArray(item.embedding) && item.embedding.length > 0) {
        return false;
      }
      return !hasAiAttributes(item) || !loggedIds.has(item._id.toString());
    });

    console.log(
      `[Backfill] Found ${items.length} total items; ${candidates.length} eligible to process (skipping items that already have embeddings).`
    );

    let processed = 0;
    for (const item of candidates) {
      processed += 1;
      console.log(
        `[Backfill] (${processed}/${candidates.length}) Processing item ${item._id} ("${item.title}")...`
      );
      await runPipeline(item._id);

      if (processed < candidates.length) {
        await sleep(DELAY_MS);
      }
    }

    console.log(`[Backfill] Completed. Processed ${processed} item(s).`);
  } finally {
    await mongoose.disconnect();
    console.log("[Backfill] Disconnected from MongoDB.");
  }
};

runBackfill().catch((err) => {
  console.error("[Backfill] Fatal error:", err?.message || err);
  process.exit(1);
});
