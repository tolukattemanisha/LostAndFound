import mongoose from "mongoose"

const matchSchema = new mongoose.Schema({
  lostItemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Item",
    required: true
  },
  foundItemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Item",
    required: true
  },
  score: {
    type: Number,
    min: 0,
    max: 100,
    required: true
  },
  breakdown: {
    category: { type: Number, default: 0 },
    attributes: { type: Number, default: 0 },
    text: { type: Number, default: 0 },
    time: { type: Number, default: 0 },
    location: { type: Number, default: 0 },
    embedding: { type: Number, default: 0 }
  },
  reason: {
    type: String,
    default: ""
  },
  imageVerdict: {
    sameItem: { type: Boolean, default: false },
    confidence: { type: Number, min: 0, max: 1, default: 0 },
    evidence: { type: String, default: "" },
    differences: { type: [String], default: [] }
  },
  imageComparedAt: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: ["pending", "verified", "dismissed"],
    default: "pending"
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
})

matchSchema.index({ lostItemId: 1, foundItemId: 1 }, { unique: true })

const Match = mongoose.model("Match", matchSchema)

export default Match
