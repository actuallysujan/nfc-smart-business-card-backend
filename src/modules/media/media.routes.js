const express = require("express");
const mongoose = require("mongoose");
const Media = require("../../models/media.model");
const { sendError } = require("../../utils/apiResponse");

const router = express.Router();

router.get("/:mediaId", async (req, res, next) => {
  try {
    const { mediaId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(mediaId)) {
      return sendError(res, {
        statusCode: 400,
        code: "INVALID_MEDIA_ID",
        message: "Invalid media ID format.",
      });
    }

    const media = await Media.findById(mediaId).select("data contentType");
    if (!media) {
      return sendError(res, {
        statusCode: 404,
        code: "MEDIA_NOT_FOUND",
        message: "Image not found.",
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
