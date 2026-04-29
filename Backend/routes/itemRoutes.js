import express from "express"
import { authenticateToken } from "../middleware.js"
import Item from "../models/Item.js"
import {
  createItem,
  getItems,
  getItemById,
  updateItem,
  deleteItem,
  getMyItems 
} from "../controllers/itemController.js"

const router = express.Router()

// Create item
router.post("/items", authenticateToken,createItem)

// Get all items
router.get("/items", getItems)

router.get("/items/my-items", authenticateToken, getMyItems) 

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