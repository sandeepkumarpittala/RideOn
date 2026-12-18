import {
  haversineDistance,
} from './distance.utils.js';

import type {
  GeographicCoordinates,
} from './distance.utils.js';

import {
  projectPointOntoRoute,
} from './route-distance.utils.js';

import type {
  RouteProjection,
} from './route-distance.utils.js';

import type {
  IGeoLineString,
} from '../models/geo.schema.js';

export const DEFAULT_MATCH_RADIUS_METERS = 1000;

export const DEFAULT_MIN_JOURNEY_METERS = 100;

export interface RouteDirectionOptions {
  maxDistanceMeters?: number;
  minJourneyMeters?: number;
}

export type RouteRejectionReason =
  | 'identical_locations'
  | 'pickup_too_far'
  | 'destination_too_far'
  | 'opposite_direction'
  | 'journey_too_short';

export interface RouteDirectionResult {
  isMatch: boolean;
  reason: RouteRejectionReason | null;

  pickup: RouteProjection;
  destination: RouteProjection;

  journeyDistanceMeters: number;
  sameDirection: boolean;
}

export function evaluateRouteDirection(
  passengerPickup: GeographicCoordinates,
  passengerDestination: GeographicCoordinates,
  driverRoute: IGeoLineString,
  options: RouteDirectionOptions = {},
): RouteDirectionResult {
  const maxDistanceMeters =
    options.maxDistanceMeters ??
    DEFAULT_MATCH_RADIUS_METERS;

  const minJourneyMeters =
    options.minJourneyMeters ??
    DEFAULT_MIN_JOURNEY_METERS;

  if (
    !Number.isFinite(maxDistanceMeters) ||
    maxDistanceMeters <= 0 ||
    !Number.isFinite(minJourneyMeters) ||
    minJourneyMeters <= 0
  ) {
    throw new RangeError(
      'Invalid route matching options',
    );
  }

  const passengerDistance = haversineDistance(
    passengerPickup,
    passengerDestination,
  );

  const pickup = projectPointOntoRoute(
    passengerPickup,
    driverRoute,
  );

  const destination = projectPointOntoRoute(
    passengerDestination,
    driverRoute,
  );

  const forwardDistance =
    destination.distanceAlongRouteMeters -
    pickup.distanceAlongRouteMeters;

  const sameDirection = forwardDistance > 0;

  let reason: RouteRejectionReason | null =
    null;

  if (passengerDistance < 0.01) {
    reason = 'identical_locations';
  } else if (
    pickup.distanceMeters > maxDistanceMeters
  ) {
    reason = 'pickup_too_far';
  } else if (
    destination.distanceMeters >
    maxDistanceMeters
  ) {
    reason = 'destination_too_far';
  } else if (forwardDistance < 0) {
    reason = 'opposite_direction';
  } else if (
    forwardDistance < minJourneyMeters
  ) {
    reason = 'journey_too_short';
  }

  return {
    isMatch: reason === null,
    reason,

    pickup,
    destination,

    journeyDistanceMeters:
      Math.max(0, forwardDistance),

    sameDirection,
  };
}