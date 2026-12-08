import fs from "node:fs/promises";
import path from "node:path";
import { UPLOADS_DIR } from "../uploads/upload.js";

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
    const fullPath = path.join(UPLOADS_DIR, safeFile);
    const buffer = await fs.readFile(fullPath);
    const ext = path.extname(safeFile).toLowerCase();
    return { buffer, mimeType: MIME_BY_EXT[ext] || "image/jpeg" };
  }

  const ext = path.extname(imagePathOrUrl).toLowerCase();
  const buffer = await fs.readFile(imagePathOrUrl);
  return { buffer, mimeType: MIME_BY_EXT[ext] || "image/jpeg" };
};
