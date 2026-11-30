const express = require("express");
const mongoose = require("mongoose");
const Media = require("../../models/media.model");

const router = express.Router();

router.get("/:mediaId", async (req, res, next) => {
  try {
    const { mediaId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(mediaId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid media ID",
      });
    }

    const media = await Media.findById(mediaId).select("data contentType");
    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Image not found",
      });
    }

    res.set("Content-Type", media.contentType);
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    return res.send(media.data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
