import { z } from 'zod';

const body = {
  title: z.string().trim().min(2).max(120),
  amount: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER / 100),
  category: z.enum(['Food', 'Groceries', 'Rent', 'Utilities', 'Transport', 'Shopping', 'Entertainment', 'Other']),
  paidBy: z.string().regex(/^[a-f\d]{24}$/i, 'Payer ID is invalid.'),
  participants: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Participant ID is invalid.')).min(1).max(100),
  expenseDate: z.string().datetime({ offset: true }),
};
export const createExpenseSchema = z.object(body).strict();
export const updateExpenseSchema = z.object(body).strict();
export const expenseListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  category: body.category.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).strict().refine((query) => !query.from || !query.to || new Date(query.from) <= new Date(query.to), {
  message: '`from` date must be before or equal to `to` date.', path: ['from'],
});
