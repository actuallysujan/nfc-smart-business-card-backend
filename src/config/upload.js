const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const Media = require("../models/media.model");
const { AppError } = require("../utils/apiResponse");

const UPLOADS_ROOT = path.resolve(__dirname, "../../uploads");
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_VIDEO_SIZE_BYTES = 15 * 1024 * 1024; // 15MB (fits safely within 16MB MongoDB doc limit)
const MAX_GALLERY_FILES = 10;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
]);
const ALLOWED_EXTENSIONS = /\.(jpeg|jpg|png|gif|webp)$/i;
const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov)$/i;

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const createStorage = (folder) => {
  if (isCloudinaryConfigured()) {
    if (folder === "resumes") {
      return new CloudinaryStorage({
        cloudinary,
        params: {
          folder: `nfc-smart-business-card/${folder}`,
          resource_type: "raw",
          allowed_formats: ["pdf"],
        },
      });
    }
    if (folder === "videos") {
      return new CloudinaryStorage({
        cloudinary,
        params: {
          folder: `nfc-smart-business-card/${folder}`,
          resource_type: "video",
          allowed_formats: ["mp4", "webm", "mov"],
        },
      });
    }
    return new CloudinaryStorage({
      cloudinary,
      params: {
        folder: `nfc-smart-business-card/${folder}`,
        allowed_formats: ["jpg", "jpeg", "png", "gif", "webp"],
        transformation:
          folder === "profiles"
            ? [{ width: 500, height: 500, crop: "limit" }]
            : [{ width: 1600, height: 1600, crop: "limit" }],
      },
    });
  }

  return multer.memoryStorage();
};

const imageFileFilter = (req, file, cb) => {
  const hasValidMime = ALLOWED_MIME_TYPES.has(file.mimetype);
  const hasValidExt = ALLOWED_EXTENSIONS.test(file.originalname);

  if (hasValidMime && hasValidExt) {
    return cb(null, true);
  }

  return cb(
    new AppError(
      "Only image files (jpeg, jpg, png, gif, webp) are allowed.",
      {
        statusCode: 400,
        code: "INVALID_FILE_TYPE",
        fields: {
          [file.fieldname || "file"]:
            "Only jpeg, jpg, png, gif, and webp image files are allowed.",
        },
      }
    )
  );
};

const pdfFileFilter = (req, file, cb) => {
  const isPdfMime = file.mimetype === "application/pdf";
  const isPdfExt = /\.pdf$/i.test(file.originalname || "");

  if (isPdfMime && isPdfExt) {
    return cb(null, true);
  }

  return cb(
    new AppError("Only PDF files are allowed for resumes.", {
      statusCode: 400,
      code: "INVALID_FILE_TYPE",
      fields: {
        [file.fieldname || "resume"]: "Only PDF (.pdf) files are allowed.",
      },
    })
  );
};

const videoFileFilter = (req, file, cb) => {
  const hasValidMime = ALLOWED_VIDEO_MIME_TYPES.has(file.mimetype);
  const hasValidExt = ALLOWED_VIDEO_EXTENSIONS.test(file.originalname || "");

  if (hasValidMime && hasValidExt) {
    return cb(null, true);
  }

  return cb(
    new AppError("Only video files (mp4, webm, mov) are allowed.", {
      statusCode: 400,
      code: "INVALID_FILE_TYPE",
      fields: {
        [file.fieldname || "video"]:
          "Only mp4, webm, and mov video files are allowed.",
      },
    })
  );
};

const createUploader = (folder, fileFilter = imageFileFilter, maxBytes = MAX_FILE_SIZE_BYTES) =>
  multer({
    storage: createStorage(folder),
    limits: { fileSize: maxBytes },
    fileFilter,
  });

const profileUploader = createUploader("profiles").fields([
  { name: "profileImage", maxCount: 1 },
  { name: "image", maxCount: 1 },
]);

const galleryUploader = createUploader("images").fields([
  { name: "images", maxCount: MAX_GALLERY_FILES },
  { name: "image", maxCount: MAX_GALLERY_FILES },
]);

const videoUploader = createUploader(
  "videos",
  videoFileFilter,
  MAX_VIDEO_SIZE_BYTES
).fields([
  { name: "video", maxCount: 1 },
  { name: "file", maxCount: 1 },
]);

const resumeUploader = createUploader(
  "resumes",
  pdfFileFilter,
  10 * 1024 * 1024
).fields([
  { name: "resume", maxCount: 1 },
  { name: "file", maxCount: 1 },
]);

/**
 * Middleware to parse a single video file from `video` or `file`.
 */
