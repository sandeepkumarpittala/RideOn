import { z } from 'zod';

export const adminObjectIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid resource ID',
  );

const paginationFields = {
  page: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(
      z.number().int().min(1).max(1000),
    )
    .optional()
    .default(1),

  limit: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(
      z.number().int().min(1).max(50),
    )
    .optional()
    .default(20),
};

export const adminUserQuerySchema = z
  .object({
    ...paginationFields,

    search: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional(),

    role: z
      .enum(['user', 'admin'])
      .optional(),

    status: z
      .enum(['active', 'inactive'])
      .optional(),
  })
  .strict();

export const adminRideQuerySchema = z
  .object({
    ...paginationFields,

    status: z
      .enum([
        'published',
        'booked',
        'in_progress',
        'completed',
        'cancelled',
        'expired',
      ])
      .optional(),
  })
  .strict();

export const adminBookingQuerySchema = z
  .object({
    ...paginationFields,

    status: z
      .enum([
        'confirmed',
        'in_progress',
        'completed',
        'cancelled',
      ])
      .optional(),
  })
  .strict();

export const adminReportQuerySchema = z
  .object({
    ...paginationFields,

    status: z
      .enum([
        'pending',
        'under_review',
        'resolved',
        'dismissed',
      ])
      .optional(),

    category: z
      .enum([
        'unsafe_driving',
        'harassment',
        'inappropriate_behavior',
        'fraud',
        'no_show',
        'other',
      ])
      .optional(),
  })
  .strict();

export const adminReviewQuerySchema = z
  .object({
    ...paginationFields,

    rating: z
      .string()
      .regex(/^[1-5]$/)
      .transform(Number)
      .optional(),
  })
  .strict();

export type AdminUserQuery = z.infer<
  typeof adminUserQuerySchema
>;

export type AdminRideQuery = z.infer<
  typeof adminRideQuerySchema
>;

export type AdminBookingQuery = z.infer<
  typeof adminBookingQuerySchema
>;

export type AdminReportQuery = z.infer<
  typeof adminReportQuerySchema
>;

export type AdminReviewQuery = z.infer<
  typeof adminReviewQuerySchema
>;
