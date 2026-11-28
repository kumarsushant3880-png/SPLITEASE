import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test'; process.env.ACCESS_TOKEN_SECRET = 'test-only-secret-that-is-at-least-32-characters-long';
process.env.ACCESS_TOKEN_TTL = '15m'; process.env.REFRESH_TOKEN_TTL = '7d'; process.env.CLIENT_ORIGIN = 'http://localhost:5173'; process.env.AUTH_RATE_LIMIT_MAX = '200';
let repl; let app; let User; let Group; let Expense; let Settlement; let calculate;
before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); process.env.MONGODB_URI = repl.getUri(); await mongoose.connect(process.env.MONGODB_URI);
  ({ default: app } = await import('../src/app.js')); ({ default: User } = await import('../src/models/User.js'));
  ({ default: Group } = await import('../src/models/Group.js')); ({ default: Expense } = await import('../src/models/Expense.js'));
  ({ default: Settlement } = await import('../src/models/Settlement.js')); ({ calculateGroupBalances: calculate } = await import('../src/services/balanceService.js'));
  await Promise.all([User.syncIndexes(), Group.syncIndexes(), Expense.syncIndexes(), Settlement.syncIndexes()]);
});
beforeEach(async () => { await Promise.all([Expense.deleteMany({}), Settlement.deleteMany({}), Group.deleteMany({}), User.deleteMany({})]); });
after(async () => { await mongoose.disconnect(); await repl?.stop(); });
const auth = (token, method, path) => request(app)[method](path).set('Authorization', `Bearer ${token}`);
async function setup() {
  const people = [];
  for (const [name, email] of [['Asha','asha-balance@example.com'],['Bala','bala-balance@example.com'],['Chin','chin-balance@example.com'],['Outside','outside-balance@example.com']]) {
    const r = await request(app).post('/api/v1/auth/register').send({ name, email, password: 'safePassword123' }); people.push({ id: r.body.user.id, token: r.body.accessToken });
  }
  const groupResponse = await auth(people[0].token, 'post', '/api/v1/groups').send({ name: 'Balance Flat' }); const groupId = groupResponse.body.group.id;
  for (const p of people.slice(1,3)) await auth(people[0].token, 'post', `/api/v1/groups/${groupId}/members`).send({ email: (await User.findById(p.id)).email });
  return { people, groupId, path: `/api/v1/groups/${groupId}` };
}
async function expense(token, path, payer, participants, amount, title='Test expense') {
  return auth(token, 'post', `${path}/expenses`).send({ title, amount: amount / 100, category: 'Food', paidBy: payer, participants, expenseDate: '2026-11-28T10:00:00.000Z' }).expect(201);
}
function settlementBody(from,to,amount,key=randomUUID()){ return { from,to,amount,note:'cash repayment',idempotencyKey:key }; }

test('balances include multiple payers and deterministic odd-paise shares', async () => {
  const { people:[a,b,c], path, groupId } = await setup();
  await expense(a.token,path,a.id,[a.id,b.id,c.id],1000);
  await expense(b.token,path,b.id,[a.id,b.id],500,'Second bill');
  const result = await calculate(groupId);
  assert.equal(result.totalExpensePaise,1500);
  assert.deepEqual(result.members.map(m=>[m.paidPaise,m.sharePaise,m.netPaise]),[[1000,584,416],[500,583,-83],[0,333,-333]]);
  assert.equal(result.members.reduce((n,m)=>n+m.netPaise,0),0);
});

test('opposite expense obligations are netted into one pairwise debt', async () => {
  const { people:[a,b], path } = await setup();
  await expense(a.token, path, a.id, [a.id,b.id], 1000, 'First bill');
  await expense(b.token, path, b.id, [a.id,b.id], 800, 'Second bill');
  const result = await calculate((await Group.findOne({ name: 'Balance Flat' })).id);
  assert.equal(result.debts.length, 1);
  assert.deepEqual([result.debts[0].from.id, result.debts[0].to.id, result.debts[0].amountPaise], [b.id, a.id, 100]);
});

test('settlement reduces debts and nets; a fully paid direct debt settles', async () => {
  const { people:[a,b], path } = await setup(); await expense(a.token,path,a.id,[a.id,b.id],1000);
  const created = await auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,2)).expect(201);
  assert.equal(created.body.settlement.amountPaise,200);
  let balances = await auth(a.token,'get',`${path}/balances`).expect(200);
  assert.equal(balances.body.debts.length,1);
  assert.equal(balances.body.debts[0].amountPaise,300);
  assert.equal(balances.body.members.find(x=>x.user.id===b.id).netPaise,-300);
  await auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,3)).expect(201);
  balances = await auth(a.token,'get',`${path}/balances`).expect(200);
  assert.equal(balances.body.debts.length,0);
  assert.equal((await auth(a.token,'get',`${path}/settlements`).expect(200)).body.settlements.length,2);
});

