export interface GeographicCoordinates {
  latitude: number;
  longitude: number;
}

export const EARTH_RADIUS_METERS = 6371000;

// ========================================
// Convert degrees into radians
// ========================================

export function degreesToRadians(
  degrees: number,
): number {
  return degrees * (Math.PI / 180);
}

// ========================================
// Validate geographic coordinates
// ========================================

export function isValidCoordinates(
  coordinates: GeographicCoordinates,
): boolean {
  return (
    Number.isFinite(coordinates.latitude) &&
    Number.isFinite(coordinates.longitude) &&
    coordinates.latitude >= -90 &&
    coordinates.latitude <= 90 &&
    coordinates.longitude >= -180 &&
    coordinates.longitude <= 180
  );
}

// ========================================
// Calculate Haversine distance in meters
// ========================================

export function haversineDistance(
  first: GeographicCoordinates,
  second: GeographicCoordinates,
): number {
  if (
    !isValidCoordinates(first) ||
    !isValidCoordinates(second)
  ) {
    throw new RangeError(
      'Invalid geographic coordinates',
    );
  }

  const firstLatitude =
    degreesToRadians(first.latitude);

  const secondLatitude =
    degreesToRadians(second.latitude);

  const latitudeDifference =
    degreesToRadians(
      second.latitude - first.latitude,
    );

  const longitudeDifference =
    degreesToRadians(
      second.longitude - first.longitude,
    );

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;

  // Protect against floating-point errors.
  const clampedA = Math.min(
    1,
    Math.max(0, a),
  );

  const angularDistance =
    2 *
    Math.atan2(
      Math.sqrt(clampedA),
      Math.sqrt(1 - clampedA),
    );

  return (
    EARTH_RADIUS_METERS * angularDistance
  );
}