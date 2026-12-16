
import { z } from 'zod';

// MongoDB ObjectId format
const objectIdPattern = /^[a-fA-F0-9]{24}$/;

// Validate ride ID
export const rideBookingIdSchema = z
  .string()
  .regex(
    objectIdPattern,
    'Invalid ride ID',
  );

// Validate booking ID
export const bookingIdSchema = z
  .string()
  .regex(
    objectIdPattern,
    'Invalid booking ID',
  );

// Create booking request
export const createBookingSchema = z.strictObject({
  ride: rideBookingIdSchema,
});

// Cancel booking request
export const cancelBookingSchema = z.strictObject({
  reason: z
    .string()
    .trim()
    .min(
      3,
      'Cancellation reason must contain at least 3 characters',
    )
    .max(
      300,
      'Cancellation reason cannot exceed 300 characters',
    )
    .optional(),
});

// Start or complete journey request
// No client-controlled fields are required
export const bookingActionSchema = z.strictObject({});

// TypeScript request types
export type CreateBookingInput = z.infer<
  typeof createBookingSchema
>;

export type CancelBookingInput = z.infer<
  typeof cancelBookingSchema
>;
