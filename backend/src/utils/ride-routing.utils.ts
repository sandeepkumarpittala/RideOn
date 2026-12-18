import type {
  IRide,
  IRideLocation,
} from '../models/ride.model.js';

import {
  generateRoadRoute,
  RoutingError,
} from '../services/routing.service.js';

export type RideRouteFields = Required<
  Pick<
    IRide,
    | 'routeGeometry'
    | 'routeDistanceMeters'
    | 'routeDurationSeconds'
  >
>;

// Calculate optional road-route information.
export async function buildRideRoute(
  origin: IRideLocation,
  destination: IRideLocation,
): Promise<RideRouteFields | null> {

  // Address-only rides remain supported.
  if (
    origin.latitude === undefined ||
    origin.longitude === undefined ||
    destination.latitude === undefined ||
    destination.longitude === undefined
  ) {
    return null;
  }

  // Avoid unnecessary provider requests.
  if (process.env.ROUTING_ENABLED !== 'true') {
    return null;
  }

  try {
    const route = await generateRoadRoute(
      {
        latitude: origin.latitude,
        longitude: origin.longitude,
      },
      {
        latitude: destination.latitude,
        longitude: destination.longitude,
      },
    );

    return {
      routeGeometry: route.geometry,

      routeDistanceMeters:
        route.distanceMeters,

      routeDurationSeconds:
        route.durationSeconds,
    };

  } catch (error) {
    // Routing is optional.
    // Known provider failures must not prevent
    // normal ride publication or editing.
    if (error instanceof RoutingError) {
      return null;
    }

    // Do not silently hide unexpected errors.
    throw error;
  }
}