import { z } from 'zod';

const emailField = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const passwordField = z.string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be no more than 72 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long for secure bcrypt hashing.');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: emailField,
  password: passwordField,
}).strict();

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1).max(72),
}).strict();
