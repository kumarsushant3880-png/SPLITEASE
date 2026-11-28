import { z } from 'zod';

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.').refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, 'Date is not a valid calendar day.');

export const reportQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must use YYYY-MM format.').optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  groupId: z.string().regex(/^[a-f\d]{24}$/i, 'Group ID is invalid.').optional(),
  basis: z.enum(['group', 'personal']).default('group'),
}).strict().superRefine((query, context) => {
  if (query.month && (query.from || query.to)) context.addIssue({ code: 'custom', path: ['month'], message: 'Choose either a month or a date range.' });
  if (Boolean(query.from) !== Boolean(query.to)) context.addIssue({ code: 'custom', path: ['from'], message: 'Provide both from and to dates.' });
  if (query.from && query.to && query.from > query.to) context.addIssue({ code: 'custom', path: ['from'], message: 'From date must not be after to date.' });
  if (query.from && query.to && new Date(`${query.to}T00:00:00.000Z`) - new Date(`${query.from}T00:00:00.000Z`) > 366 * 5 * 86_400_000) {
    context.addIssue({ code: 'custom', path: ['to'], message: 'Report date ranges cannot exceed five years.' });
  }
});
