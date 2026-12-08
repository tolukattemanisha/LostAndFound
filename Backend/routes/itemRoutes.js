import express from "express"
import rateLimit from "express-rate-limit"
import { authenticateToken } from "../middleware.js"
import Item from "../models/Item.js"
import { uploadSingleImage } from "../uploads/upload.js"
import {
  analyzeItemPhoto,
  createItem,
  getItems,
  getItemThumbnail,
  getItemById,
  updateItem,
  deleteItem,
  getMyItems 
} from "../controllers/itemController.js"
import {
  findMatchesForItem,
  getItemAgentLog,
  getMatchesForItem,
  getMyMatches,
  getMyNotifications,
  markNotificationRead,
  reprocessItem
} from "../controllers/matchController.js"
import {
  getVerifiedFinderContact,
  markMatchReturned,
  startVerification,
  submitVerificationAnswers
} from "../controllers/verificationController.js"

const router = express.Router()

const createItemLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many item requests, please try again later" }
})

const findMatchesLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => {
    const configured = Number(process.env.RATE_LIMIT_FIND_MATCHES)
    return Number.isFinite(configured) && configured > 0 ? configured : 10
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many searches, try again later" }
})

const verificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification attempts, please try again later" }
})

// Analyze item photo
router.post("/items/analyze", authenticateToken, createItemLimiter, uploadSingleImage, analyzeItemPhoto)

// Create item
router.post("/items", authenticateToken, createItemLimiter, uploadSingleImage, createItem)

// Get all items
router.get("/items", getItems)

router.get("/items/my-items", authenticateToken, getMyItems) 

// Matches & Notifications (authenticated + ownership checks)
router.get("/matches/mine", authenticateToken, getMyMatches)
router.post("/matches/:id/verify/start", authenticateToken, verificationLimiter, startVerification)
router.post("/matches/:id/verify/answer", authenticateToken, verificationLimiter, submitVerificationAnswers)
router.get("/matches/:id/contact", authenticateToken, getVerifiedFinderContact)
router.post("/matches/:id/mark-returned", authenticateToken, verificationLimiter, markMatchReturned)
router.get("/notifications", authenticateToken, getMyNotifications)
router.patch("/notifications/:id/read", authenticateToken, markNotificationRead)

// Item-specific owner endpoints
router.get("/items/:id/matches", authenticateToken, getMatchesForItem)
router.get("/items/:id/agent-log", authenticateToken, getItemAgentLog)
router.post("/items/:id/find-matches", authenticateToken, findMatchesLimiter, findMatchesForItem)
router.post("/items/:id/reprocess", authenticateToken, createItemLimiter, reprocessItem)

// Get blurred thumbnail
router.get("/items/:id/thumbnail", getItemThumbnail)

// Get single item
router.get("/items/:id", getItemById)

// Update item
router.put("/items/:id", authenticateToken,updateItem)

// Delete item
router.delete("/items/:id",authenticateToken, deleteItem)

router.get("/fix-items", async (req, res) => {
  await Item.updateMany(
    { user: { $exists: false } },
    { $set: { user: "69dc9d8d49c8ff4c43327104" }}
  )
  res.json({ message: "done" })
})

router.get("/fix-images", async (req, res) => {
  await Item.updateMany(
    { image: { $exists: false } },
    { $set: { image: "" } }
  )

  res.json({ message: "Image field added to old items" })
})
export default router