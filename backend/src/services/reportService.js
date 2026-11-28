import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';

function httpError(status, message) { const error = new Error(message); error.status = status; return error; }

function dateWindow(query, now = new Date()) {
  if (query.month) {
    const [year, month] = query.month.split('-').map(Number);
    return { from: new Date(Date.UTC(year, month - 1, 1)), to: new Date(Date.UTC(year, month, 1)) };
  }
  if (query.from && query.to) {
    return { from: new Date(`${query.from}T00:00:00.000Z`), to: new Date(new Date(`${query.to}T00:00:00.000Z`).valueOf() + 86_400_000) };
  }
  return { from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), to: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) };
}

async function reportContext(userId, query) {
  const groups = await Group.find({ members: userId, archivedAt: null }).select('_id name').lean();
  if (!query.groupId) return groups;
  if (!mongoose.isValidObjectId(query.groupId)) throw httpError(400, 'Group ID is invalid.');
  const group = groups.find((item) => String(item._id).toLowerCase() === query.groupId.toLowerCase());
  if (!group) throw httpError(404, 'Group was not found.');
  return [group];
}

function baseMatch(groups, window) {
  return { group: { $in: groups.map((group) => group._id) }, expenseDate: { $gte: window.from, $lt: window.to } };
}

function amountPipeline(match, basis, userId) {
  const pipeline = [{ $match: match }];
  if (basis === 'personal') {
    pipeline.push(
      { $unwind: '$splits' },
      { $match: { 'splits.user': new mongoose.Types.ObjectId(userId) } },
      { $project: { group: 1, category: 1, expenseDate: 1, title: 1, paidBy: 1, amountPaise: '$splits.amountPaise' } },
    );
  } else {
    pipeline.push({ $project: { group: 1, category: 1, expenseDate: 1, title: 1, paidBy: 1, amountPaise: 1 } });
  }
  return pipeline;
}

async function totalPaise(match, basis, userId) {
  const result = await Expense.aggregate([...amountPipeline(match, basis, userId), { $group: { _id: null, totalPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } }]);
  return result[0] || { totalPaise: 0, expenseCount: 0 };
}

