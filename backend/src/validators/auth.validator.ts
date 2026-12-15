
import { z } from 'zod';

// bcrypt supports a maximum of 72 password bytes.
const MAX_PASSWORD_BYTES = 72;

// Registration validation
export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must contain at least 2 characters')
    .max(50, 'Name cannot exceed 50 characters'),

  email: z
    .email('Invalid email address')
    .trim()
    .toLowerCase(),

  password: z
    .string()
    .min(8, 'Password must contain at least 8 characters')
    .refine(
      (value) =>
        Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES,
      'Password cannot exceed 72 bytes',
    )
    .regex(
      /[A-Z]/,
      'Password must contain an uppercase letter',
    )
    .regex(
      /[a-z]/,
      'Password must contain a lowercase letter',
    )
    .regex(
      /[0-9]/,
      'Password must contain a number',
    )
    .regex(
      /[^A-Za-z0-9]/,
      'Password must contain a special character',
    ),

  phone: z
    .string()
    .trim()
    .regex(
      /^[6-9]\d{9}$/,
      'Invalid Indian mobile number',
    )
    .optional(),
});

// Login validation
export const loginSchema = z.object({
  email: z
    .email('Invalid email address')
    .trim()
    .toLowerCase(),

  password: z
    .string()
    .min(1, 'Password is required')
    .refine(
      (value) =>
        Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES,
      'Password cannot exceed 72 bytes',
    ),
});

// TypeScript types
export type RegisterInput = z.infer<
  typeof registerSchema
>;

export type LoginInput = z.infer<
  typeof loginSchema
>;
