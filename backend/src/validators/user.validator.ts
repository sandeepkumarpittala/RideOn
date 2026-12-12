import { z } from 'zod';

// Profile update validation
export const updateProfileSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(2, 'Name must contain at least 2 characters')
      .max(50, 'Name cannot exceed 50 characters')
      .optional(),

    phone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number')
      .optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined,
    {
      message: 'Provide at least one field to update',
    }
  );

// Change password validation
export const changePasswordSchema = z
  .strictObject({
    currentPassword: z
      .string()
      .min(1, 'Current password is required')
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        'Password cannot exceed 72 bytes'
      ),

    newPassword: z
      .string()
      .min(8, 'Password must contain at least 8 characters')
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        'Password cannot exceed 72 bytes'
      )
      .regex(
        /[A-Z]/,
        'Password must contain an uppercase letter'
      )
      .regex(
        /[a-z]/,
        'Password must contain a lowercase letter'
      )
      .regex(
        /[0-9]/,
        'Password must contain a number'
      )
      .regex(
        /[^A-Za-z0-9]/,
        'Password must contain a special character'
      ),
  })
  .refine(
    (data) => data.currentPassword !== data.newPassword,
    {
      message: 'New password must be different from current password',
      path: ['newPassword'],
    }
  );

export type UpdateProfileInput = z.infer<
  typeof updateProfileSchema
>;

export type ChangePasswordInput = z.infer<
  typeof changePasswordSchema
>;