import fs from "node:fs/promises"
import path from "node:path"
import dotenv from "dotenv"
import mongoose from "mongoose"
import UploadAsset from "../models/UploadAsset.js"
import { LOCAL_UPLOADS_DIR } from "../uploads/upload.js"

dotenv.config({ path: new URL("../.env", import.meta.url) })

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
}

const syncUploads = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("Missing MONGO_URI in Backend/.env")
  }

  await mongoose.connect(process.env.MONGO_URI)

  const files = await fs.readdir(LOCAL_UPLOADS_DIR)
  let synced = 0

  for (const file of files) {
    const ext = path.extname(file).toLowerCase()
    const contentType = MIME_BY_EXT[ext]
    if (!contentType) continue

    const data = await fs.readFile(path.join(LOCAL_UPLOADS_DIR, file))
    await UploadAsset.findOneAndUpdate(
      { filename: file },
      { filename: file, contentType, data },
      { upsert: true, returnDocument: "after" }
    )
    synced += 1
    console.log(`Synced upload asset: ${file} (${data.length} bytes, ${contentType})`)
  }

  console.log(`Done. Synced ${synced} file(s) to MongoDB UploadAsset collection.`)
  await mongoose.disconnect()
}

syncUploads().catch((err) => {
  console.error("Sync failed:", err.message)
  process.exit(1)
})
