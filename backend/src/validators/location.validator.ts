import { z } from 'zod';

// ========================================
// Forward geocoding validation
// ========================================

export const locationSearchSchema = z.strictObject({
  q: z
    .string()
    .trim()
    .transform((value) =>
      value.replace(/\s+/g, ' '),
    )
    .pipe(
      z
        .string()
        .min(
          3,
          'Search address must contain at least 3 characters',
        )
        .max(
          200,
          'Search address cannot exceed 200 characters',
        ),
    ),
});

// ========================================
// Coordinate validation helper
// ========================================

const coordinateSchema = (
  minimum: number,
  maximum: number,
  field: string,
) =>
  z
    .string()
    .trim()
    .min(1, `${field} is required`)
    .regex(
      /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/,
      `${field} must be a valid number`,
    )
    .transform(Number)
    .pipe(
      z
        .number()
        .min(
          minimum,
          `${field} must be at least ${minimum}`,
        )
        .max(
          maximum,
          `${field} cannot exceed ${maximum}`,
        ),
    );

// ========================================
// Reverse geocoding validation
// ========================================

export const reverseGeocodingSchema = z.strictObject({
  latitude: coordinateSchema(
    -90,
    90,
    'Latitude',
  ),

  longitude: coordinateSchema(
    -180,
    180,
    'Longitude',
  ),
});

// ========================================
// TypeScript input types
// ========================================

export type LocationSearchInput = z.infer<
  typeof locationSearchSchema
>;

export type ReverseGeocodingInput = z.infer<
  typeof reverseGeocodingSchema
>;