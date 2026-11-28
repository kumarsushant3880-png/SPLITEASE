import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import RefreshSession from '../models/RefreshSession.js';
import User from '../models/User.js';
import { validateEnvironment } from '../config/env.js';

const COOKIE_NAME = 'splitease_refresh';
const COOKIE_PATH = '/api/v1/auth';
const BCRYPT_COST = 12;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(32).toString('hex'), BCRYPT_COST);

export function getRefreshCookieOptions(maxAge) {
  const config = validateEnvironment({ requireDatabase: false });
  return {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: config.nodeEnv === 'production' ? 'none' : 'lax',
    path: COOKIE_PATH,
    maxAge: maxAge ?? config.refreshTokenTtlMs,
  };
}

export function clearRefreshCookie(response) {
  response.clearCookie(COOKIE_NAME, getRefreshCookieOptions(0));
}

export function getCookieName() {
  return COOKIE_NAME;
}

export function signAccessToken(user) {
  const config = validateEnvironment({ requireDatabase: false });
  return jwt.sign({ sub: user.id, role: user.role }, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: config.accessTokenTtl,
    issuer: 'splitease-api',
    audience: 'splitease-client',
  });
}

export function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function createRefreshSession(userId, session = null, familyId = randomUUID()) {
  const config = validateEnvironment();
  const rawToken = randomBytes(48).toString('base64url');
  const refreshSession = new RefreshSession({
    user: userId,
    tokenHash: hashRefreshToken(rawToken),
    familyId,
    expiresAt: new Date(Date.now() + config.refreshTokenTtlMs),
  });
  await refreshSession.save(session ? { session } : undefined);
  return { rawToken, sessionId: refreshSession.id, user: userId };
}

export async function createAuthResponse(user, session = null) {
  const refresh = await createRefreshSession(user.id, session);
  return { user: publicUser(user), accessToken: signAccessToken(user), refreshToken: refresh.rawToken };
}

export async function rotateRefreshToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return { error: 'invalid' };
  const hashedToken = hashRefreshToken(rawToken);
  let outcome = { error: 'invalid' };

  await mongoose.connection.transaction(async (session) => {
    const current = await RefreshSession.findOne({ tokenHash: hashedToken }).select('+tokenHash').session(session);
    if (!current) return;

    const now = new Date();
    if (current.revokedAt) {
      await RefreshSession.updateMany(
        { familyId: current.familyId, revokedAt: null },
        { $set: { revokedAt: now } },
        { session },
      );
      outcome = { error: 'reuse' };
      return;
    }

    if (current.expiresAt <= now) {
      current.revokedAt = now;
      await current.save({ session });
      outcome = { error: 'invalid' };
      return;
    }

    const successor = await createRefreshSession(current.user, session, current.familyId);
    const claimed = await RefreshSession.findOneAndUpdate(
      { _id: current.id, revokedAt: null, expiresAt: { $gt: now } },
      { $set: { revokedAt: now, replacedBySessionId: successor.sessionId } },
      { new: true, session },
    );

    if (!claimed) {
      await RefreshSession.deleteOne({ _id: successor.sessionId }, { session });
      outcome = { error: 'reuse' };
      return;
    }

    const user = await User.findById(current.user).session(session);
    if (!user) {
      await RefreshSession.deleteOne({ _id: successor.sessionId }, { session });
      outcome = { error: 'invalid' };
      return;
    }
    outcome = {
      user: publicUser(user),
      accessToken: signAccessToken(user),
      refreshToken: successor.rawToken,
    };
  });

  return outcome;
}

export async function revokeCurrentSession(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return;
  await RefreshSession.updateOne(
    { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function registerUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = await User.create({ name, email, passwordHash, role: 'member' });
  return createAuthResponse(user);
}

export async function authenticateUser(email, password) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    // Keep password comparison work similar for an unknown email.
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    return null;
  }
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) return null;
  return createAuthResponse(user);
}

export function getPublicUser(user) {
  return publicUser(user);
}
