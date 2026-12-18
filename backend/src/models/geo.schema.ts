import { Schema } from 'mongoose';

// GeoJSON always uses longitude first,
// followed by latitude.
export type GeoCoordinates = [
  number,
  number,
];

// Geographic point
export interface IGeoPoint {
  type: 'Point';

  coordinates: GeoCoordinates;
}

// Geographic route
export interface IGeoLineString {
  type: 'LineString';

  coordinates: GeoCoordinates[];
}

// Validate a longitude-latitude pair
export function isValidGeoCoordinates(
  coordinates: unknown,
): coordinates is GeoCoordinates {
  if (
    !Array.isArray(coordinates) ||
    coordinates.length !== 2
  ) {
    return false;
  }

  const [longitude, latitude] = coordinates;

  return (
    typeof longitude === 'number' &&
    typeof latitude === 'number' &&
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

// ========================================
// GeoJSON Point schema
// ========================================

export const geoPointSchema =
  new Schema<IGeoPoint>(
    {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
      },

      coordinates: {
        type: [Number],

        required: true,

        default: undefined,

        validate: {
          validator: isValidGeoCoordinates,

          message:
            'Invalid geographic point coordinates',
        },
      },
    },
    {
      _id: false,
    },
  );

// ========================================
// GeoJSON LineString schema
// ========================================

export const geoLineStringSchema =
  new Schema<IGeoLineString>(
    {
      type: {
        type: String,
        enum: ['LineString'],
        required: true,
      },

      coordinates: {
        type: [[Number]],

        required: true,

        default: undefined,

        validate: {
          validator: (
            coordinates: unknown,
          ): boolean => {
            return (
              Array.isArray(coordinates) &&
              coordinates.length >= 2 &&
              coordinates.length <= 10000 &&
              coordinates.every(
                isValidGeoCoordinates,
              ) &&
              coordinates.some(
                (point, index) =>
                  index > 0 &&
                  (
                    point[0] !== coordinates[0][0] ||
                    point[1] !== coordinates[0][1]
                  ),
              )
            );
          },

          message:
            'Invalid geographic route coordinates',
        },
      },
    },
    {
      _id: false,
    },
  );

// ========================================
// Convert latitude and longitude to Point
// ========================================

export function createGeoPoint(
  latitude: number,
  longitude: number,
): IGeoPoint {
  const coordinates: GeoCoordinates = [
    longitude,
    latitude,
  ];

  if (!isValidGeoCoordinates(coordinates)) {
    throw new RangeError(
      'Invalid geographic coordinates',
    );
  }

  return {
    type: 'Point',
    coordinates,
  };
}