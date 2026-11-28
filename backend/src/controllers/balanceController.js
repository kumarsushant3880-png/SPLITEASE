import { authorizedGroup, calculateGroupBalances, createSettlement, listSettlements } from '../services/balanceService.js';

export async function balances(request, response, next) {
  try {
    await authorizedGroup(request.params.groupId, request.user.id);
    const result = await calculateGroupBalances(request.params.groupId);
    const group = result.members;
    return response.json({ ...result, members: group, totalExpenseRupees: result.totalExpensePaise / 100 });
  } catch (error) { return next(error); }
}
export async function history(request, response, next) {
  try {
    await authorizedGroup(request.params.groupId, request.user.id);
    return response.json({ settlements: await listSettlements(request.params.groupId) });
  } catch (error) { return next(error); }
}
export async function record(request, response, next) {
  try {
    const group = await authorizedGroup(request.params.groupId, request.user.id);
    const settlement = await createSettlement(group, request.user.id, request.validatedBody);
    return response.status(201).json({ settlement: {
      id: String(settlement.id), amountPaise: settlement.amountPaise, amountRupees: settlement.amountPaise / 100,
      from: String(settlement.from), to: String(settlement.to), paidAt: settlement.paidAt, note: settlement.note,
    } });
  } catch (error) { return next(error); }
}