const handleVideoUpload = (req, res, next) => {
  videoUploader(req, res, (err) => {
    if (err) return next(err);

    const file = req.files?.video?.[0] || req.files?.file?.[0] || req.file || null;
    if (file) {
      req.file = file;
    }
    return next();
  });
};

/**
 * Middleware to parse a single PDF resume from `resume` or `file`.
 */
const handleResumeUpload = (req, res, next) => {
  resumeUploader(req, res, (err) => {
    if (err) return next(err);

    const file = req.files?.resume?.[0] || req.files?.file?.[0] || req.file || null;
    if (file) {
      req.file = file;
    }
    return next();
  });
};

/**
 * Middleware to parse a single profile picture from `profileImage` or `image`.
 * When `optional` is true, non-multipart requests pass straight through.
 */
const handleProfileUpload = (optional = false) => (req, res, next) => {
  if (optional && !req.is("multipart/form-data")) {
    return next();
  }

  profileUploader(req, res, (err) => {
    if (err) return next(err);

    const file =
      req.files?.profileImage?.[0] || req.files?.image?.[0] || req.file || null;
    if (file) {
      req.file = file;
    }
    return next();
  });
};

/**
 * Middleware to parse one or more gallery images from `images` or `image`.
 */
const handleGalleryUpload = (req, res, next) => {
  galleryUploader(req, res, (err) => {
    if (err) return next(err);

    const files = [
      ...(req.files?.images || []),
      ...(req.files?.image || []),
    ];
    req.uploadedImages = files;
    return next();
  });
};

/**
 * Persists an uploaded Multer file to Cloudinary (if configured) or MongoDB Media collection.
 * Returns `{ url, publicId }`.
 */
const saveUploadedFile = async (file, folder, uploadedBy = null) => {
  if (!file) return null;

  if (isCloudinaryConfigured() && /^https?:\/\//i.test(file.path || "")) {
    return {
      url: file.path,
      publicId: file.filename || "",
    };
  }

  const media = await Media.create({
    data: file.buffer,
    contentType: file.mimetype || "application/octet-stream",
    filename: file.originalname || "",
    size: file.size || file.buffer?.length || 0,
    folder,
    uploadedBy,
  });

  return {
    url: `/api/v1/media/${media._id}`,
    publicId: `media:${media._id}`,
  };
};

/**
 * Cleans up Multer files if validation fails before service persistence (only needed for remote Cloudinary uploads).
 */
const cleanupUnsavedFiles = async (files = []) => {
  if (!isCloudinaryConfigured()) return;

  await Promise.all(
    files.filter(Boolean).map((file) => {
      if (file.filename && /^https?:\/\//i.test(file.path || "")) {
        return deleteStoredImage(file.filename, file.path);
      }
      return Promise.resolve();
    })
  );
};

/**
 * Safely deletes a previously stored image from MongoDB, Cloudinary, or legacy local disk.
 */
const deleteStoredImage = async (publicId, url = "") => {
  if (!publicId && !url) return;

  // MongoDB Media cleanup
  const mediaPrefix = "/api/v1/media/";
  const mediaId = publicId?.startsWith("media:")
    ? publicId.slice("media:".length)
    : url.startsWith(mediaPrefix)
      ? url.slice(mediaPrefix.length)
      : "";

  if (mediaId) {
    if (mongoose.Types.ObjectId.isValid(mediaId)) {
      try {
        await Media.findByIdAndDelete(mediaId);
      } catch (err) {
        console.error("MongoDB media cleanup error:", err.message);
      }
    }
    return;
  }

  // Cloudinary cleanup
  if (isCloudinaryConfigured() && publicId && /^https?:\/\//i.test(url)) {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (err) {
      console.error("Cloudinary cleanup error:", err.message);
    }
    return;
  }

  // Legacy local disk cleanup
  const relativePath =
    publicId ||
    (url.startsWith("/uploads/") ? url.slice("/uploads/".length) : "");

  if (!relativePath) return;

  const resolvedPath = path.resolve(UPLOADS_ROOT, relativePath);
  if (!resolvedPath.startsWith(UPLOADS_ROOT + path.sep)) {
    return;
  }

  try {
    await fs.promises.unlink(resolvedPath);
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error("Local file cleanup error:", err.message);
    }
  }
};

module.exports = {
  UPLOADS_ROOT,
  MAX_FILE_SIZE_BYTES,
  MAX_GALLERY_FILES,
  uploadProfilePicture: handleProfileUpload(false),
  uploadOptionalProfilePicture: handleProfileUpload(true),
  uploadGalleryImages: handleGalleryUpload,
  uploadVideo: handleVideoUpload,
  uploadResume: handleResumeUpload,
  saveUploadedFile,
  cleanupUnsavedFiles,
  deleteStoredImage,
};
