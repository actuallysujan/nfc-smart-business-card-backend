const mongoose = require("mongoose");

const mediaSchema = new mongoose.Schema(
  {
    data: {
      type: Buffer,
      required: true,
    },
    contentType: {
      type: String,
      required: true,
    },
    filename: {
      type: String,
      default: "",
    },
    size: {
      type: Number,
      default: 0,
    },
    folder: {
      type: String,
      enum: ["profiles", "images", "videos", "projects", "resumes"],
      default: "images",
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Media", mediaSchema);
