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
    res.set("Accept-Ranges", "bytes");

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

    const totalLength = media.data.length;
    const rangeHeader = req.headers.range;
    if (rangeHeader && totalLength > 0) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(Number.parseInt(match[2], 10), totalLength - 1)
          : totalLength - 1;

        if (start <= end && start < totalLength) {
          const chunk = media.data.subarray(start, end + 1);
          res.status(206);
          res.set("Content-Range", `bytes ${start}-${end}/${totalLength}`);
          res.set("Content-Length", String(chunk.length));
          return res.send(chunk);
        }
      }
    }

    res.set("Content-Length", String(totalLength));
    return res.send(media.data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
