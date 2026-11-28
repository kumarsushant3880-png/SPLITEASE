import User from '../models/User.js';
import {
  authenticateUser,
  clearRefreshCookie,
  getCookieName,
  getPublicUser,
  getRefreshCookieOptions,
  registerUser,
  revokeCurrentSession,
  rotateRefreshToken,
} from '../services/authService.js';

function setRefreshCookie(response, token) {
  const options = getRefreshCookieOptions();
  response.cookie(getCookieName(), token, options);
}

function sendAuthResponse(response, result, status = 200) {
  setRefreshCookie(response, result.refreshToken);
  return response.status(status).json({ user: result.user, accessToken: result.accessToken });
}

export async function register(request, response, next) {
  try {
    const result = await registerUser(request.validatedBody);
    return sendAuthResponse(response, result, 201);
  } catch (error) {
    return next(error);
  }
}

export async function login(request, response, next) {
  try {
    const result = await authenticateUser(request.validatedBody.email, request.validatedBody.password);
    if (!result) {
      const error = new Error('Email or password is incorrect.');
      error.status = 401;
      return next(error);
    }
    return sendAuthResponse(response, result);
  } catch (error) {
    return next(error);
  }
}

export async function refresh(request, response, next) {
  try {
    const result = await rotateRefreshToken(request.cookies[getCookieName()]);
    if (result.error) {
      clearRefreshCookie(response);
      const error = new Error(result.error === 'reuse' ? 'Refresh token reuse detected. Please sign in again.' : 'Refresh session is invalid. Please sign in again.');
      error.status = 401;
      return next(error);
    }
    return sendAuthResponse(response, result);
  } catch (error) {
    return next(error);
  }
}

export async function logout(request, response, next) {
  try {
    await revokeCurrentSession(request.cookies[getCookieName()]);
    clearRefreshCookie(response);
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
}

export async function currentUser(request, response, next) {
  try {
    const user = await User.findById(request.user.id);
    if (!user) {
      const error = new Error('Authentication is required.');
      error.status = 401;
      return next(error);
    }
    return response.json({ user: getPublicUser(user) });
  } catch (error) {
    return next(error);
  }
}
