const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const userRepo = require("../modules/auth/auth.repository");
const { sendError } = require("../utils/apiResponse");

exports.protect = (roles = []) => {
  return async (req, res, next) => {
    try {
      if (!process.env.JWT_SECRET) {
        return sendError(res, {
          statusCode: 500,
          code: "SERVER_CONFIG_ERROR",
          message: "Server authentication is not configured.",
        });
      }

      const authHeader = req.headers.authorization;
      const token =
        typeof authHeader === "string" && authHeader.startsWith("Bearer ")
          ? authHeader.split(" ")[1]
          : null;

      if (!token) {
        return sendError(res, {
          statusCode: 401,
          code: "TOKEN_MISSING",
          message: "Authentication token is required.",
        });
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ["HS256"],
      });

      if (
        !decoded?.userId ||
        !mongoose.Types.ObjectId.isValid(decoded.userId)
      ) {
        return sendError(res, {
          statusCode: 401,
          code: "INVALID_TOKEN",
          message: "Invalid authentication token.",
        });
      }

      const user = await userRepo.findById(decoded.userId);

      if (!user) {
        return sendError(res, {
          statusCode: 401,
          code: "UNAUTHORIZED",
          message: "Account not found or unauthorized.",
        });
      }

      if (!user.isActive) {
        return sendError(res, {
          statusCode: 403,
          code: "ACCOUNT_DEACTIVATED",
          message: "Your account has been deactivated.",
        });
      }

      if (roles.length && !roles.includes(user.role)) {
        return sendError(res, {
          statusCode: 403,
          code: "FORBIDDEN",
          message: "You do not have permission to perform this action.",
        });
      }

      req.user = user;
      return next();
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return sendError(res, {
          statusCode: 401,
          code: "TOKEN_EXPIRED",
          message: "Your session has expired. Please log in again.",
        });
      }
      return sendError(res, {
        statusCode: 401,
        code: "INVALID_TOKEN",
        message: "Invalid authentication token.",
      });
    }
  };
};
