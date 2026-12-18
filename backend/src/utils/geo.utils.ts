import {
  createGeoPoint,
} from '../models/geo.schema.js';

import type {
  IRideLocation,
} from '../models/ride.model.js';

// Convert validated location input into
// a database-ready geographic location.
export function buildRideLocation(
  location: {
    address: string;
    latitude?: number;
    longitude?: number;
  },
): IRideLocation {
  const {
    address,
    latitude,
    longitude,
  } = location;

  if (
    latitude === undefined &&
    longitude === undefined
  ) {
    return { address };
  }

  if (
    latitude === undefined ||
    longitude === undefined
  ) {
    throw new RangeError(
      'Latitude and longitude must be provided together',
    );
  }

  return {
    address,
    latitude,
    longitude,

    point: createGeoPoint(
      latitude,
      longitude,
    ),
  };
}