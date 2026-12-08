import mongoose from "mongoose"

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  matchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Match",
    required: true
  },
  message: {
    type: String,
    required: true
  },
  read: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
})

notificationSchema.index({ userId: 1, matchId: 1 }, { unique: true })
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 })

const Notification = mongoose.model("Notification", notificationSchema)

export default Notification
