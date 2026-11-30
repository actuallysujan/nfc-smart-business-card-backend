class AppError extends Error {
  constructor(
    message,
    { statusCode = 400, code = "BAD_REQUEST", fields = null } = {}
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}

const sendSuccess = (
  res,
  { statusCode = 200, message = "Success", data = null } = {}
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    error: null,
  });
};

const sendError = (
  res,
  {
    statusCode = 500,
    code = "INTERNAL_SERVER_ERROR",
    message = "Something went wrong. Please try again later.",
    fields = null,
  } = {}
) => {
  const errorPayload = {
    code,
    message,
  };

  if (fields && Object.keys(fields).length > 0) {
    errorPayload.fields = fields;
  }

  return res.status(statusCode).json({
    success: false,
    data: null,
    error: errorPayload,
  });
};

module.exports = {
  AppError,
  sendSuccess,
  sendError,
};
