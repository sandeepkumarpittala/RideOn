import { z } from 'zod';

export const chatBookingIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid booking ID',
  );

export const sendMessageSchema = z
  .object({
    bookingId: chatBookingIdSchema,

    content: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(1000, 'Message cannot exceed 1000 characters'),
  })
  .strict();

export const joinChatSchema = z
  .object({
    bookingId: chatBookingIdSchema,
  })
  .strict();

export const markMessagesReadSchema = z
  .object({
    bookingId: chatBookingIdSchema,
  })
  .strict();

export const chatHistoryQuerySchema = z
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
        z.number().int().min(1).max(100),
      )
      .optional()
      .default(30),
  })
  .strict();

export type SendMessageInput = z.infer<
  typeof sendMessageSchema
>;

export type ChatHistoryQuery = z.infer<
  typeof chatHistoryQuerySchema
>;
