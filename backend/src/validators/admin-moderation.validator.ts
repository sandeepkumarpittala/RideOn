import { z } from 'zod';

import {
  ADMIN_ACTIONS,
} from '../models/admin-audit.model.js';

const reasonSchema = z
  .string()
  .trim()
  .min(3, 'A reason is required')
  .max(1000);

export const adminUserStatusSchema = z
  .object({
    isActive: z.boolean(),

    reason: reasonSchema,
  })
  .strict();

export const adminReportStatusSchema = z
  .object({
    status: z.enum([
      'under_review',
      'resolved',
      'dismissed',
    ]),

    reason: reasonSchema,
  })
  .strict();

export const adminReviewVisibilitySchema = z
  .object({
    isHidden: z.boolean(),

    reason: reasonSchema,
  })
  .strict();

export const adminAuditQuerySchema = z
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
      .default(20),

    action: z
      .enum(ADMIN_ACTIONS)
      .optional(),
  })
  .strict();

export type AdminUserStatusInput = z.infer<
  typeof adminUserStatusSchema
>;

export type AdminReportStatusInput = z.infer<
  typeof adminReportStatusSchema
>;

export type AdminReviewVisibilityInput = z.infer<
  typeof adminReviewVisibilitySchema
>;

export type AdminAuditQuery = z.infer<
  typeof adminAuditQuerySchema
>;
