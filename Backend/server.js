import path from "node:path"
import { fileURLToPath } from "node:url"
import express from "express"
import dotenv from "dotenv"
import cors from "cors"
import helmet from "helmet"
import mongoose from "mongoose"
import itemRoutes from "./routes/itemRoutes.js"
import userRoutes from "./routes/userRoutes.js"
import { UPLOADS_DIR } from "./uploads/upload.js"

dotenv.config({ path: new URL("./.env", import.meta.url) })

const isServerless = Boolean(
  process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
)

if (!isServerless && (!process.env.MONGO_URI || !process.env.JWT_SECRET)) {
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
  try {
    await connectDB()
    next()
  } catch (err) {
    res.status(500).json({ message: "Database connection failed" })
  }
})

app.use("/api", itemRoutes)
app.use("/users", userRoutes)
app.use("/uploads", express.static(path.resolve(UPLOADS_DIR)))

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

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  startServer()
}

export { app, connectDB }
export default app
