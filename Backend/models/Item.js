import mongoose from "mongoose"

const itemSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },

  description: {
    type: String
  },

  reportedAt: {
    type: String,
    required: true
  },

  collectFrom: {
    type: String
  },

  type: {
    type: String,
    enum: ["lost", "found"],
    required: true
  },

  contactName: {
    type: String,
    required: true
  },

  contactPhone: {
    type: String,
    required: true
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

const Item = mongoose.model("Item", itemSchema)

export default Item