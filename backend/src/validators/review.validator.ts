import { z } from 'zod';

export const reviewObjectIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid ID',
  );

export const createReviewSchema = z
  .object({
    bookingId: reviewObjectIdSchema,

    rating: z
      .number()
      .int('Rating must be an integer')
      .min(1, 'Minimum rating is 1')
      .max(5, 'Maximum rating is 5'),

    comment: z
      .string()
      .trim()
      .max(
        500,
        'Review cannot exceed 500 characters',
      )
      .optional()
      .default(''),
  })
  .strict();

export const reviewHistoryQuerySchema = z
  .object({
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
      .default(10),

    role: z
      .enum(['driver', 'passenger'])
      .optional(),
  })
  .strict();

export type CreateReviewInput = z.infer<
  typeof createReviewSchema
>;

export type ReviewHistoryQuery = z.infer<
  typeof reviewHistoryQuerySchema
>;
