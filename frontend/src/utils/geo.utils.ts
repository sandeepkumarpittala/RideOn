import type {
  Coordinates,
  GeoLineString,
} from '../types/location.types';

import type {
  RideLocation,
} from '../types/ride.types';

// ========================================
// Extract valid coordinates
// ========================================

export function getRideCoordinates(
  location: RideLocation,
): Coordinates | null {
  const {
    latitude,
    longitude,
  } = location;

  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
  };
}

// ========================================
// Compare geographic coordinates
// ========================================

export function coordinatesEqual(
  first: Coordinates | null,
  second: Coordinates | null,
): boolean {
  if (first === null || second === null) {
    return first === second;
  }

  return (
    first.latitude === second.latitude &&
    first.longitude === second.longitude
  );
}

// ========================================
// Build ride location payload
// ========================================

export function buildLocationPayload(
  address: string,
  coordinates: Coordinates | null,
): RideLocation {
  return {
    address: address.trim(),
    ...(coordinates ?? {}),
  };
}

// ========================================
// Convert GeoJSON into map coordinates
// ========================================

export function routeToMapCoordinates(
  geometry?: GeoLineString | null,
): Coordinates[] {
  if (
    !geometry ||
    geometry.type !== 'LineString' ||
    !Array.isArray(geometry.coordinates) ||
    geometry.coordinates.length < 2 ||
    geometry.coordinates.length > 10000
  ) {
    return [];
  }

  const points: Coordinates[] = [];

  for (const coordinate of geometry.coordinates) {
    if (
      !Array.isArray(coordinate) ||
      coordinate.length !== 2
    ) {
      return [];
    }

    const [longitude, latitude] = coordinate;

    const validPoint = getRideCoordinates({
      address: '',
      latitude,
      longitude,
    });

    if (!validPoint) {
      return [];
    }

    points.push(validPoint);
  }

  const hasDistinctPoints = points.some(
    (point) =>
      !coordinatesEqual(point, points[0]),
  );

  return hasDistinctPoints ? points : [];
}

// ========================================
// Format route distance
// ========================================

export function formatRouteDistance(
  distanceMeters?: number | null,
): string {
  if (
    typeof distanceMeters !== 'number' ||
    !Number.isFinite(distanceMeters) ||
    distanceMeters <= 0
  ) {
    return 'Unavailable';
  }

  if (distanceMeters < 1000) {
    return `${Math.max(
      1,
      Math.round(distanceMeters),
    )} m`;
  }

  return `${(
    distanceMeters / 1000
  ).toFixed(1)} km`;
}

// ========================================
// Format estimated route duration
// ========================================

export function formatRouteDuration(
  durationSeconds?: number | null,
): string {
  if (
    typeof durationSeconds !== 'number' ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 'Unavailable';
  }

  const totalMinutes = Math.max(
    1,
    Math.ceil(durationSeconds / 60),
  );

  const hours = Math.floor(
    totalMinutes / 60,
  );

  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }

  if (minutes === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${minutes} min`;
}