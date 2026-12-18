import {
  isValidCoordinates,
  haversineDistance,
} from '../utils/distance.utils.js';

import type {
  GeographicCoordinates,
} from '../utils/distance.utils.js';

import type {
  IGeoLineString,
} from '../models/geo.schema.js';

import {
  evaluateRouteDirection,
  DEFAULT_MATCH_RADIUS_METERS,
  DEFAULT_MIN_JOURNEY_METERS,
} from '../utils/route-direction.utils.js';

import {
  calculateRouteMatchScore,
  rankRouteMatches,
} from '../utils/route-scoring.utils.js';

import type {
  RouteMatchScore,
} from '../utils/route-scoring.utils.js';

// ========================================
// Matching configuration
// ========================================

export const DEFAULT_MATCH_LIMIT = 20;
export const MAX_MATCH_LIMIT = 50;
export const MAX_MATCH_RADIUS_METERS = 5000;

// ========================================
// Service interfaces
// ========================================

export interface RouteMatchCandidate {
  rideId: string;
  routeGeometry?: IGeoLineString | null;
}

export interface RouteMatchingOptions {
  maxDistanceMeters?: number;
  minJourneyMeters?: number;
  limit?: number;
}

export interface MatchedRide<
  T extends RouteMatchCandidate,
> {
  rideId: string;
  ride: T;
  match: RouteMatchScore;

  pickupPoint: GeographicCoordinates;
  destinationPoint: GeographicCoordinates;

  pickupAlongRouteMeters: number;
  destinationAlongRouteMeters: number;
}

export interface RouteMatchingResult<
  T extends RouteMatchCandidate,
> {
  matches: MatchedRide<T>[];

  totalCandidates: number;
  evaluatedCandidates: number;
  skippedWithoutGeometry: number;
  skippedInvalidGeometry: number;
  rejectedCandidates: number;
  totalMatches: number;

  maxDistanceMeters: number;
  minJourneyMeters: number;
}

// ========================================
// Main route matching service
// ========================================

export function findMatchingRoutes<
  T extends RouteMatchCandidate,
>(
  passengerPickup: GeographicCoordinates,
  passengerDestination: GeographicCoordinates,
  candidates: readonly T[],
  options: RouteMatchingOptions = {},
): RouteMatchingResult<T> {
  const maxDistanceMeters =
    options.maxDistanceMeters ??
    DEFAULT_MATCH_RADIUS_METERS;

  const minJourneyMeters =
    options.minJourneyMeters ??
    DEFAULT_MIN_JOURNEY_METERS;

  const limit =
    options.limit ?? DEFAULT_MATCH_LIMIT;

  // Validate passenger coordinates.

  if (
    !isValidCoordinates(passengerPickup) ||
    !isValidCoordinates(passengerDestination)
  ) {
    throw new RangeError(
      'Invalid passenger coordinates',
    );
  }

  if (
    haversineDistance(
      passengerPickup,
      passengerDestination,
    ) < 0.01
  ) {
    throw new RangeError(
      'Pickup and destination must be different',
    );
  }

  // Validate matching configuration.

  if (
    !Number.isFinite(maxDistanceMeters) ||
    maxDistanceMeters <= 0 ||
    maxDistanceMeters > MAX_MATCH_RADIUS_METERS
  ) {
    throw new RangeError(
      'Invalid matching radius',
    );
  }

  if (
    !Number.isFinite(minJourneyMeters) ||
    minJourneyMeters <= 0
  ) {
    throw new RangeError(
      'Invalid minimum journey distance',
    );
  }

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_MATCH_LIMIT
  ) {
    throw new RangeError(
      'Invalid matching result limit',
    );
  }

  const matches: MatchedRide<T>[] = [];

  let evaluatedCandidates = 0;
  let skippedWithoutGeometry = 0;
  let skippedInvalidGeometry = 0;
  let rejectedCandidates = 0;

  // Evaluate every candidate route.

  for (const candidate of candidates) {
    if (!candidate.routeGeometry) {
      skippedWithoutGeometry++;
      continue;
    }

    let direction: ReturnType<
      typeof evaluateRouteDirection
    >;

    try {
      direction = evaluateRouteDirection(
        passengerPickup,
        passengerDestination,
        candidate.routeGeometry,
        {
          maxDistanceMeters,
          minJourneyMeters,
        },
      );
    } catch (error) {
      if (error instanceof RangeError) {
        skippedInvalidGeometry++;
        continue;
      }

      throw error;
    }

    evaluatedCandidates++;

    if (!direction.isMatch) {
      rejectedCandidates++;
      continue;
    }

    const match = calculateRouteMatchScore(
      direction,
      maxDistanceMeters,
    );

    if (!match) {
      rejectedCandidates++;
      continue;
    }

    matches.push({
      rideId: candidate.rideId,
      ride: candidate,
      match,

      pickupPoint:
        direction.pickup.nearestPoint,

      destinationPoint:
        direction.destination.nearestPoint,

      pickupAlongRouteMeters:
        direction.pickup.distanceAlongRouteMeters,

      destinationAlongRouteMeters:
        direction.destination.distanceAlongRouteMeters,
    });
  }

  // Rank before applying the result limit.

  const rankedMatches =
    rankRouteMatches(matches);

  return {
    matches: rankedMatches.slice(0, limit),

    totalCandidates: candidates.length,
    evaluatedCandidates,
    skippedWithoutGeometry,
    skippedInvalidGeometry,
    rejectedCandidates,
    totalMatches: rankedMatches.length,

    maxDistanceMeters,
    minJourneyMeters,
  };
}