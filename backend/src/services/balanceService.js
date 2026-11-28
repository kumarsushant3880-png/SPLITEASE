import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import Group from '../models/Group.js';
import mongoose from 'mongoose';

function fail(status, message) { const e = new Error(message); e.status = status; return e; }
export async function authorizedGroup(groupId, actorId) {
  if (!mongoose.isValidObjectId(groupId)) throw fail(400, 'Group ID is invalid.');
  const group = await Group.findOne({ _id: groupId, members: actorId, archivedAt: null }).select('_id members');
  if (!group) throw fail(404, 'Group was not found.'); return group;
}
function pairKey(from, to) { return `${from}:${to}`; }
export async function calculateGroupBalances(groupId, session = null) {
  const group = await Group.findById(groupId).populate('members', 'name email').session(session);
  const expenses = await Expense.find({ group: groupId }).select('amountPaise paidBy splits').session(session);
  const settlements = await Settlement.find({ group: groupId }).select('from to amountPaise').session(session);
  const totals = new Map(group.members.map((m) => [String(m._id), { user: { id: String(m._id), name: m.name, email: m.email }, paidPaise: 0, sharePaise: 0, netPaise: 0 }]));
  const debts = new Map(); let totalExpensePaise = 0;
  for (const expense of expenses) {
    totalExpensePaise += expense.amountPaise;
    const payerId = String(expense.paidBy); const payer = totals.get(payerId); if (payer) payer.paidPaise += expense.amountPaise;
    for (const split of expense.splits) {
      const debtorId = String(split.user); const debtor = totals.get(debtorId); if (debtor) debtor.sharePaise += split.amountPaise;
      if (debtorId !== payerId && totals.has(debtorId) && totals.has(payerId)) debts.set(pairKey(debtorId, payerId), (debts.get(pairKey(debtorId, payerId)) || 0) + split.amountPaise);
    }
  }
  for (const s of settlements) debts.set(pairKey(String(s.from), String(s.to)), (debts.get(pairKey(String(s.from), String(s.to))) || 0) - s.amountPaise);
  for (const row of totals.values()) row.netPaise = row.paidPaise - row.sharePaise;
  for (const s of settlements) { if (totals.has(String(s.from))) totals.get(String(s.from)).netPaise += s.amountPaise; if (totals.has(String(s.to))) totals.get(String(s.to)).netPaise -= s.amountPaise; }
  const members = [...totals.values()];
  for (const member of members) { member.amountOwedPaise = Math.max(0, -member.netPaise); member.amountReceivablePaise = Math.max(0, member.netPaise); }
  // Net opposite obligations for each pair so a pair never appears to owe in both directions.
  const pairBalances = new Map();
  for (const [key, amountPaise] of debts) {
    const [from, to] = key.split(':');
    const first = from < to ? from : to; const second = from < to ? to : from;
    const pair = pairKey(first, second);
    pairBalances.set(pair, (pairBalances.get(pair) || 0) + (from === first ? amountPaise : -amountPaise));
  }
  const outstanding = [...pairBalances].filter(([, amount]) => amount !== 0).map(([key, amountPaise]) => {
    const [first, second] = key.split(':'); const from = amountPaise > 0 ? first : second; const to = amountPaise > 0 ? second : first;
    return { from: totals.get(from).user, to: totals.get(to).user, amountPaise: Math.abs(amountPaise) };
  }).sort((a, b) => a.from.id.localeCompare(b.from.id) || a.to.id.localeCompare(b.to.id));
  return { groupId: String(groupId), totalExpensePaise, members, debts: outstanding };
}
export async function createSettlement(group, actorId, input) {
  if (!mongoose.isValidObjectId(input.from) || !mongoose.isValidObjectId(input.to)) throw fail(400, 'Member ID is invalid.');
  if (input.from === input.to) throw fail(400, 'Payer and receiver must be different members.');
  const memberIds = new Set(group.members.map(String));
  if (!memberIds.has(input.from) || !memberIds.has(input.to)) throw fail(400, 'Both settlement members must belong to this group.');
  const scaled = input.amount * 100; const amountPaise = Math.round(scaled);
  if (!Number.isFinite(scaled) || Math.abs(scaled - amountPaise) > 1e-7 || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw fail(400, 'Amount must be positive rupees with at most two decimal places.');
  if (!/^[a-f\d-]{16,80}$/i.test(input.idempotencyKey || '')) throw fail(400, 'A valid idempotency key is required.');
  let settlement;
  const prior = await Settlement.findOne({ group: group._id, idempotencyKey: input.idempotencyKey });
  if (prior) {
    if (String(prior.from) !== input.from || String(prior.to) !== input.to || prior.amountPaise !== amountPaise) throw fail(409, 'This idempotency key was already used for a different settlement.');
    return prior;
  }
  try {
    await mongoose.connection.transaction(async (session) => {
      await Group.updateOne({ _id: group._id }, { $inc: { ledgerVersion: 1 } }, { session });
      const balances = await calculateGroupBalances(group._id, session);
      const debt = balances.debts.find((d) => d.from.id === input.from && d.to.id === input.to)?.amountPaise || 0;
      if (amountPaise > debt) throw fail(409, 'Settlement exceeds the outstanding pairwise debt.');
      [settlement] = await Settlement.create([{ group: group._id, from: input.from, to: input.to, amountPaise, note: input.note || '', idempotencyKey: input.idempotencyKey, createdBy: actorId }], { session });
    });
  } catch (err) {
    if (err.code === 11000) {
      settlement = await Settlement.findOne({ group: group._id, idempotencyKey: input.idempotencyKey });
      if (settlement && String(settlement.from) === input.from && String(settlement.to) === input.to && settlement.amountPaise === amountPaise) return settlement;
      if (settlement) throw fail(409, 'This idempotency key was already used for a different settlement.');
    }
    if ([20, 251, 303].includes(err.code)) throw fail(503, 'Settlement recording requires MongoDB transaction support.');
    throw err;
  }
  return settlement;
}
export async function listSettlements(groupId) {
  const rows = await Settlement.find({ group: groupId }).sort({ paidAt: -1, _id: -1 })
    .populate('from', 'name email').populate('to', 'name email').populate('createdBy', 'name email');
  return rows.map((s) => ({ id: String(s.id), amountPaise: s.amountPaise, amountRupees: s.amountPaise / 100, paidAt: s.paidAt,
    from: { id: String(s.from.id), name: s.from.name, email: s.from.email }, to: { id: String(s.to.id), name: s.to.name, email: s.to.email },
    createdBy: { id: String(s.createdBy.id), name: s.createdBy.name, email: s.createdBy.email }, note: s.note }));
}
