
import { z } from 'zod';

export function getLocalDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export const rideSearchSchema = z
  .object({
    pickup: z
      .string()
      .trim()
      .min(2, 'Enter a valid pickup location')
      .max(100, 'Pickup location is too long'),

    destination: z
      .string()
      .trim()
      .min(2, 'Enter a valid destination')
      .max(100, 'Destination is too long'),

    date: z
      .iso.date()
      .refine(
        (date) => date >= getLocalDate(),
        'Travel date cannot be in the past',
      ),
  })
  .refine(
    (data) =>
      data.pickup.toLowerCase() !==
      data.destination.toLowerCase(),
    {
      message: 'Pickup and destination must be different',
      path: ['destination'],
    },
  );

export type RideSearchInput = z.infer<
  typeof rideSearchSchema
>;
