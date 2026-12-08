import mongoose from "mongoose"

const agentLogSchema = new mongoose.Schema({
  itemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Item",
    required: true,
    index: true
  },
  agent: {
    type: String,
    required: true
  },
  action: {
    type: String,
    required: true
  },
  summary: {
    type: String,
    default: ""
  },
  durationMs: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
})

const AgentLog = mongoose.model("AgentLog", agentLogSchema)

export default AgentLog
