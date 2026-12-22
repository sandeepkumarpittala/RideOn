import { z } from 'zod';

import {
  REPORT_CATEGORIES,
} from '../models/report.model.js';

export const reportObjectIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid ID',
  );

export const createReportSchema = z
  .object({
    bookingId: reportObjectIdSchema,

    category: z.enum(
      REPORT_CATEGORIES,
    ),

    description: z
      .string()
      .trim()
      .min(
        10,
        'Description must contain at least 10 characters',
      )
      .max(
        1000,
        'Description cannot exceed 1000 characters',
      ),
  })
  .strict();

export const reportHistoryQuerySchema = z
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
  })
  .strict();

export type CreateReportInput = z.infer<
  typeof createReportSchema
>;

export type ReportHistoryQuery = z.infer<
  typeof reportHistoryQuerySchema
>;
