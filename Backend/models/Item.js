import mongoose from "mongoose"

const aiAttributesSchema = new mongoose.Schema({
  category: { type: String, default: "other" },
  subcategory: { type: String, default: "" },
  colors: { type: [String], default: [] },
  brand: { type: String, default: "" },
  material: { type: String, default: "" },
  condition: { type: String, default: "" },
  distinguishingFeatures: { type: [String], default: [] },
  visibleText: { type: String, default: "" },
  suggestedTitle: { type: String, default: "" },
  description: { type: String, default: "" },
  confidence: { type: Number, min: 0, max: 1, default: 0 }
}, { _id: false })

const itemSchema = new mongoose.Schema({
  title: {
    type: String,
    default: "Reported Item",
    trim: true
  },

  description: {
    type: String,
    default: ""
  },

  reportedAt: {
    type: String,
    default: ""
  },

  locationText: {
    type: String,
    default: ""
  },

  eventTime: {
    type: String,
    default: ""
  },

  collectFrom: {
    type: String,
    default: ""
  },

  type: {
    type: String,
    enum: ["lost", "found"],
    required: true
  },

  status: {
    type: String,
    enum: ["open", "matched", "claimed"],
    default: "open"
  },

  privateDetails: {
    type: String,
    default: "",
    select: false
  },

  aiAttributes: {
    type: aiAttributesSchema,
    default: undefined
  },

  embedding: {
    type: [Number],
    default: [],
    select: false
  },

  embeddingText: {
    type: String,
    default: "",
    select: false
  },

  lastMatchedAt: {
    type: Date,
    default: null
  },

  contactName: {
    type: String,
    default: ""
  },

  contactPhone: {
    type: String,
    default: ""
  },

  date: {
    type: Date,
    default: Date.now
  },

  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  image: {
    type: String,
    default: ""
  }

}, { timestamps: true })

itemSchema.index({ type: 1, status: 1, createdAt: -1 })

const Item = mongoose.model("Item", itemSchema)

export default Item
