export function notFoundHandler(_request, _response, next) {
  const error = new Error('The requested route was not found.');
  error.status = 404;
  next(error);
}

export function errorHandler(error, _request, response, _next) {
  if (error?.code === 11000) {
    return response.status(409).json({ message: 'An account with this email already exists.' });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  const payload = { message: status >= 500 ? 'An unexpected server error occurred.' : error.message };
  if (error.details && status < 500) payload.details = error.details;
  return response.status(status).json(payload);
}
