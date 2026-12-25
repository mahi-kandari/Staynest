// Central error responses. Internal failures are logged in full
// server-side but answered with a generic message: raw error text
// (SQL details, file paths, provider messages) must never reach the
// client. Only errors explicitly marked `expose` (safe, user-facing
// messages such as the CORS rejection) or well-known client errors
// (bad JSON, oversized body, rejected upload) carry a message.

const GENERIC_MESSAGES = {
  400: 'Bad request',
  401: 'Not authorized',
  403: 'Forbidden',
  404: 'Not found',
  413: 'Request body is too large',
  429: 'Too many requests, please try again later',
};

const UPLOAD_MESSAGES = {
  LIMIT_FILE_SIZE: 'Each image must be 5 MB or smaller.',
  LIMIT_FILE_COUNT: 'Too many files in one upload.',
  LIMIT_FIELD_COUNT: 'Too many form fields in one upload.',
  LIMIT_FIELD_VALUE: 'A form field is too large.',
  LIMIT_PART_COUNT: 'Too many parts in one upload.',
  LIMIT_UNEXPECTED_FILE: 'Unexpected file field in upload.',
};

export const uploadErrorMessage = (error) => {
  if (error?.name === 'MulterError') {
    return UPLOAD_MESSAGES[error.code] || 'Upload was rejected.';
  }
  // fileFilter rejections are our own safe, user-facing messages.
  if (error?.expose) return error.message;
  return 'Upload was rejected.';
};

// For controller catch blocks: log the real error, answer generically.
export const sendServerError = (res, error, context = 'request') => {
  console.error(`Server error (${context}):`, error?.stack || error?.message || error);
  if (!res.headersSent) {
    res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err?.name === 'MulterError') {
    return res.status(400).json({ success: false, message: uploadErrorMessage(err) });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: GENERIC_MESSAGES[413] });
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    return res.status(400).json({ success: false, message: 'Request body is not valid JSON' });
  }

  const status = Number(err?.status || err?.statusCode) || 500;
  if (status >= 400 && status < 500) {
    const message = err?.expose && err.message
      ? err.message
      : GENERIC_MESSAGES[status] || 'Bad request';
    return res.status(status).json({ success: false, message });
  }

  console.error('Server error:', err?.stack || err?.message || err);
  return res.status(500).json({ success: false, message: 'Internal Server Error' });
};
