
import { z } from 'zod';

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must contain at least 2 characters')
      .max(50, 'Name cannot exceed 50 characters'),

    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email('Enter a valid email address')),

    phone: z
      .string()
      .trim()
      .refine(
        (value) =>
          value === '' || /^[6-9]\d{9}$/.test(value),
        'Enter a valid 10-digit mobile number',
      ),

    password: z
      .string()
      .min(8, 'Password must contain at least 8 characters')
      .refine(
        (value) =>
          new TextEncoder().encode(value).length <= 72,
        'Password cannot exceed 72 bytes',
      )
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[0-9]/, 'Include at least one number')
      .regex(
        /[^A-Za-z0-9]/,
        'Include at least one special character',
      ),

    confirmPassword: z
      .string()
      .min(1, 'Please confirm your password'),
  })
  .refine(
    (data) => data.password === data.confirmPassword,
    {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    },
  );

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address')),

  password: z
    .string()
    .min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;
