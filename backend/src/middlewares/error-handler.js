export function errorHandler(err, req, res, next) {
  // Avoid writing a second response if headers have already been sent.
  if (res.headersSent) return next(err);

  const malformedJson = err?.type === 'entity.parse.failed' && err?.status === 400;
  const statusCode = malformedJson ? 400 : Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const message = malformedJson ? 'Request body must contain valid JSON.' : statusCode >= 500 ? 'Internal server error.' : err.message;

  if (statusCode >= 500) {
    // Keep request logs useful without serializing driver errors, URLs, or request bodies.
    console.error(
      JSON.stringify({
        level: 'error',
        message: 'Request failed.',
        method: req.method,
        route: req.route?.path ?? 'unmatched',
        statusCode,
      }),
    );
  }

  const response = { success: false, message, data: null };
  if (statusCode < 500 && Array.isArray(err.errors)) {
    response.errors = err.errors;
  }

  res.status(statusCode).json(response);
}
