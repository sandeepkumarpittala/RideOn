
import { z } from 'zod';

export function getLocalDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

// Existing ride search validation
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

// Normalize addresses for comparison
function normalizeAddress(address: string) {
  return address
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// Convert local date and time into an ISO timestamp
export function toDepartureISOString(
  date: string,
  time: string,
): string {
  return new Date(`${date}T${time}:00`).toISOString();
}

// Offer Ride form validation
export const offerRideSchema = z
  .object({
    vehicle: z
      .string()
      .regex(
        /^[a-fA-F0-9]{24}$/,
        'Select a valid registered vehicle',
      ),

    pickup: z
      .string()
      .trim()
      .min(2, 'Enter a valid pickup location')
      .max(200, 'Pickup cannot exceed 200 characters'),

    destination: z
      .string()
      .trim()
      .min(2, 'Enter a valid destination')
      .max(200, 'Destination cannot exceed 200 characters'),

    departureDate: z
      .iso.date()
      .refine(
        (date) => date >= getLocalDate(),
        'Departure date cannot be in the past',
      ),

    departureTime: z
      .string()
      .regex(
        /^([01]\d|2[0-3]):[0-5]\d$/,
        'Select a valid departure time',
      ),

    price: z
      .number({
        error: 'Enter a valid ride price',
      })
      .int('Price must be a whole number')
      .min(0, 'Price cannot be negative')
      .max(1000, 'Price cannot exceed Rs. 1000'),

    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters'),
  })
  .superRefine((data, ctx) => {
    if (
      normalizeAddress(data.pickup) ===
      normalizeAddress(data.destination)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Pickup and destination must be different',
        path: ['destination'],
      });
    }

    const departure = new Date(
      `${data.departureDate}T${data.departureTime}:00`,
    );

    if (
      !Number.isFinite(departure.getTime()) ||
      departure.getTime() <= Date.now()
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Departure time must be in the future',
        path: ['departureTime'],
      });
    }
  });

export type OfferRideFormData = z.infer<
  typeof offerRideSchema
>;
