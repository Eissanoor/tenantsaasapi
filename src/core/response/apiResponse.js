export function successResponse({ data = null, meta, requestId }) {
  const body = {
    success: true,
    data,
    requestId,
  };

  if (meta) {
    body.meta = meta;
  }

  return body;
}

export function errorResponse({ code, message, details, requestId }) {
  const error = { code, message };

  if (details) {
    error.details = details;
  }

  return {
    success: false,
    error,
    requestId,
  };
}

export function sendSuccess(res, { data = null, meta, statusCode = 200 } = {}) {
  return res.status(statusCode).json(
    successResponse({
      data,
      meta,
      requestId: res.req.requestId,
    }),
  );
}
