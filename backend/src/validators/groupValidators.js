import { z } from 'zod';

const name = z.string().trim().min(2, 'Group name must be at least 2 characters.').max(80, 'Group name must be 80 characters or fewer.');
export const createGroupSchema = z.object({ name }).strict();
export const renameGroupSchema = z.object({ name }).strict();
export const addMemberSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254).transform((email) => email.toLowerCase()),
}).strict();
export const transferOwnershipSchema = z.object({
  userId: z.string().regex(/^[a-f\d]{24}$/i, 'Enter a valid member ID.'),
}).strict();

export function isValidObjectId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}
