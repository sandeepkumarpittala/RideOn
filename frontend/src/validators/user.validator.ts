import { z } from 'zod';

// Profile form validation
export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must contain at least 2 characters')
    .max(50, 'Name cannot exceed 50 characters'),

  phone: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === '' || /^[6-9]\d{9}$/.test(value),
      'Invalid Indian mobile number',
    ),
});

// Change password form validation
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Current password is required')
      .refine(
        (value) =>
          new TextEncoder().encode(value).length <= 72,
        'Password cannot exceed 72 bytes',
      ),

    newPassword: z
      .string()
      .min(8, 'Password must contain at least 8 characters')
      .refine(
        (value) =>
          new TextEncoder().encode(value).length <= 72,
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

    confirmPassword: z
      .string()
      .min(1, 'Please confirm your new password'),
  })
  .refine(
    (data) => data.currentPassword !== data.newPassword,
    {
      message:
        'New password must be different from current password',
      path: ['newPassword'],
    },
  )
  .refine(
    (data) => data.newPassword === data.confirmPassword,
    {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    },
  );

export type UpdateProfileFormData = z.infer<
  typeof updateProfileSchema
>;

export type ChangePasswordFormData = z.infer<
  typeof changePasswordSchema
>;