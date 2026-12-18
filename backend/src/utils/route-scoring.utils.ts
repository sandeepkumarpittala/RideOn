import {
  DEFAULT_MATCH_RADIUS_METERS,
} from './route-direction.utils.js';

import type {
  RouteDirectionResult,
} from './route-direction.utils.js';

export interface RouteMatchScore {
  score: number;
  pickupScore: number;
  destinationScore: number;
  pickupDistanceMeters: number;
  destinationDistanceMeters: number;
  totalProximityDistanceMeters: number;
  journeyDistanceMeters: number;
}

export interface RankedRouteMatch {
  rideId: string;
  match: RouteMatchScore;
}

// Calculate the proximity score for one location.
function calculateProximityScore(
  distanceMeters: number,
  maxDistanceMeters: number,
): number {
  return Math.max(
    0,
    Math.min(
      100,
      (1 - distanceMeters / maxDistanceMeters) * 100,
    ),
  );
}

// Calculate the overall score for an eligible ride.
export function calculateRouteMatchScore(
  result: RouteDirectionResult,
  maxDistanceMeters = DEFAULT_MATCH_RADIUS_METERS,
): RouteMatchScore | null {
  if (
    !Number.isFinite(maxDistanceMeters) ||
    maxDistanceMeters <= 0
  ) {
    throw new RangeError(
      'Invalid matching radius',
    );
  }

  if (!result.isMatch || !result.sameDirection) {
    return null;
  }

  const pickupDistance =
    result.pickup.distanceMeters;

  const destinationDistance =
    result.destination.distanceMeters;

  if (
    !Number.isFinite(pickupDistance) ||
    !Number.isFinite(destinationDistance) ||
    pickupDistance < 0 ||
    destinationDistance < 0 ||
    !Number.isFinite(result.journeyDistanceMeters) ||
    result.journeyDistanceMeters <= 0
  ) {
    throw new RangeError(
      'Invalid route matching distances',
    );
  }

  if (
    pickupDistance > maxDistanceMeters ||
    destinationDistance > maxDistanceMeters
  ) {
    return null;
  }

  const pickupScore = calculateProximityScore(
    pickupDistance,
    maxDistanceMeters,
  );

  const destinationScore = calculateProximityScore(
    destinationDistance,
    maxDistanceMeters,
  );

  const score =
    pickupScore * 0.5 +
    destinationScore * 0.5;

  return {
    score,
    pickupScore,
    destinationScore,

    pickupDistanceMeters: pickupDistance,

    destinationDistanceMeters:
      destinationDistance,

    totalProximityDistanceMeters:
      pickupDistance + destinationDistance,

    journeyDistanceMeters:
      result.journeyDistanceMeters,
  };
}

// Rank eligible rides without modifying the input array.
export function rankRouteMatches<
  T extends RankedRouteMatch,
>(
  matches: readonly T[],
): T[] {
  return [...matches].sort((first, second) => {
    // Higher match score first.
    const scoreDifference =
      second.match.score - first.match.score;

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    // Lower combined proximity distance first.
    const distanceDifference =
      first.match.totalProximityDistanceMeters -
      second.match.totalProximityDistanceMeters;

    if (distanceDifference !== 0) {
      return distanceDifference;
    }

    // Prefer a closer pickup when scores are equal.
    const pickupDifference =
      first.match.pickupDistanceMeters -
      second.match.pickupDistanceMeters;

    if (pickupDifference !== 0) {
      return pickupDifference;
    }

    // Deterministic final tie-breaker.
    return first.rideId.localeCompare(
      second.rideId,
    );
  });
}