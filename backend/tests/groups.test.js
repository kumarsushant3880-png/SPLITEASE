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
let Group;
let Expense;
let Settlement;

before(async () => {
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replicaSet.getUri();
  await mongoose.connect(process.env.MONGODB_URI);
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/models/User.js'));
  ({ default: Group } = await import('../src/models/Group.js'));
  ({ default: Expense } = await import('../src/models/Expense.js'));
  ({ default: Settlement } = await import('../src/models/Settlement.js'));
  await Promise.all([User.syncIndexes(), Group.syncIndexes(), Expense.syncIndexes(), Settlement.syncIndexes()]);
});

beforeEach(async () => {
  await Promise.all([Expense.deleteMany({}), Settlement.deleteMany({}), Group.deleteMany({}), User.deleteMany({})]);
});

after(async () => {
  await mongoose.disconnect();
  await replicaSet?.stop();
});

async function makeUser(name, email) {
  const response = await request(app).post('/api/v1/auth/register').send({ name, email, password: 'safePassword123' });
  assert.equal(response.status, 201);
  return { user: response.body.user, token: response.body.accessToken };
}

function asUser(token, method, path) {
  return request(app)[method](path).set('Authorization', `Bearer ${token}`);
}

test('creates a group with its creator as owner and only member', async () => {
  const owner = await makeUser('Group Owner', 'owner@example.com');
  const response = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Maple Flat' });
  assert.equal(response.status, 201);
  assert.equal(response.body.group.owner.id, owner.user.id);
  assert.deepEqual(response.body.group.members.map((member) => member.id), [owner.user.id]);
});

test('lists only groups the authenticated caller belongs to', async () => {
  const ownerA = await makeUser('Owner One', 'one@example.com');
  const ownerB = await makeUser('Owner Two', 'two@example.com');
  await asUser(ownerA.token, 'post', '/api/v1/groups').send({ name: 'First Flat' }).expect(201);
  await asUser(ownerB.token, 'post', '/api/v1/groups').send({ name: 'Second Flat' }).expect(201);
  const response = await asUser(ownerA.token, 'get', '/api/v1/groups').expect(200);
  assert.deepEqual(response.body.groups.map((group) => group.name), ['First Flat']);
});

test('members can view group details but outsiders cannot', async () => {
  const owner = await makeUser('Owner User', 'owner@example.com');
  const member = await makeUser('Member User', 'member@example.com');
  const outsider = await makeUser('Outside User', 'outside@example.com');
  const created = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Cedar House' });
  await asUser(owner.token, 'post', `/api/v1/groups/${created.body.group.id}/members`).send({ email: member.user.email }).expect(201);
  const details = await asUser(member.token, 'get', `/api/v1/groups/${created.body.group.id}`).expect(200);
  assert.equal(details.body.group.members.length, 2);
  assert.equal(JSON.stringify(details.body).includes('passwordHash'), false);
  assert.equal(JSON.stringify(details.body).includes('tokenHash'), false);
  await asUser(outsider.token, 'get', `/api/v1/groups/${created.body.group.id}`).expect(404);
});

test('owner may rename, add a registered member, and remove an eligible member', async () => {
  const owner = await makeUser('Owner User', 'owner@example.com');
  const member = await makeUser('Member User', 'member@example.com');
  const created = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Old Flat' });
  const groupId = created.body.group.id;
  const renamed = await asUser(owner.token, 'patch', `/api/v1/groups/${groupId}`).send({ name: 'New Flat' }).expect(200);
  assert.equal(renamed.body.group.name, 'New Flat');
  const added = await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: ` ${member.user.email.toUpperCase()} ` }).expect(201);
  assert.equal(added.body.group.members.length, 2);
  const removed = await asUser(owner.token, 'delete', `/api/v1/groups/${groupId}/members/${member.user.id}`).expect(200);
  assert.equal(removed.body.group.members.length, 1);
});

test('rejects owner-only actions by ordinary members and duplicate membership', async () => {
  const owner = await makeUser('Owner User', 'owner@example.com');
  const member = await makeUser('Member User', 'member@example.com');
  const created = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Shared Flat' });
  const groupId = created.body.group.id;
  await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: member.user.email }).expect(201);
  await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: member.user.email }).expect(409);
  await asUser(member.token, 'patch', `/api/v1/groups/${groupId}`).send({ name: 'Takeover' }).expect(403);
  await asUser(member.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: owner.user.email }).expect(403);
  await asUser(member.token, 'delete', `/api/v1/groups/${groupId}/members/${owner.user.id}`).expect(403);
  await asUser(member.token, 'post', `/api/v1/groups/${groupId}/transfer-ownership`).send({ userId: member.user.id }).expect(403);
});

test('prevents owner self-removal and transfers ownership only to an existing member', async () => {
  const owner = await makeUser('Owner User', 'owner@example.com');
  const member = await makeUser('Member User', 'member@example.com');
  const outsider = await makeUser('Outside User', 'outside@example.com');
  const created = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Transfer Flat' });
  const groupId = created.body.group.id;
  await asUser(owner.token, 'delete', `/api/v1/groups/${groupId}/members/${owner.user.id}`).expect(409);
  await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/transfer-ownership`).send({ userId: outsider.user.id }).expect(400);
  const transferred = await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: member.user.email }).expect(201);
  assert.equal(transferred.body.group.members.length, 2);
  const result = await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/transfer-ownership`).send({ userId: member.user.id }).expect(200);
  assert.equal(result.body.group.owner.id, member.user.id);
  await asUser(member.token, 'patch', `/api/v1/groups/${groupId}`).send({ name: 'Member Owns It' }).expect(200);
});

test('prevents removing a member referenced by financial history', async () => {
  const owner = await makeUser('Ledger Owner', 'ledger-owner@example.com');
  const roommate = await makeUser('Ledger Roommate', 'ledger-roommate@example.com');
  const created = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Ledger Flat' }).expect(201);
  const groupId = created.body.group.id;
  await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: 'ledger-roommate@example.com' }).expect(201);
  await asUser(owner.token, 'post', `/api/v1/groups/${groupId}/expenses`).send({
    title: 'Shared utilities', amount: 10, category: 'Utilities', paidBy: owner.user.id,
    participants: [owner.user.id, roommate.user.id], expenseDate: '2026-11-28T12:00:00.000Z',
  }).expect(201);
  await asUser(owner.token, 'delete', `/api/v1/groups/${groupId}/members/${roommate.user.id}`).expect(409);
  const remaining = await asUser(owner.token, 'get', `/api/v1/groups/${groupId}`).expect(200);
  assert.equal(remaining.body.group.members.some((member) => member.id === roommate.user.id), true);
});

test('validates group IDs, names, member emails and body fields', async () => {
  const owner = await makeUser('Owner User', 'owner@example.com');
  await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'x' }).expect(400);
  await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Valid', owner: owner.user.id }).expect(400);
  await asUser(owner.token, 'get', '/api/v1/groups/not-an-id').expect(400);
  const created = await asUser(owner.token, 'post', '/api/v1/groups').send({ name: 'Valid Flat' }).expect(201);
  await asUser(owner.token, 'post', `/api/v1/groups/${created.body.group.id}/members`).send({ email: 'not-an-email' }).expect(400);
  await asUser(owner.token, 'delete', `/api/v1/groups/${created.body.group.id}/members/not-an-id`).expect(400);
  await asUser(owner.token, 'post', `/api/v1/groups/${created.body.group.id}/transfer-ownership`).send({ userId: 'not-an-id' }).expect(400);
});

test('group APIs require an access token', async () => {
  await request(app).get('/api/v1/groups').expect(401);
});
