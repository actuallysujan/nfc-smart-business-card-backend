const express = require("express");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const multer = require("multer");
const requestLogger = require("./middlewares/logger.middleware");
const { sanitizeInputs } = require("./middlewares/sanitize.middleware");
const { AppError, sendError } = require("./utils/apiResponse");

const authRoutes = require("./modules/auth/auth.routes");
const mediaRoutes = require("./modules/media/media.routes");

const app = express();

// Trust reverse proxy headers (e.g., Render / Nginx) for HTTPS detection
app.set("trust proxy", 1);

/* ================== SECURITY & CORS ================== */

const LOCALHOST_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const parseAllowedOrigins = () => {
  const raw = process.env.ALLOWED_ORIGINS || "";
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
};

const matchesOriginRule = (origin, rule) => {
  if (rule === "*") return true;
  if (rule === origin) return true;
  if (rule.includes("*")) {
    const escaped = rule
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*");
    return new RegExp(`^${escaped}$`, "i").test(origin);
  }
  return false;
};

const isOriginAllowed = (origin) => {
  const normalized = origin.trim().replace(/\/+$/, "");
  const configured = parseAllowedOrigins();

  if (configured.length > 0) {
    return configured.some((rule) => matchesOriginRule(normalized, rule));
  }

  return LOCALHOST_ORIGIN_PATTERN.test(normalized);
};

// Enforce HTTPS behind reverse proxy in production
app.use((req, res, next) => {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ENFORCE_HTTPS !== "false"
  ) {
    const proto = req.headers["x-forwarded-proto"];
    const host = (req.headers.host || "").split(":")[0];
    const isLocalHost = host === "localhost" || host === "127.0.0.1";

    if (proto && proto !== "https" && !isLocalHost) {
      if (req.method === "GET" || req.method === "HEAD") {
        return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
      }
      return sendError(res, {
        statusCode: 403,
        code: "HTTPS_REQUIRED",
        message: "HTTPS connection is required.",
      });
    }
  }
  return next();
});

// Set HTTP security headers via Helmet
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    strictTransportSecurity:
      process.env.NODE_ENV === "production"
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
  })
);

// Enable CORS with explicit origin allowlist
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser / same-origin requests without Origin header (e.g. Postman, curl, img tags)
      if (!origin) return callback(null, true);

      const normalized = origin.trim().replace(/\/+$/, "");
      if (isOriginAllowed(normalized)) {
        return callback(null, true);
      }

      console.warn(`CORS blocked origin: ${normalized}`);
      return callback(
        new AppError("Origin is not allowed by CORS.", {
          statusCode: 403,
          code: "CORS_FORBIDDEN",
        })
      );
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

/* ================== GLOBAL MIDDLEWARES ================== */

// Request logging (dev only)
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// Body parsers with payload size limits
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

// Sanitize req.body, req.params, and req.query against NoSQL operator / prototype injection
app.use(sanitizeInputs);

// Request logger
app.use(requestLogger);

/* ================== ROUTES ================== */

// API versioning
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/media", mediaRoutes);

// Static files
app.use("/uploads", express.static(path.resolve(__dirname, "../uploads")));

/* ================== 404 HANDLER ================== */
app.use((req, res) => {
  return sendError(res, {
    statusCode: 404,
    code: "ROUTE_NOT_FOUND",
    message: "Route not found.",
  });
});

/* ================== GLOBAL ERROR HANDLER ================== */
app.use((err, req, res, next) => {
  console.error("Global Error:", err);

  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      fields: err.fields,
    });
  }

  if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return sendError(res, {
      statusCode: 400,
      code: "INVALID_JSON",
      message: "Malformed JSON in request body.",
    });
  }

  if (err instanceof multer.MulterError) {
    const isTooLarge = err.code === "LIMIT_FILE_SIZE";
    return sendError(res, {
      statusCode: 400,
      code: isTooLarge ? "FILE_TOO_LARGE" : "UPLOAD_ERROR",
      message: isTooLarge
        ? "Uploaded file exceeds the allowed size limit."
        : err.message,
      fields: err.field ? { [err.field]: err.message } : null,
    });
  }

  if (err.name === "ValidationError" && err.errors) {
    const fields = {};
    for (const [key, val] of Object.entries(err.errors)) {
      fields[key] = val.message;
    }
    return sendError(res, {
      statusCode: 422,
      code: "VALIDATION_ERROR",
      message: "Please fix the highlighted validation errors.",
      fields,
    });
  }

  if (err.code === 11000) {
    const duplicateFields = Object.keys(err.keyPattern || err.keyValue || {});
    const primaryField = duplicateFields[0] || "field";
    const isEmail = primaryField === "email";
    return sendError(res, {
      statusCode: 409,
      code: isEmail ? "EMAIL_ALREADY_REGISTERED" : "DUPLICATE_VALUE",
      message: isEmail
        ? "Email already registered."
        : `${primaryField} is already in use.`,
      fields: {
        [primaryField]: isEmail
          ? "Email already registered."
          : `${primaryField} is already in use.`,
      },
    });
  }

  if (err.name === "TokenExpiredError") {
    return sendError(res, {
      statusCode: 401,
      code: "TOKEN_EXPIRED",
      message: "Your session has expired. Please log in again.",
    });
  }

  if (err.name === "JsonWebTokenError") {
    return sendError(res, {
      statusCode: 401,
      code: "INVALID_TOKEN",
      message: "Invalid authentication token.",
    });
  }

  const statusCode = err.statusCode || 500;
  const code =
    err.code || (statusCode >= 500 ? "INTERNAL_SERVER_ERROR" : "BAD_REQUEST");
  const message =
    statusCode >= 500 && process.env.NODE_ENV === "production"
      ? "Something went wrong. Please try again later."
      : err.message || "Something went wrong. Please try again later.";

  return sendError(res, { statusCode, code, message, fields: err.fields });
});

module.exports = app;