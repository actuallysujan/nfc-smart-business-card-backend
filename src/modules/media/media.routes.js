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

    const media = await Media.findById(mediaId).select("data contentType filename");
    if (!media) {
      return sendError(res, {
        statusCode: 404,
        code: "MEDIA_NOT_FOUND",
        message: "Media file not found.",
      });
    }

    res.set("Content-Type", media.contentType);
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");

    if (
      media.contentType === "application/pdf" ||
      req.query.download === "1" ||
      req.query.download === "true"
    ) {
      const safeName = (media.filename || "file.pdf").replace(/["\r\n]/g, "");
      const disposition =
        req.query.download === "1" || req.query.download === "true"
          ? "attachment"
          : "inline";
      res.set("Content-Disposition", `${disposition}; filename="${safeName}"`);
    }

    return res.send(media.data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
