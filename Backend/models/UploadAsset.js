import mongoose from "mongoose"

const uploadAssetSchema = new mongoose.Schema({
  filename: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  contentType: {
    type: String,
    required: true,
  },
  data: {
    type: Buffer,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
})

const UploadAsset = mongoose.model("UploadAsset", uploadAssetSchema)
export default UploadAsset
