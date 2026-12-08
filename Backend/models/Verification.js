import mongoose from "mongoose";

const verificationQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
  },
  { _id: false }
);

const verificationSchema = new mongoose.Schema({
  matchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Match",
    required: true,
    index: true,
  },
  claimantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  questions: {
    type: [verificationQuestionSchema],
    default: [],
  },
  attempts: {
    type: Number,
    default: 0,
  },
  status: {
    type: String,
    enum: ["pending", "passed", "failed", "locked"],
    default: "pending",
  },
  lockedUntil: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

verificationSchema.index({ matchId: 1, claimantId: 1 }, { unique: true });

const Verification = mongoose.model("Verification", verificationSchema);

export default Verification;
