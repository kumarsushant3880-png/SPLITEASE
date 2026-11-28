import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test'; process.env.ACCESS_TOKEN_SECRET = 'test-only-secret-that-is-at-least-32-characters-long';
process.env.ACCESS_TOKEN_TTL = '15m'; process.env.REFRESH_TOKEN_TTL = '7d'; process.env.CLIENT_ORIGIN = 'http://localhost:5173'; process.env.AUTH_RATE_LIMIT_MAX = '300';
let repl; let app; let User; let Group; let Expense; let summaryService;
before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); process.env.MONGODB_URI = repl.getUri(); await mongoose.connect(process.env.MONGODB_URI);
  ({ default: app } = await import('../src/app.js')); ({ default: User } = await import('../src/models/User.js'));
  ({ default: Group } = await import('../src/models/Group.js')); ({ default: Expense } = await import('../src/models/Expense.js'));
  ({ getReportSummary: summaryService } = await import('../src/services/reportService.js'));
  const Settlement = (await import('../src/models/Settlement.js')).default;
  await Promise.all([User.syncIndexes(), Group.syncIndexes(), Expense.syncIndexes(), Settlement.syncIndexes()]);
});
beforeEach(async () => { await Promise.all([Expense.deleteMany({}), Group.deleteMany({}), User.deleteMany({}), mongoose.model('Settlement').deleteMany({})]); });
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const auth = (token, method, path) => request(app)[method](path).set('Authorization', `Bearer ${token}`);
async function makeUser(name, email) {
  const response = await request(app).post('/api/v1/auth/register').send({ name, email, password: 'safePassword123' }).expect(201);
  return { id: response.body.user.id, token: response.body.accessToken };
}
async function setup() {
  const owner = await makeUser('Report Owner', 'report-owner@example.com'); const member = await makeUser('Report Member', 'report-member@example.com'); const outsider = await makeUser('Report Outsider', 'report-outsider@example.com');
  const group = await auth(owner.token, 'post', '/api/v1/groups').send({ name: 'Report Flat' }).expect(201);
  await auth(owner.token, 'post', `/api/v1/groups/${group.body.group.id}/members`).send({ email: 'report-member@example.com' }).expect(201);
  return { owner, member, outsider, groupId: group.body.group.id };
}
async function addExpense(actor, groupId, { title, amount, category = 'Food', date, participants, payer }) {
  return auth(actor.token, 'post', `/api/v1/groups/${groupId}/expenses`).send({
    title, amount, category, paidBy: payer || actor.id, participants: participants || [actor.id], expenseDate: date,
  }).expect(201);
}
const report = (path, query = {}) => `${path}?${new URLSearchParams(query)}`;

test('monthly totals include UTC date boundaries and separate expense values from settlement repayments', async () => {
  const { owner, member, groupId } = await setup();
  await addExpense(owner, groupId, { title: 'February bill', amount: 4, date: '2026-02-28T23:59:59.999Z' });
  await addExpense(owner, groupId, { title: 'March start', amount: 10, category: 'Groceries', date: '2026-03-01T00:00:00.000Z', participants: [owner.id, member.id] });
  await addExpense(owner, groupId, { title: 'March end', amount: 6, category: 'Rent', date: '2026-03-31T23:59:59.999Z' });
  await addExpense(owner, groupId, { title: 'April cost', amount: 8, date: '2026-04-10T12:00:00.000Z' });
  await auth(member.token, 'post', `/api/v1/groups/${groupId}/settlements`).send({ from: member.id, to: owner.id, amount: 1, note: '', idempotencyKey: randomUUID() }).expect(201);
  const response = await auth(owner.token, 'get', report('/api/v1/reports/summary', { month: '2026-03', groupId })).expect(200);
  assert.equal(response.body.totalPaise, 1600);
  assert.equal(response.body.expenseCount, 2);
  assert.equal(response.body.recentExpenses.some((row) => row.title === 'February bill'), false);
  const comparison = await summaryService(owner.id, { month: '2026-03', groupId, basis: 'group' }, new Date('2026-04-16T12:00:00.000Z'));
  assert.equal(comparison.currentMonth.totalPaise, 800);
  assert.equal(comparison.previousMonth.totalPaise, 1600);
  assert.equal(comparison.currentMonthToDate.elapsedDays, 16);
  assert.equal(comparison.previousMonthToDate.totalPaise, 1000);
  assert.equal(comparison.monthChangePercent, -20);
});

