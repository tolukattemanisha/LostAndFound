import express from "express"
import dotenv from "dotenv"
import cors from "cors"
import mongoose from "mongoose"
import itemRoutes from './routes/itemRoutes.js'
import userRoutes from './routes/userRoutes.js'
dotenv.config()
 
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

connectDB()

app.use("/api", itemRoutes)
app.use("/users", userRoutes);

// app.use("/uploads", express.static("uploads")) 
// Test route
app.get("/", (req, res) => {
  res.send("Foundora backend running")
})

// 404 route
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" })
})


const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})