import path from "node:path"
import express from "express"
import dotenv from "dotenv"
import cors from "cors"
import helmet from "helmet"
import mongoose from "mongoose"
import itemRoutes from "./routes/itemRoutes.js"
import userRoutes from "./routes/userRoutes.js"
import { LOCAL_UPLOADS_DIR, UPLOADS_DIR } from "./uploads/upload.js"
import UploadAsset from "./models/UploadAsset.js"

dotenv.config({ path: new URL("./.env", import.meta.url) })

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === "test")

if (!isServerless && !isTestEnv && (!process.env.MONGO_URI || !process.env.JWT_SECRET)) {
  console.error("Missing required environment variables: MONGO_URI and/or JWT_SECRET")
  process.exit(1)
}

const allowedOrigins = (process.env.FRONTEND_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean)

const app = express()
app.set("trust proxy", 1)
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }))
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return cb(null, true)
      }
      return cb(new Error("CORS policy: origin not allowed"))
    },
    credentials: true,
  })
)
app.use(express.json({ limit: "1mb" }))
app.use(express.urlencoded({ extended: true, limit: "1mb" }))

let connectionPromise = null

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection
  if (!process.env.MONGO_URI) {
    throw new Error("Missing required environment variable: MONGO_URI")
  }
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGO_URI).then(() => {
      console.log("MongoDB connected successfully")
      return mongoose.connection
    }).catch((error) => {
      connectionPromise = null
      console.error("Database connection failed:", error.message)
      throw error
    })
  }
  return connectionPromise
}

app.use(async (req, res, next) => {
  if (isTestEnv && process.env.MOCK_DB === "1") {
    return next()
  }
  try {
    await connectDB()
    next()
  } catch {
    res.status(500).json({ message: "Database connection failed" })
  }
})

app.use("/api", itemRoutes)
app.use("/users", userRoutes)
app.use("/uploads", express.static(path.resolve(UPLOADS_DIR)))
app.use("/uploads", express.static(path.resolve(LOCAL_UPLOADS_DIR)))
app.get("/uploads/:filename", async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename || "")
    if (!safeName) {
      return res.status(404).json({ message: "Image not found" })
    }
    const asset = await UploadAsset.findOne({ filename: safeName }).lean()
    if (!asset?.data) {
      return res.status(404).json({ message: "Image not found" })
    }
    const buffer = Buffer.isBuffer(asset.data)
      ? asset.data
      : Buffer.from(asset.data.buffer || asset.data)
    res.set("Content-Type", asset.contentType || "image/jpeg")
    res.set("Cache-Control", "public, max-age=31536000, immutable")
    return res.status(200).send(buffer)
  } catch (err) {
    console.error("Error serving upload asset:", err.message)
    return res.status(500).json({ message: "Failed to load image" })
  }
})

// Health route
app.get("/", (req, res) => {
  res.send("Foundora backend running")
})

// 404 route
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" })
})

const PORT = process.env.PORT || 3000

const startServer = async () => {
  try {
    await connectDB()
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`)
    })
  } catch {
    process.exit(1)
  }
}

if (!isServerless && !isTestEnv) {
  startServer()
}

export { app, connectDB }
export default app
