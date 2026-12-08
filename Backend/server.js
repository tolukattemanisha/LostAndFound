import path from "node:path"
import express from "express"
import dotenv from "dotenv"
import cors from "cors"
import mongoose from "mongoose"
import itemRoutes from './routes/itemRoutes.js'
import userRoutes from './routes/userRoutes.js'
import { UPLOADS_DIR } from './uploads/upload.js'
dotenv.config({ path: new URL("./.env", import.meta.url) })

if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error("Missing required environment variables: MONGO_URI and/or JWT_SECRET")
  process.exit(1)
}
 
const app = express()
app.use(cors())
app.use(express.json())

// MongoDB connection  
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI)
    console.log("MongoDB connected successfully")
  } catch (error) {
    console.error("Database connection failed:", error.message)
    process.exit(1)
  }
}

app.use("/api", itemRoutes)
app.use("/users", userRoutes);

app.use("/uploads", express.static(path.resolve(UPLOADS_DIR))) 
// Test route
app.get("/", (req, res) => {
  res.send("Foundora backend running")
})

// 404 route
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" })
})


const PORT = process.env.PORT || 3000

const startServer = async () => {
  await connectDB()
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
  })
}

startServer()