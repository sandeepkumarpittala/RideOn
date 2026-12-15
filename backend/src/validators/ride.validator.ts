
import { z } from 'zod';

// ========================================
// MongoDB ObjectId validation
// ========================================

export const rideIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid ride ID',
  );

const vehicleIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    'Invalid vehicle ID',
  );

// ========================================
// Location validation
// ========================================

export const rideLocationSchema = z
  .strictObject({
    address: z
      .string()
      .trim()
      .min(2, 'Enter a valid location')
      .max(200, 'Location is too long'),

    latitude: z
      .number()
      .min(-90, 'Invalid latitude')
      .max(90, 'Invalid latitude')
      .optional(),

    longitude: z
      .number()
      .min(-180, 'Invalid longitude')
      .max(180, 'Invalid longitude')
      .optional(),
  })
  .refine(
    (data) =>
      (data.latitude === undefined) ===
      (data.longitude === undefined),
    {
      message:
        'Latitude and longitude must be provided together',
      path: ['latitude'],
    },
  );

// ========================================
// Reusable validation helpers
// ========================================

function normalizeLocation(value: string) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const departureTimeSchema = z
  .iso.datetime({ offset: true })
  .refine(
    (value) => new Date(value).getTime() > Date.now(),
    'Departure time must be in the future',
  )
  .transform((value) => new Date(value));

// ========================================
// Common ride fields
// ========================================

const rideFields = {
  vehicle: vehicleIdSchema,

  origin: rideLocationSchema,

  destination: rideLocationSchema,

  departureTime: departureTimeSchema,

  price: z
    .number()
    .int('Price must be a whole rupee amount')
    .min(0, 'Price cannot be negative')
    .max(1000, 'Price cannot exceed INR 1000'),

  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional(),
};

// ========================================
// Create ride validation
// ========================================

export const createRideSchema = z
  .strictObject(rideFields)
  .refine(
    (data) =>
      normalizeLocation(data.origin.address) !==
      normalizeLocation(data.destination.address),
    {
      message:
        'Pickup and destination must be different',
      path: ['destination', 'address'],
    },
  );

// ========================================
// Update ride validation
// ========================================

export const updateRideSchema = z
  .strictObject(rideFields)
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: 'Provide at least one field to update',
    },
  )
  .refine(
    (data) => {
      if (!data.origin || !data.destination) {
        return true;
      }

      return (
        normalizeLocation(data.origin.address) !==
        normalizeLocation(data.destination.address)
      );
    },
    {
      message:
        'Pickup and destination must be different',
      path: ['destination', 'address'],
    },
  );

// ========================================
// Ride search validation
// ========================================

export const rideSearchSchema = z
  .strictObject({
    pickup: z
      .string()
      .trim()
      .min(2, 'Enter a valid pickup location')
      .max(100, 'Pickup location is too long')
      .optional(),

    destination: z
      .string()
      .trim()
      .min(2, 'Enter a valid destination')
      .max(100, 'Destination is too long')
      .optional(),

    date: z
      .iso.date()
      .optional(),

    page: z
      .string()
      .regex(/^[1-9]\d*$/, 'Invalid page number')
      .transform(Number)
      .pipe(z.number().int().min(1).max(10000))
      .default(1),

    limit: z
      .string()
      .regex(/^[1-9]\d*$/, 'Invalid page limit')
      .transform(Number)
      .pipe(z.number().int().min(1).max(50))
      .default(10),

    sortBy: z
      .enum([
        'departureTime',
        'price',
      ])
      .default('departureTime'),

    sortOrder: z
      .enum([
        'asc',
        'desc',
      ])
      .default('asc'),
  })
  .refine(
    (data) => {
      if (!data.pickup || !data.destination) {
        return true;
      }

      return (
        normalizeLocation(data.pickup) !==
        normalizeLocation(data.destination)
      );
    },
    {
      message:
        'Pickup and destination must be different',
      path: ['destination'],
    },
  );

// ========================================
// Cancel ride validation
// ========================================

export const cancelRideSchema = z.strictObject({
  reason: z
    .string()
    .trim()
    .min(3, 'Cancellation reason is too short')
    .max(300, 'Cancellation reason is too long')
    .optional(),
});

// ========================================
// TypeScript types
// ========================================

export type CreateRideInput = z.infer<
  typeof createRideSchema
>;

export type UpdateRideInput = z.infer<
  typeof updateRideSchema
>;

export type RideSearchInput = z.infer<
  typeof rideSearchSchema
>;

export type CancelRideInput = z.infer<
  typeof cancelRideSchema
>;
