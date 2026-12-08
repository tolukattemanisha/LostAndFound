import crypto from "node:crypto"
import fs from "node:fs"
import fsPromises from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import mongoose from "mongoose"
import multer from "multer"
import UploadAsset from "../models/UploadAsset.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
export const LOCAL_UPLOADS_DIR = path.join(__dirname, "files")
export const UPLOADS_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), "foundera-uploads")
  : LOCAL_UPLOADS_DIR
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"])
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOADS_DIR)
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase()
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : ".jpg"
    cb(null, `${crypto.randomUUID()}${safeExt}`)
  }
})

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase()
  if (ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.has(ext)) {
    cb(null, true)
  } else {
    cb(new Error("Only jpg, png, and webp images are allowed"), false)
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES }
})

export const uploadSingleImage = (req, res, next) => {
  const contentType = req.headers["content-type"] || ""
  if (!contentType.includes("multipart/form-data")) {
    return next()
  }

  upload.single("image")(req, res, (err) => {
    if (!err) return next()

    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "Image size must not exceed 5MB" })
    }

    return res.status(400).json({ message: err.message || "Invalid file upload" })
  })
}

export const persistUploadedFile = async (file) => {
  if (!file?.path || !file?.filename) return null
  if (mongoose.connection.readyState !== 1) return null

  const data = await fsPromises.readFile(file.path)
  const contentType = file.mimetype || "image/jpeg"
  await UploadAsset.findOneAndUpdate(
    { filename: file.filename },
    { filename: file.filename, contentType, data },
    { upsert: true, returnDocument: "after" }
  )
  return `/uploads/${file.filename}`
}

export default upload
