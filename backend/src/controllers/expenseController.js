import { createExpense, deleteExpense, getExpense, listExpenses, requireExpenseGroup, updateExpense } from '../services/expenseService.js';

export async function create(request, response, next) {
  try { const group = await requireExpenseGroup(request.params.groupId, request.user.id); const expense = await createExpense(group, request.user.id, request.validatedBody); return response.status(201).json({ expense }); }
  catch (error) { return next(error); }
}
export async function list(request, response, next) {
  try { await requireExpenseGroup(request.params.groupId, request.user.id); const result = await listExpenses(request.params.groupId, request.validatedQuery); return response.json(result); }
  catch (error) { return next(error); }
}
export async function details(request, response, next) {
  try { await requireExpenseGroup(request.params.groupId, request.user.id); return response.json({ expense: await getExpense(request.params.groupId, request.params.expenseId) }); }
  catch (error) { return next(error); }
}
export async function update(request, response, next) {
  try { const group = await requireExpenseGroup(request.params.groupId, request.user.id); const expense = await updateExpense(group, request.params.expenseId, request.user.id, request.validatedBody); return response.json({ expense }); }
  catch (error) { return next(error); }
}
export async function remove(request, response, next) {
  try { const group = await requireExpenseGroup(request.params.groupId, request.user.id); await deleteExpense(group, request.params.expenseId, request.user.id); return response.status(204).end(); }
  catch (error) { return next(error); }
}
