import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function authenticate(request, _response, next) {
  const [scheme, token] = (request.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    const error = new Error('Authentication is required.');
    error.status = 401;
    return next(error);
  }

  try {
    const claims = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, {
      issuer: 'splitease-api',
      audience: 'splitease-client',
    });
    const user = await User.findById(claims.sub);
    if (!user) {
      const error = new Error('Authentication is required.');
      error.status = 401;
      return next(error);
    }
    request.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      const authError = new Error('Access token is invalid or expired.');
      authError.status = 401;
      return next(authError);
    }
    return next(error);
  }
}
