export function requireSameOrigin(request, _response, next) {
  const expectedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const origin = request.get('origin');
  if (!origin || origin !== expectedOrigin) {
    const error = new Error('Request origin is not allowed.');
    error.status = 403;
    return next(error);
  }
  return next();
}
