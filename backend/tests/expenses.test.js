import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { calculateSplits, toAmountPaise } from '../src/services/expenseService.js';

process.env.NODE_ENV = 'test';
process.env.ACCESS_TOKEN_SECRET = 'test-only-secret-that-is-at-least-32-characters-long';
process.env.ACCESS_TOKEN_TTL = '15m'; process.env.REFRESH_TOKEN_TTL = '7d';
process.env.CLIENT_ORIGIN = 'http://localhost:5173'; process.env.AUTH_RATE_LIMIT_MAX = '200';
let replSet; let app; let User; let Group; let Expense;

before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); process.env.MONGODB_URI = replSet.getUri();
  await mongoose.connect(process.env.MONGODB_URI); ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/models/User.js')); ({ default: Group } = await import('../src/models/Group.js'));
  ({ default: Expense } = await import('../src/models/Expense.js'));
  await Promise.all([User.syncIndexes(), Group.syncIndexes(), Expense.syncIndexes()]);
});
beforeEach(async () => { await Promise.all([User.deleteMany({}), Group.deleteMany({}), Expense.deleteMany({})]); });
after(async () => { await mongoose.disconnect(); await replSet?.stop(); });

test('equal split and deterministic remainder always preserve the paise total', () => {
  const users = ['bbbbbbbbbbbbbbbbbbbbbbbb', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'cccccccccccccccccccccccc'];
  const exact = calculateSplits(1200, users);
  assert.deepEqual(exact.map((s) => s.amountPaise), [400, 400, 400]);
  const remainder = calculateSplits(1000, users);
  assert.deepEqual(remainder.map((s) => s.amountPaise), [334, 333, 333]);
  assert.equal(remainder.reduce((sum, s) => sum + s.amountPaise, 0), 1000);
  assert.deepEqual(remainder, calculateSplits(1000, [...users].reverse()));
});

test('rupees convert only to safe positive paise precision', () => {
  assert.equal(toAmountPaise(12.34), 1234);
  for (const bad of [0, -1, 1.001, Number.MAX_SAFE_INTEGER, NaN, Infinity]) assert.throws(() => toAmountPaise(bad));
});

async function user(name, email) {
  const response = await request(app).post('/api/v1/auth/register').send({ name, email, password: 'safePassword123' });
  return { id: response.body.user.id, token: response.body.accessToken };
}
const call = (token, method, path) => request(app)[method](path).set('Authorization', `Bearer ${token}`);
async function setup() {
  const owner = await user('Expense Owner', 'expense-owner@example.com');
  const member = await user('Expense Member', 'expense-member@example.com');
  const outsider = await user('Expense Outsider', 'expense-outsider@example.com');
  const created = await call(owner.token, 'post', '/api/v1/groups').send({ name: 'Expense Flat' });
  const groupId = created.body.group.id;
  await call(owner.token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: 'expense-member@example.com' });
  return { owner, member, outsider, groupId };
}
const payload = (owner, member, extra = {}) => ({
  title: 'Shared groceries', amount: 10, category: 'Groceries', paidBy: owner.id,
  participants: [owner.id, member.id], expenseDate: '2026-11-28T12:00:00.000Z', ...extra,
});

test('creates, lists, views and deletes expenses with curated participant shares', async () => {
  const { owner, member, groupId } = await setup(); const path = `/api/v1/groups/${groupId}/expenses`;
  const created = await call(owner.token, 'post', path).send(payload(owner, member)).expect(201);
  const expense = created.body.expense;
  assert.equal(expense.amountPaise, 1000); assert.equal(expense.splits.reduce((s, x) => s + x.amountPaise, 0), 1000);
  assert.equal(expense.splits.every((s) => s.user.name && s.user.email), true);
  assert.equal(JSON.stringify(expense).includes('passwordHash'), false);
  assert.equal(JSON.stringify(expense).includes('tokenHash'), false);
  await call(member.token, 'get', `${path}/${expense.id}`).expect(200);
  await call(owner.token, 'get', path).expect(200);
  await call(owner.token, 'delete', `${path}/${expense.id}`).expect(204);
  await call(owner.token, 'get', `${path}/${expense.id}`).expect(404);
});

test('rejects malformed amounts, empty or duplicate participants, nonparticipant payer and nonmembers', async () => {
  const { owner, member, outsider, groupId } = await setup(); const path = `/api/v1/groups/${groupId}/expenses`;
  for (const badAmount of [0, -1, 1.001, 1e100]) await call(owner.token, 'post', path).send(payload(owner, member, { amount: badAmount })).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { participants: [] })).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { participants: [owner.id, owner.id] })).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { paidBy: member.id, participants: [owner.id] })).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { participants: [owner.id, outsider.id] })).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { paidBy: outsider.id, participants: [owner.id, outsider.id] })).expect(400);
  await call(owner.token, 'post', path).send({ ...payload(owner, member), createdBy: owner.id }).expect(400);
  await call(owner.token, 'post', path).send({ ...payload(owner, member), splits: [] }).expect(400);
});

test('hides expenses from outsiders and rejects unrelated edits/deletes', async () => {
  const { owner, member, outsider, groupId } = await setup(); const path = `/api/v1/groups/${groupId}/expenses`;
  const created = await call(member.token, 'post', path).send(payload(owner, member)).expect(201);
  await call(outsider.token, 'get', path).expect(404);
  await call(outsider.token, 'get', `${path}/${created.body.expense.id}`).expect(404);
  await call(outsider.token, 'patch', `${path}/${created.body.expense.id}`).send(payload(owner, member)).expect(404);
  await call(outsider.token, 'delete', `${path}/${created.body.expense.id}`).expect(404);
  await call(owner.token, 'patch', `${path}/${created.body.expense.id}`).send(payload(owner, member, { amount: 20 })).expect(200);
  await call(member.token, 'delete', `${path}/${created.body.expense.id}`).expect(204);
});

test('supports filtered and paginated expense listing', async () => {
  const { owner, member, groupId } = await setup(); const path = `/api/v1/groups/${groupId}/expenses`;
  await call(owner.token, 'post', path).send(payload(owner, member)).expect(201);
  await call(owner.token, 'post', path).send(payload(owner, member, { title: 'Bus ticket', amount: 3, category: 'Transport', expenseDate: '2026-11-27T12:00:00.000Z' })).expect(201);
  const page = await call(owner.token, 'get', `${path}?page=1&limit=1`).expect(200);
  assert.equal(page.body.expenses.length, 1); assert.equal(page.body.pagination.total, 2); assert.equal(page.body.pagination.pages, 2);
  const filtered = await call(owner.token, 'get', `${path}?category=Transport&from=2026-11-27T00:00:00.000Z&to=2026-11-27T23:59:59.000Z`).expect(200);
  assert.equal(filtered.body.expenses.length, 1); assert.equal(filtered.body.expenses[0].category, 'Transport');
});

test('returns validation errors for invalid group/expense IDs, malformed dates and unknown categories', async () => {
  const { owner, member, groupId } = await setup(); const path = `/api/v1/groups/${groupId}/expenses`;
  await call(owner.token, 'get', '/api/v1/groups/nope/expenses').expect(400);
  await call(owner.token, 'get', `${path}/nope`).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { expenseDate: 'not-a-date' })).expect(400);
  await call(owner.token, 'post', path).send(payload(owner, member, { category: 'Bills' })).expect(400);
  await call(owner.token, 'get', `${path}?page=0`).expect(400);
});