async function categoriesFor(match, basis, userId) {
  return Expense.aggregate([
    ...amountPipeline(match, basis, userId),
    { $group: { _id: '$category', totalPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
    { $sort: { totalPaise: -1, _id: 1 } },
    { $project: { _id: 0, category: '$_id', totalPaise: 1, expenseCount: 1 } },
  ]);
}

function monthRange(year, monthIndex) {
  return { from: new Date(Date.UTC(year, monthIndex, 1)), to: new Date(Date.UTC(year, monthIndex + 1, 1)) };
}

export async function getReportSummary(userId, query, now = new Date()) {
  const groups = await reportContext(userId, query);
  const period = dateWindow(query, now);
  const selected = await totalPaise(baseMatch(groups, period), query.basis, userId);
  const year = now.getUTCFullYear(); const month = now.getUTCMonth();
  const currentMonth = monthRange(year, month); const previousMonth = monthRange(year, month - 1);
  const previousMonthDays = Math.floor((previousMonth.to - previousMonth.from) / 86_400_000);
  const elapsedDays = Math.min(now.getUTCDate(), previousMonthDays);
  const currentMonthToDate = { from: currentMonth.from, to: new Date(currentMonth.from.valueOf() + elapsedDays * 86_400_000) };
  const previousMonthToDate = { from: previousMonth.from, to: new Date(previousMonth.from.valueOf() + elapsedDays * 86_400_000) };
  const recentMatch = baseMatch(groups, period);
  if (query.basis === 'personal') recentMatch['splits.user'] = new mongoose.Types.ObjectId(userId);
  const [current, previous, currentToDate, previousToDate, categories, recentRows] = await Promise.all([
    totalPaise(baseMatch(groups, currentMonth), query.basis, userId),
    totalPaise(baseMatch(groups, previousMonth), query.basis, userId),
    totalPaise(baseMatch(groups, currentMonthToDate), query.basis, userId),
    totalPaise(baseMatch(groups, previousMonthToDate), query.basis, userId),
    categoriesFor(baseMatch(groups, period), query.basis, userId),
    Expense.find(recentMatch)
      .sort({ expenseDate: -1, _id: -1 }).limit(8)
      .populate('group', 'name').populate('paidBy', 'name')
      .populate('splits.user', 'name').lean(),
  ]);
  const groupNames = new Map(groups.map((group) => [String(group._id), group.name]));
  const recentExpenses = recentRows.map((expense) => {
    const share = expense.splits.find((split) => String(split.user?._id || split.user) === String(userId));
    return {
      id: String(expense._id), group: { id: String(expense.group?._id || expense.group), name: expense.group?.name || groupNames.get(String(expense.group)) || '' },
      title: expense.title, category: expense.category, amountPaise: expense.amountPaise,
      sharePaise: share?.amountPaise ?? null, reportedAmountPaise: query.basis === 'personal' ? (share?.amountPaise ?? 0) : expense.amountPaise,
      paidBy: expense.paidBy?.name || 'Unknown member', expenseDate: expense.expenseDate,
    };
  }).filter((expense) => query.basis !== 'personal' || expense.sharePaise !== null);
  const comparisonAvailable = previousToDate.totalPaise > 0;
  const highest = categories[0] || null;
  return {
    basis: query.basis,
    period: { from: period.from.toISOString(), toExclusive: period.to.toISOString() },
    totalPaise: selected.totalPaise, expenseCount: selected.expenseCount,
    currentMonth: { totalPaise: current.totalPaise, expenseCount: current.expenseCount },
    previousMonth: { totalPaise: previous.totalPaise, expenseCount: previous.expenseCount },
    currentMonthToDate: { totalPaise: currentToDate.totalPaise, elapsedDays },
    previousMonthToDate: { totalPaise: previousToDate.totalPaise, elapsedDays },
    monthChangePercent: comparisonAvailable ? Math.round(((currentToDate.totalPaise - previousToDate.totalPaise) / previousToDate.totalPaise) * 10000) / 100 : null,
    comparisonAvailable, highestCategory: highest ? { category: highest.category, totalPaise: highest.totalPaise } : null,
    recentExpenses,
  };
}

export async function getCategoryReport(userId, query) {
  const groups = await reportContext(userId, query);
  const period = dateWindow(query);
  return { basis: query.basis, period: { from: period.from.toISOString(), toExclusive: period.to.toISOString() }, categories: await categoriesFor(baseMatch(groups, period), query.basis, userId) };
}

export async function getMonthlyReport(userId, query, now = new Date()) {
  const groups = await reportContext(userId, query);
  const period = dateWindow(query, now);
  const pipeline = amountPipeline(baseMatch(groups, period), query.basis, userId);
  const months = await Expense.aggregate([
    ...pipeline,
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$expenseDate', timezone: 'UTC' } }, totalPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, month: '$_id', totalPaise: 1, expenseCount: 1 } },
  ]);
  return { basis: query.basis, months };
}

export async function getGroupReport(userId, query) {
  const groups = await reportContext(userId, query);
  const period = dateWindow(query);
  const totals = await Expense.aggregate([
    ...amountPipeline(baseMatch(groups, period), query.basis, userId),
    { $group: { _id: '$group', totalPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
    { $sort: { totalPaise: -1, _id: 1 } },
  ]);
  const names = new Map(groups.map((group) => [String(group._id), group.name]));
  return { basis: query.basis, groups: totals.map((row) => ({ groupId: String(row._id), name: names.get(String(row._id)) || '', totalPaise: row.totalPaise, expenseCount: row.expenseCount })) };
}

function csvText(value) {
  const text = String(value ?? '');
  return /^[\u0000-\u0020\uFEFF]*[=+@-]/.test(text) ? `'${text}` : text;
}

function csvCell(value, isText = false) {
  const safe = isText ? csvText(value) : String(value ?? '');
  return `"${safe.replaceAll('"', '""')}"`;
}

const formatRupees = (paise) => (paise / 100).toFixed(2);

export function serializeExpenseCsv(rows) {
  const header = ['Date', 'Group', 'Description', 'Category', 'Total expense (INR)', 'Payer', 'Participants and shares'];
  const lines = [header.map((cell) => csvCell(cell)).join(',')];
  for (const expense of rows) {
    const shares = expense.splits.map((split) => `${split.user?.name || 'Unknown member'} (${formatRupees(split.amountPaise)})`).join('; ');
    lines.push([
      csvCell(expense.expenseDate.toISOString().slice(0, 10)),
      csvCell(expense.group?.name || '', true), csvCell(expense.title, true), csvCell(expense.category, true),
      csvCell(formatRupees(expense.amountPaise)), csvCell(expense.paidBy?.name || '', true), csvCell(shares, true),
    ].join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export async function exportExpenseCsv(userId, query) {
  const groups = await reportContext(userId, query);
  const period = dateWindow(query);
  const rows = await Expense.find(baseMatch(groups, period)).sort({ expenseDate: -1, _id: -1 })
    .populate('group', 'name').populate('paidBy', 'name').populate('splits.user', 'name').lean();
  return serializeExpenseCsv(rows);
}
