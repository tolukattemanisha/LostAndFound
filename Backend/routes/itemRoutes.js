import express from "express"
import rateLimit from "express-rate-limit"
import { authenticateToken } from "../middleware/auth.js"
import { uploadSingleImage } from "../uploads/upload.js"
import {
  createItemSchema,
  updateItemSchema,
  validateBody,
  validateObjectIdParam,
  verifyAnswerSchema,
} from "../validation/schemas.js"
import {
  analyzeItemPhoto,
  createItem,
  getItems,
  getItemThumbnail,
  getItemById,
  updateItem,
  deleteItem,
  getMyItems,
} from "../controllers/itemController.js"
import {
  findMatchesForItem,
  getItemAgentLog,
  getMatchesForItem,
  getMyMatches,
  getMyNotifications,
  markNotificationRead,
  reprocessItem,
} from "../controllers/matchController.js"
import {
  getVerifiedFinderContact,
  markMatchReturned,
  startVerification,
  submitVerificationAnswers,
} from "../controllers/verificationController.js"

const router = express.Router()

const createItemLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many item requests, please try again later" },
})

const findMatchesLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => {
    const configured = Number(process.env.RATE_LIMIT_FIND_MATCHES)
    return Number.isFinite(configured) && configured > 0 ? configured : 10
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many searches, try again later" },
})

const verificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification attempts, please try again later" },
})

// Analyze & create item
router.post("/items/analyze", authenticateToken, createItemLimiter, uploadSingleImage, analyzeItemPhoto)
router.post("/items", authenticateToken, createItemLimiter, uploadSingleImage, validateBody(createItemSchema), createItem)

// Public list & owner list
router.get("/items", getItems)
router.get("/items/my-items", authenticateToken, getMyItems)

// Matches, Verification & Notifications (authenticated + ownership checks)
router.get("/matches/mine", authenticateToken, getMyMatches)
router.post("/matches/:id/verify/start", authenticateToken, verificationLimiter, validateObjectIdParam("id"), startVerification)
router.post("/matches/:id/verify/answer", authenticateToken, verificationLimiter, validateObjectIdParam("id"), validateBody(verifyAnswerSchema), submitVerificationAnswers)
router.get("/matches/:id/contact", authenticateToken, validateObjectIdParam("id"), getVerifiedFinderContact)
router.post("/matches/:id/mark-returned", authenticateToken, verificationLimiter, validateObjectIdParam("id"), markMatchReturned)
router.get("/notifications", authenticateToken, getMyNotifications)
router.patch("/notifications/:id/read", authenticateToken, validateObjectIdParam("id"), markNotificationRead)

// Item-specific owner endpoints
router.get("/items/:id/matches", authenticateToken, validateObjectIdParam("id"), getMatchesForItem)
router.get("/items/:id/agent-log", authenticateToken, validateObjectIdParam("id"), getItemAgentLog)
router.post("/items/:id/find-matches", authenticateToken, findMatchesLimiter, validateObjectIdParam("id"), findMatchesForItem)
router.post("/items/:id/reprocess", authenticateToken, createItemLimiter, validateObjectIdParam("id"), reprocessItem)

// Public item routes
router.get("/items/:id/thumbnail", validateObjectIdParam("id"), getItemThumbnail)
router.get("/items/:id", validateObjectIdParam("id"), getItemById)

// Owner update/delete
router.put("/items/:id", authenticateToken, validateObjectIdParam("id"), validateBody(updateItemSchema), updateItem)
router.delete("/items/:id", authenticateToken, validateObjectIdParam("id"), deleteItem)

export default router
