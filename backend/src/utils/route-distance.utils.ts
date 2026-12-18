import {
  EARTH_RADIUS_METERS,
  degreesToRadians,
  haversineDistance,
  isValidCoordinates,
} from './distance.utils.js';

import type {
  GeographicCoordinates,
} from './distance.utils.js';

import type {
  IGeoLineString,
} from '../models/geo.schema.js';

export interface RouteProjection {
  distanceMeters: number;
  distanceAlongRouteMeters: number;
  totalRouteLengthMeters: number;
  segmentIndex: number;
  segmentFraction: number;
  nearestPoint: GeographicCoordinates;
}

// Normalize longitude differences to [-180, 180).
function normalizeLongitude(
  longitude: number,
): number {
  return (
    ((longitude + 180) % 360 + 360) % 360 - 180
  );
}

// Convert GeoJSON coordinates into geographic coordinates.
function toCoordinates(
  point: [number, number],
): GeographicCoordinates {
  return {
    longitude: point[0],
    latitude: point[1],
  };
}

// Project a geographic point onto a route segment.
function projectOntoSegment(
  point: GeographicCoordinates,
  start: GeographicCoordinates,
  end: GeographicCoordinates,
) {
  const referenceLatitude = degreesToRadians(
    (start.latitude + end.latitude) / 2,
  );

  const longitudeScale =
    EARTH_RADIUS_METERS *
    Math.cos(referenceLatitude);

  const segmentX =
    degreesToRadians(
      normalizeLongitude(
        end.longitude - start.longitude,
      ),
    ) * longitudeScale;

  const segmentY =
    degreesToRadians(
      end.latitude - start.latitude,
    ) * EARTH_RADIUS_METERS;

  const pointX =
    degreesToRadians(
      normalizeLongitude(
        point.longitude - start.longitude,
      ),
    ) * longitudeScale;

  const pointY =
    degreesToRadians(
      point.latitude - start.latitude,
    ) * EARTH_RADIUS_METERS;

  const segmentLengthSquared =
    segmentX ** 2 + segmentY ** 2;

  const fraction =
    segmentLengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            (
              pointX * segmentX +
              pointY * segmentY
            ) / segmentLengthSquared,
          ),
        );

  const nearestPoint: GeographicCoordinates = {
    latitude:
      start.latitude +
      fraction *
        (end.latitude - start.latitude),

    longitude: normalizeLongitude(
      start.longitude +
        fraction *
          normalizeLongitude(
            end.longitude - start.longitude,
          ),
    ),
  };

  return {
    fraction,
    nearestPoint,
    distanceMeters: haversineDistance(
      point,
      nearestPoint,
    ),
  };
}

// Find the nearest point on an entire road route.
export function projectPointOntoRoute(
  point: GeographicCoordinates,
  route: IGeoLineString,
): RouteProjection {
  if (!isValidCoordinates(point)) {
    throw new RangeError(
      'Invalid geographic coordinates',
    );
  }

  if (
    route.type !== 'LineString' ||
    !Array.isArray(route.coordinates) ||
    route.coordinates.length < 2 ||
    route.coordinates.length > 10000
  ) {
    throw new RangeError(
      'Invalid route geometry',
    );
  }

  const coordinates = route.coordinates.map(
    (coordinate) => {
      if (
        !Array.isArray(coordinate) ||
        coordinate.length !== 2
      ) {
        throw new RangeError(
          'Invalid route coordinates',
        );
      }

      const location = toCoordinates(coordinate);

      if (!isValidCoordinates(location)) {
        throw new RangeError(
          'Invalid route coordinates',
        );
      }

      return location;
    },
  );

  let totalLength = 0;

  let bestProjection:
    | Omit<RouteProjection, 'totalRouteLengthMeters'>
    | null = null;

  for (
    let index = 0;
    index < coordinates.length - 1;
    index++
  ) {
    const start = coordinates[index];
    const end = coordinates[index + 1];

    const segmentLength = haversineDistance(
      start,
      end,
    );

    // Ignore duplicate consecutive coordinates.
    if (segmentLength === 0) {
      continue;
    }

    const projection = projectOntoSegment(
      point,
      start,
      end,
    );

    if (
      bestProjection === null ||
      projection.distanceMeters <
        bestProjection.distanceMeters
    ) {
      bestProjection = {
        distanceMeters:
          projection.distanceMeters,

        distanceAlongRouteMeters:
          totalLength +
          segmentLength * projection.fraction,

        segmentIndex: index,

        segmentFraction:
          projection.fraction,

        nearestPoint:
          projection.nearestPoint,
      };
    }

    totalLength += segmentLength;
  }

  if (
    bestProjection === null ||
    totalLength === 0
  ) {
    throw new RangeError(
      'Route must have a positive length',
    );
  }

  return {
    ...bestProjection,
    totalRouteLengthMeters: totalLength,
  };
}