test('category and monthly aggregation groups actual expenses without counting participant shares as full expenses', async () => {
  const { owner, member, groupId } = await setup();
  await addExpense(owner, groupId, { title: 'Shared food', amount: 10, category: 'Food', date: '2026-03-12T12:00:00.000Z', participants: [owner.id, member.id] });
  await addExpense(owner, groupId, { title: 'Flat rent', amount: 20, category: 'Rent', date: '2026-03-25T12:00:00.000Z' });
  const categories = await auth(owner.token, 'get', report('/api/v1/reports/categories', { month: '2026-03', groupId })).expect(200);
  assert.deepEqual(categories.body.categories.map((row) => [row.category, row.totalPaise, row.expenseCount]), [['Rent', 2000, 1], ['Food', 1000, 1]]);
  const monthly = await auth(owner.token, 'get', report('/api/v1/reports/monthly', { from: '2026-03-01', to: '2026-03-31', groupId })).expect(200);
  assert.deepEqual(monthly.body.months, [{ month: '2026-03', totalPaise: 3000, expenseCount: 2 }]);
});

test('group filter and personal-share basis return only records the caller may see', async () => {
  const { owner, member, outsider, groupId } = await setup();
  const second = await auth(outsider.token, 'post', '/api/v1/groups').send({ name: 'Private Flat' }).expect(201);
  await addExpense(owner, groupId, { title: 'Shared dinner', amount: 12, date: '2026-03-10T12:00:00.000Z', participants: [owner.id, member.id] });
  await addExpense(outsider, second.body.group.id, { title: 'Private purchase', amount: 99, date: '2026-03-10T12:00:00.000Z' });
  const personal = await auth(member.token, 'get', report('/api/v1/reports/summary', { month: '2026-03', basis: 'personal' })).expect(200);
  assert.equal(personal.body.totalPaise, 600);
  assert.equal(personal.body.recentExpenses[0].amountPaise, 1200);
  assert.equal(personal.body.recentExpenses[0].sharePaise, 600);
  assert.equal(personal.body.recentExpenses[0].reportedAmountPaise, 600);
  await auth(member.token, 'get', report('/api/v1/reports/summary', { month: '2026-03', groupId: second.body.group.id })).expect(404);
  const all = await auth(member.token, 'get', report('/api/v1/reports/groups', { month: '2026-03' })).expect(200);
  assert.deepEqual(all.body.groups.map((row) => row.name), ['Report Flat']);
});

test('CSV export escapes formula cells, commas, quotes and newlines', async () => {
  const owner = await makeUser('=Unsafe Payer', 'csv-owner@example.com');
  const group = await auth(owner.token, 'post', '/api/v1/groups').send({ name: 'Flat, "North"\nUnit' }).expect(201);
  await addExpense(owner, group.body.group.id, { title: '=SUM(1,1)\n"cell"', amount: 3.5, date: '2026-03-15T12:00:00.000Z' });
  const csv = await auth(owner.token, 'get', report('/api/v1/reports/export.csv', { from: '2026-03-01', to: '2026-03-31' })).expect(200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.headers['content-disposition'], /attachment/);
  assert.ok(csv.text.startsWith('\uFEFF'));
  assert.match(csv.text, /"'\=SUM\(1,1\)\n""cell"""/);
  assert.match(csv.text, /"Flat, ""North""\nUnit"/);
  assert.match(csv.text, /"'=Unsafe Payer"/);
});

test('reports require authentication and reject invalid dates, periods, and IDs', async () => {
  const { owner } = await setup();
  await request(app).get('/api/v1/reports/summary').expect(401);
  await auth(owner.token, 'get', report('/api/v1/reports/summary', { from: '2026-02-31', to: '2026-03-01' })).expect(400);
  await auth(owner.token, 'get', report('/api/v1/reports/summary', { from: '2026-04-01', to: '2026-03-01' })).expect(400);
  await auth(owner.token, 'get', report('/api/v1/reports/summary', { month: '2026-13' })).expect(400);
  await auth(owner.token, 'get', report('/api/v1/reports/summary', { groupId: 'not-an-object-id' })).expect(400);
  await auth(owner.token, 'get', report('/api/v1/reports/summary', { from: '2010-01-01', to: '2026-01-01' })).expect(400);
});
