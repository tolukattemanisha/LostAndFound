import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import UploadAsset from "../models/UploadAsset.js";
import { LOCAL_UPLOADS_DIR, UPLOADS_DIR } from "../uploads/upload.js";

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

/**
 * Loads a local `/uploads/...` or remote `http(s)://...` image as `{ buffer, mimeType }`.
 */
export const loadImageBytes = async (imagePathOrUrl) => {
  if (!imagePathOrUrl) return null;

  if (imagePathOrUrl.startsWith("http://") || imagePathOrUrl.startsWith("https://")) {
    const res = await fetch(imagePathOrUrl);
    if (!res.ok) {
      throw new Error(`Image fetch failed (${res.status})`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    const mimeType = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
    return { buffer, mimeType };
  }

  if (imagePathOrUrl.startsWith("/uploads/")) {
    const safeFile = path.basename(imagePathOrUrl);
    const ext = path.extname(safeFile).toLowerCase();
    const fallbackMime = MIME_BY_EXT[ext] || "image/jpeg";

    for (const dir of [UPLOADS_DIR, LOCAL_UPLOADS_DIR]) {
      try {
        const buffer = await fs.readFile(path.join(dir, safeFile));
        return { buffer, mimeType: fallbackMime };
      } catch {
        // Try next source
      }
    }

    if (mongoose.connection.readyState === 1) {
      const asset = await UploadAsset.findOne({ filename: safeFile }).lean();
      if (asset?.data) {
        const buffer = Buffer.isBuffer(asset.data)
          ? asset.data
          : Buffer.from(asset.data.buffer || asset.data);
        return { buffer, mimeType: asset.contentType || fallbackMime };
      }
    }

    throw new Error(`Upload not found: ${safeFile}`);
  }

  const ext = path.extname(imagePathOrUrl).toLowerCase();
  const buffer = await fs.readFile(imagePathOrUrl);
  return { buffer, mimeType: MIME_BY_EXT[ext] || "image/jpeg" };
};