test('expenses cannot be edited or deleted after a group has recorded repayments', async () => {
  const { people:[a,b], path } = await setup();
  const savedExpense = await expense(a.token, path, a.id, [a.id,b.id], 1000, 'Settled expense');
  await auth(b.token, 'post', `${path}/settlements`).send(settlementBody(b.id, a.id, 2)).expect(201);
  const update = { title: 'Changed expense', amount: 10, category: 'Food', paidBy: a.id, participants: [a.id,b.id], expenseDate: '2026-11-28T10:00:00.000Z' };
  await auth(a.token, 'patch', `${path}/expenses/${savedExpense.body.expense.id}`).send(update).expect(409);
  await auth(a.token, 'delete', `${path}/expenses/${savedExpense.body.expense.id}`).expect(409);
  assert.equal(await Expense.countDocuments({ group: (await Group.findOne({ name: 'Balance Flat' })).id }), 1);
  assert.equal(await Settlement.countDocuments(), 1);
});

test('Sushant and Ritik repayment updates receivable, payable and refreshed API balances', async () => {
  const { people: [sushant, ritik], path } = await setup();
  await expense(sushant.token, path, sushant.id, [sushant.id, ritik.id], 100000, 'Shared rent');
  const before = await auth(sushant.token, 'get', `${path}/balances`).expect(200);
  assert.equal(before.body.members.find((m) => m.user.id === sushant.id).netPaise, 50000);
  assert.equal(before.body.members.find((m) => m.user.id === ritik.id).netPaise, -50000);
  const key = randomUUID();
  const payment = settlementBody(ritik.id, sushant.id, 200, key);
  const saved = await auth(ritik.token, 'post', `${path}/settlements`).send(payment).expect(201);
  const retry = await auth(ritik.token, 'post', `${path}/settlements`).send(payment).expect(201);
  assert.equal(saved.body.settlement.id, retry.body.settlement.id);
  assert.equal(await Settlement.countDocuments(), 1);
  const after = await auth(sushant.token, 'get', `${path}/balances`).expect(200);
  const sushantBalance = after.body.members.find((m) => m.user.id === sushant.id);
  const ritikBalance = after.body.members.find((m) => m.user.id === ritik.id);
  assert.equal(sushantBalance.netPaise, 30000);
  assert.equal(sushantBalance.amountReceivablePaise, 30000);
  assert.equal(ritikBalance.netPaise, -30000);
  assert.equal(ritikBalance.amountOwedPaise, 30000);
  assert.equal(after.body.debts[0].amountPaise, 30000);
  const refreshed = await auth(sushant.token, 'get', `${path}/balances`).expect(200);
  assert.deepEqual(refreshed.body, after.body);
  const history = await auth(sushant.token, 'get', `${path}/settlements`).expect(200);
  assert.equal(history.body.settlements.length, 1);
  assert.equal(history.body.settlements[0].amountPaise, 20000);
});

test('rejects invalid, self, nonmember and over-debt settlement requests', async () => {
  const { people:[a,b,,outside], path } = await setup(); await expense(a.token,path,a.id,[a.id,b.id],500);
  await auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,b.id,1)).expect(400);
  await auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,0)).expect(400);
  await auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,2.001)).expect(400);
  await auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,3)).expect(409);
  await auth(outside.token,'get',`${path}/balances`).expect(404);
  await auth(outside.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,1)).expect(404);
});

test('idempotency prevents duplicate records and concurrent payments cannot exceed debt', async () => {
  const { people:[a,b], path } = await setup(); await expense(a.token,path,a.id,[a.id,b.id],1000);
  const key=randomUUID(); const body=settlementBody(b.id,a.id,2,key);
  const first=await auth(b.token,'post',`${path}/settlements`).send(body).expect(201);
  const retry=await auth(b.token,'post',`${path}/settlements`).send(body).expect(201);
  assert.equal(first.body.settlement.id,retry.body.settlement.id);
  const keyOne=randomUUID(), keyTwo=randomUUID();
  const results=await Promise.all([
    auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,2,keyOne)),
    auth(b.token,'post',`${path}/settlements`).send(settlementBody(b.id,a.id,2,keyTwo)),
  ]);
  assert.equal(results.filter(r=>r.status===201).length,1);
  assert.equal(results.filter(r=>r.status===409).length,1);
  assert.equal(await Settlement.countDocuments(),2);
});
