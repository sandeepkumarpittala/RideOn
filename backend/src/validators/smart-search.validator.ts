import { z } from 'zod';

import {
  haversineDistance,
} from '../utils/distance.utils.js';

import {
  DEFAULT_MATCH_RADIUS_METERS,
} from '../utils/route-direction.utils.js';

import {
  DEFAULT_MATCH_LIMIT,
  MAX_MATCH_LIMIT,
  MAX_MATCH_RADIUS_METERS,
} from '../services/route-matching.service.js';

// ========================================
// Geographic coordinate validation
// ========================================

const coordinatesSchema = z.strictObject({
  latitude: z
    .number()
    .min(-90, 'Latitude must be at least -90')
    .max(90, 'Latitude cannot exceed 90'),

  longitude: z
    .number()
    .min(-180, 'Longitude must be at least -180')
    .max(180, 'Longitude cannot exceed 180'),
});

// ========================================
// Indian calendar date
// ========================================

function getISTToday(): string {
  return new Date(
    Date.now() + 330 * 60 * 1000,
  )
    .toISOString()
    .slice(0, 10);
}

// ========================================
// Smart ride search validation
// ========================================

export const smartSearchSchema = z
  .strictObject({
    pickup: coordinatesSchema,

    destination: coordinatesSchema,

    date: z
      .iso.date()
      .refine(
        (value) => value >= getISTToday(),
        'Travel date cannot be in the past',
      ),

    maxDistanceMeters: z
      .number()
      .int('Matching radius must be a whole number')
      .min(100, 'Matching radius must be at least 100 meters')
      .max(
        MAX_MATCH_RADIUS_METERS,
        'Matching radius cannot exceed 5000 meters',
      )
      .default(DEFAULT_MATCH_RADIUS_METERS),

    limit: z
      .number()
      .int('Result limit must be a whole number')
      .min(1, 'Result limit must be at least 1')
      .max(
        MAX_MATCH_LIMIT,
        'Result limit cannot exceed 50',
      )
      .default(DEFAULT_MATCH_LIMIT),
  })
  .superRefine((data, context) => {
    // Avoid geographic calculations on invalid coordinates.
    if (
      !coordinatesSchema.safeParse(data.pickup).success ||
      !coordinatesSchema.safeParse(data.destination).success
    ) {
      return;
    }

    const distance = haversineDistance(
      data.pickup,
      data.destination,
    );

    if (distance < 0.01) {
      context.addIssue({
        code: 'custom',
        path: ['destination'],
        message:
          'Pickup and destination must be different',
      });
    }
  });

// ========================================
// TypeScript request type
// ========================================

export type SmartSearchInput = z.infer<
  typeof smartSearchSchema
>;
