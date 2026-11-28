import { z } from 'zod';
export const settlementSchema = z.object({
  from: z.string().regex(/^[a-f\d]{24}$/i),
  to: z.string().regex(/^[a-f\d]{24}$/i),
  amount: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER / 100),
  note: z.string().trim().max(240).optional().default(''),
  idempotencyKey: z.string().min(16).max(80),
}).strict();
