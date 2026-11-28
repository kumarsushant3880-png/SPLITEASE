import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import Settlement from '../models/Settlement.js';

const CATEGORIES = ['Food', 'Groceries', 'Rent', 'Utilities', 'Transport', 'Shopping', 'Entertainment', 'Other'];
function error(status, message) { const result = new Error(message); result.status = status; return result; }

export function validateObjectId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw error(400, `${label} ID is invalid.`);
}

export function toAmountPaise(rupees) {
  if (typeof rupees !== 'number' || !Number.isFinite(rupees) || rupees <= 0) throw error(400, 'Amount must be a positive rupee value.');
  const scaled = rupees * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-7 || !Number.isSafeInteger(rounded) || rounded <= 0) {
    throw error(400, 'Amount must be a positive value with no more than two decimal places and within the safe integer range.');
  }
  return rounded;
}

export function calculateSplits(amountPaise, participants) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw error(400, 'Amount must be a positive safe integer in paise.');
  if (!Array.isArray(participants) || participants.length === 0) throw error(400, 'Select at least one participant.');
  if (new Set(participants).size !== participants.length) throw error(400, 'Participants must not contain duplicates.');
  const sorted = [...participants].sort((a, b) => a.localeCompare(b));
  const each = Math.floor(amountPaise / sorted.length);
  const remainder = amountPaise % sorted.length;
  return sorted.map((user, index) => ({ user, amountPaise: each + (index < remainder ? 1 : 0) }));
}

export async function requireExpenseGroup(groupId, userId) {
  validateObjectId(groupId, 'Group');
  const group = await Group.findOne({ _id: groupId, members: userId, archivedAt: null }).select('_id owner members');
  if (!group) throw error(404, 'Group was not found.');
  return group;
}

function serialize(expense) {
  const userBrief = (user) => ({ id: String(user._id || user), name: user.name || '', email: user.email || '' });
  return {
    id: String(expense._id), group: String(expense.group), title: expense.title,
    amountPaise: expense.amountPaise, amountRupees: expense.amountPaise / 100,
    category: expense.category, paidBy: userBrief(expense.paidBy),
    participants: expense.participants.map(userBrief),
    splits: expense.splits.map((split) => ({ user: userBrief(split.user), amountPaise: split.amountPaise, amountRupees: split.amountPaise / 100 })),
    expenseDate: expense.expenseDate, createdBy: userBrief(expense.createdBy),
    createdAt: expense.createdAt, updatedAt: expense.updatedAt,
  };
}

const population = [
  { path: 'paidBy', select: 'name email' }, { path: 'participants', select: 'name email' },
  { path: 'splits.user', select: 'name email' }, { path: 'createdBy', select: 'name email' },
];
async function findExpense(groupId, expenseId) {
  validateObjectId(expenseId, 'Expense');
  const expense = await Expense.findOne({ _id: expenseId, group: groupId }).populate(population);
  if (!expense) throw error(404, 'Expense was not found in this group.');
  return expense;
}

async function requireUnsettledLedger(groupId) {
  if (await Settlement.exists({ group: groupId })) {
    throw error(409, 'Expenses in a group with recorded repayments cannot be edited or deleted because that could rewrite settled history.');
  }
}

async function validateMembers(group, paidBy, participants) {
  const ids = [paidBy, ...participants];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) throw error(400, 'Payer or participant ID is invalid.');
  if (!participants.includes(paidBy)) throw error(400, 'The payer must also be included in the participants.');
  if (new Set(participants).size !== participants.length) throw error(400, 'Participants must not contain duplicates.');
  const members = new Set(group.members.map(String));
  if (!members.has(paidBy) || participants.some((id) => !members.has(id))) throw error(400, 'Payer and participants must be current members of this group.');
}

export async function createExpense(group, actorId, input) {
  await validateMembers(group, input.paidBy, input.participants);
  const amountPaise = toAmountPaise(input.amount);
  const expense = await Expense.create({
    group: group._id, title: input.title, amountPaise, category: input.category,
    paidBy: input.paidBy, participants: input.participants,
    splits: calculateSplits(amountPaise, input.participants), expenseDate: new Date(input.expenseDate), createdBy: actorId,
  });
  return serialize(await Expense.findById(expense._id).populate(population));
}

export async function listExpenses(groupId, query) {
  const filter = { group: groupId };
  if (query.category) filter.category = query.category;
  if (query.from || query.to) filter.expenseDate = {};
  if (query.from) filter.expenseDate.$gte = new Date(query.from);
  if (query.to) filter.expenseDate.$lte = new Date(query.to);
  const [items, total] = await Promise.all([
    Expense.find(filter).sort({ expenseDate: -1, _id: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).populate(population),
    Expense.countDocuments(filter),
  ]);
  return { expenses: items.map(serialize), pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } };
}

export async function getExpense(groupId, expenseId) { return serialize(await findExpense(groupId, expenseId)); }

export async function updateExpense(group, expenseId, actorId, input) {
  const expense = await findExpense(group._id, expenseId);
  if (String(expense.createdBy._id) !== String(actorId) && String(group.owner) !== String(actorId)) throw error(403, 'Only the expense creator or group owner can edit this expense.');
  await requireUnsettledLedger(group._id);
  await validateMembers(group, input.paidBy, input.participants);
  expense.title = input.title; expense.amountPaise = toAmountPaise(input.amount);
  expense.category = input.category; expense.paidBy = input.paidBy;
  expense.participants = input.participants;
  expense.splits = calculateSplits(expense.amountPaise, input.participants);
  expense.expenseDate = new Date(input.expenseDate);
  await expense.save();
  return serialize(await Expense.findById(expense._id).populate(population));
}

export async function deleteExpense(group, expenseId, actorId) {
  const expense = await findExpense(group._id, expenseId);
  if (String(expense.createdBy._id) !== String(actorId) && String(group.owner) !== String(actorId)) throw error(403, 'Only the expense creator or group owner can delete this expense.');
  await requireUnsettledLedger(group._id);
  await Expense.deleteOne({ _id: expense._id, group: group._id });
}

export const expenseCategories = CATEGORIES;
