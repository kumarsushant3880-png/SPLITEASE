import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.ACCESS_TOKEN_SECRET = 'test-only-secret-that-is-at-least-32-characters-long';
process.env.ACCESS_TOKEN_TTL = '15m';
process.env.REFRESH_TOKEN_TTL = '7d';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.AUTH_RATE_LIMIT_MAX = '100';

let replicaSet;
let app;
let User;
let RefreshSession;

before(async () => {
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replicaSet.getUri();
  await mongoose.connect(process.env.MONGODB_URI);
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/models/User.js'));
  ({ default: RefreshSession } = await import('../src/models/RefreshSession.js'));
  await Promise.all([User.syncIndexes(), RefreshSession.syncIndexes()]);
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), RefreshSession.deleteMany({})]);
});

after(async () => {
  await mongoose.disconnect();
  await replicaSet?.stop();
});

function refreshCookie(response) {
  const setCookie = response.headers['set-cookie']?.find((value) => value.startsWith('splitease_refresh='));
  return setCookie?.split(';')[0];
}

function origin(requestBuilder) {
  return requestBuilder.set('Origin', process.env.CLIENT_ORIGIN);
}

test('registration hashes the password, normalizes email, and returns a member session', async () => {
  const response = await request(app).post('/api/v1/auth/register').send({
    name: 'Riya Kumar', email: ' RIYA@example.com ', password: 'safePassword123',
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.user.email, 'riya@example.com');
  assert.equal(response.body.user.role, 'member');
  assert.ok(response.body.accessToken);
  assert.equal(JSON.stringify(response.body).includes('passwordHash'), false);
  assert.match(refreshCookie(response), /^splitease_refresh=/);
  const stored = await User.findOne({ email: 'riya@example.com' }).select('+passwordHash');
  assert.notEqual(stored.passwordHash, 'safePassword123');
  assert.match(stored.passwordHash, /^\$2[aby]\$/);
  const storedSession = await RefreshSession.findOne({ user: stored.id }).select('+tokenHash');
  assert.match(storedSession.tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(storedSession.tokenHash, decodeURIComponent(refreshCookie(response).slice('splitease_refresh='.length)));
});

test('public registration cannot assign the admin role', async () => {
  const response = await request(app).post('/api/v1/auth/register').send({
    name: 'Admin Attempt', email: 'attempt@example.com', password: 'safePassword123', role: 'admin',
  });
  assert.equal(response.status, 400);
  assert.equal(await User.countDocuments(), 0);
});

test('duplicate email returns conflict, including different email casing', async () => {
  await request(app).post('/api/v1/auth/register').send({ name: 'First User', email: 'same@example.com', password: 'safePassword123' }).expect(201);
  const response = await request(app).post('/api/v1/auth/register').send({ name: 'Second User', email: 'SAME@example.com', password: 'anotherSafe123' });
  assert.equal(response.status, 409);
});

test('login accepts valid credentials and rejects invalid credentials generically', async () => {
  await request(app).post('/api/v1/auth/register').send({ name: 'Login User', email: 'login@example.com', password: 'safePassword123' }).expect(201);
  const success = await request(app).post('/api/v1/auth/login').send({ email: 'LOGIN@example.com', password: 'safePassword123' });
  assert.equal(success.status, 200);
  assert.equal(success.body.user.email, 'login@example.com');
  assert.ok(refreshCookie(success));

  const invalid = await request(app).post('/api/v1/auth/login').send({ email: 'login@example.com', password: 'wrongPassword' });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.body.message, 'Email or password is incorrect.');
  const unknownEmail = await request(app).post('/api/v1/auth/login').send({ email: 'missing@example.com', password: 'wrongPassword' });
  assert.equal(unknownEmail.status, 401);
  assert.equal(unknownEmail.body.message, invalid.body.message);
});

test('the current-user route requires a valid access token', async () => {
  const registration = await request(app).post('/api/v1/auth/register').send({ name: 'Protected User', email: 'protected@example.com', password: 'safePassword123' });
  await request(app).get('/api/v1/auth/me').expect(401);
  const response = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${registration.body.accessToken}`);
  assert.equal(response.status, 200);
  assert.equal(response.body.user.email, 'protected@example.com');
});

test('refresh rotates tokens and reuse of the old token revokes its family', async () => {
  const registration = await request(app).post('/api/v1/auth/register').send({ name: 'Refresh User', email: 'refresh@example.com', password: 'safePassword123' });
  const firstCookie = refreshCookie(registration);
  const rotated = await origin(request(app).post('/api/v1/auth/refresh').set('Cookie', firstCookie));
  assert.equal(rotated.status, 200);
  const nextCookie = refreshCookie(rotated);
  assert.ok(nextCookie);
  assert.notEqual(nextCookie, firstCookie);

  const reuse = await origin(request(app).post('/api/v1/auth/refresh').set('Cookie', firstCookie));
  assert.equal(reuse.status, 401);
  const familySession = await RefreshSession.findOne({ user: registration.body.user.id });
  assert.ok(familySession.revokedAt);

  const afterReuse = await origin(request(app).post('/api/v1/auth/refresh').set('Cookie', nextCookie));
  assert.equal(afterReuse.status, 401);
});

test('logout revokes only the presented refresh session', async () => {
  const registration = await request(app).post('/api/v1/auth/register').send({ name: 'Logout User', email: 'logout@example.com', password: 'safePassword123' });
  const secondLogin = await request(app).post('/api/v1/auth/login').send({ email: 'logout@example.com', password: 'safePassword123' });
  const logout = await origin(request(app).post('/api/v1/auth/logout').set('Cookie', refreshCookie(registration)));
  assert.equal(logout.status, 204);
  assert.equal(logout.headers['set-cookie']?.[0]?.includes('Max-Age=0'), true);
  const refresh = await origin(request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie(registration)));
  assert.equal(refresh.status, 401);
  assert.equal(await RefreshSession.countDocuments({ user: registration.body.user.id, revokedAt: null }), 1);
  const otherSessionStillWorks = await origin(request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie(secondLogin)));
  assert.equal(otherSessionStillWorks.status, 200);
});

test('refresh and logout reject requests without the configured origin', async () => {
  const response = await request(app).post('/api/v1/auth/refresh').set('Origin', 'https://attacker.example');
  assert.equal(response.status, 403);
});
