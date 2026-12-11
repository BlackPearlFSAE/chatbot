export function notFoundHandler(req, res) {
  res.status(404).json({
    error: "Not Found",
    message: `Route ${req.method} ${req.originalUrl} does not exist.`,
  });
}

export function errorHandler(err, req, res, _next) {
  console.error("[API Error]", {
    path: req.originalUrl,
    method: req.method,
    message: err.message,
  });

  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      error: "File Too Large",
      message: "Uploaded document exceeds maximum allowed size.",
    });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.name || "InternalServerError",
    message:
      statusCode === 500 && process.env.NODE_ENV === "production"
        ? "An unexpected server error occurred."
        : err.message,
  });
}
