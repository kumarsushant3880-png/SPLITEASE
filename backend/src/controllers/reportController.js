import { exportExpenseCsv, getCategoryReport, getGroupReport, getMonthlyReport, getReportSummary } from '../services/reportService.js';

export async function summary(request, response, next) {
  try { return response.json(await getReportSummary(request.user.id, request.validatedQuery)); }
  catch (error) { return next(error); }
}

export async function categories(request, response, next) {
  try { return response.json(await getCategoryReport(request.user.id, request.validatedQuery)); }
  catch (error) { return next(error); }
}

export async function monthly(request, response, next) {
  try { return response.json(await getMonthlyReport(request.user.id, request.validatedQuery)); }
  catch (error) { return next(error); }
}

export async function groups(request, response, next) {
  try { return response.json(await getGroupReport(request.user.id, request.validatedQuery)); }
  catch (error) { return next(error); }
}

export async function exportCsv(request, response, next) {
  try {
    const csv = await exportExpenseCsv(request.user.id, request.validatedQuery);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="splitease-expenses.csv"');
    response.setHeader('Cache-Control', 'no-store');
    return response.send(csv);
  } catch (error) { return next(error); }
}
