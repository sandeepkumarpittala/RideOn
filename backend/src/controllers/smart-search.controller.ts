import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  smartSearchSchema,
} from '../validators/smart-search.validator.js';

import {
  findRideCandidates,
} from '../services/ride-candidates.service.js';

import {
  findMatchingRoutes,
} from '../services/route-matching.service.js';

// ========================================
// Smart ride search controller
// ========================================

export async function smartSearchRides(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Search results contain dynamic ride availability.
    res.setHeader('Cache-Control', 'no-store');

    // 1. Validate the incoming request.

    const validation = smartSearchSchema.safeParse(
      req.body,
    );

    if (!validation.success) {
      res.status(400).json({
        success: false,

        message: 'Smart search validation failed',

        errors: validation.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',

            message: issue.message,
          }),
        ),
      });

      return;
    }

    const input = validation.data;

    // 2. Retrieve eligible database candidates.

    const candidateResult =
      await findRideCandidates(input);

    // 3. Evaluate and rank candidate routes.

    const matchingResult = findMatchingRoutes(
      input.pickup,
      input.destination,
      candidateResult.candidates,
      {
        maxDistanceMeters:
          input.maxDistanceMeters,

        limit: input.limit,
      },
    );

    // 4. Construct the public response.

    const rides = matchingResult.matches.map(
      (item) => ({
        _id: item.ride._id,

        driver: item.ride.driver,
        vehicle: item.ride.vehicle,

        origin: item.ride.origin,
        destination: item.ride.destination,

        routeDistanceMeters:
          item.ride.routeDistanceMeters,

        routeDurationSeconds:
          item.ride.routeDurationSeconds,

        departureTime:
          item.ride.departureTime,

        price: item.ride.price,

        totalSeats:
          item.ride.totalSeats,

        availableSeats:
          item.ride.availableSeats,

        description:
          item.ride.description,

        status: item.ride.status,

        createdAt: item.ride.createdAt,

        match: {
          score:
            item.match.score,

          pickupDistanceMeters:
            item.match.pickupDistanceMeters,

          destinationDistanceMeters:
            item.match.destinationDistanceMeters,

          journeyDistanceMeters:
            item.match.journeyDistanceMeters,

          sameDirection: true,

          pickupPoint:
            item.pickupPoint,

          destinationPoint:
            item.destinationPoint,

          pickupAlongRouteMeters:
            item.pickupAlongRouteMeters,

          destinationAlongRouteMeters:
            item.destinationAlongRouteMeters,
        },
      }),
    );

    // 5. Return successful search results.

    res.status(200).json({
      success: true,

      message:
        rides.length > 0
          ? 'Matching rides retrieved successfully'
          : 'No matching rides found',

      data: {
        rides,

        search: {
          date: input.date,

          maxDistanceMeters:
            input.maxDistanceMeters,

          limit: input.limit,

          minJourneyMeters:
            matchingResult.minJourneyMeters,
        },

        summary: {
          totalMatches:
            matchingResult.totalMatches,

          returnedMatches:
            rides.length,

          candidateLimitReached:
            candidateResult.candidateLimitReached,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}