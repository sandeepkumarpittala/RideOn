import type {
  PipelineStage,
  Types,
} from 'mongoose';

import Ride from '../models/ride.model.js';

import type {
  IRideLocation,
} from '../models/ride.model.js';

import type {
  IGeoLineString,
} from '../models/geo.schema.js';

import type {
  SmartSearchInput,
} from '../validators/smart-search.validator.js';

import type {
  RouteMatchCandidate,
} from './route-matching.service.js';

// ========================================
// Candidate search configuration
// ========================================

export const MAX_SMART_SEARCH_CANDIDATES = 200;

const SEARCH_TIMEOUT_MS = 5000;

// ========================================
// Public candidate interfaces
// ========================================

export interface SmartRideCandidate
  extends RouteMatchCandidate {
  _id: Types.ObjectId;

  driver: {
    _id: Types.ObjectId;
    name: string;
  };

  vehicle: {
    _id: Types.ObjectId;
    vehicleType: string;
    brand: string;
    modelName: string;
    color: string;
  };

  origin: IRideLocation;
  destination: IRideLocation;

  routeGeometry: IGeoLineString;

  routeDistanceMeters?: number;
  routeDurationSeconds?: number;

  departureTime: Date;

  price: number;
  totalSeats: number;
  availableSeats: number;

  description?: string;

  status: 'published';

  createdAt: Date;

  candidateDistanceMeters: number;
}

export interface RideCandidateResult {
  candidates: SmartRideCandidate[];
  candidateLimitReached: boolean;
}

// ========================================
// Indian travel date boundaries
// ========================================

function getTravelDateRange(date: string) {
  const start = new Date(
    `${date}T00:00:00+05:30`,
  );

  const end = new Date(
    start.getTime() + 24 * 60 * 60 * 1000,
  );

  return { start, end };
}

// ========================================
// Build candidate aggregation pipeline
// ========================================

export function buildCandidatePipeline(
  input: SmartSearchInput,
  now = new Date(),
): PipelineStage[] {
  const { start, end } =
    getTravelDateRange(input.date);

  return [
    // Geographic filtering using route geometry.
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: [
            input.pickup.longitude,
            input.pickup.latitude,
          ],
        },

        key: 'routeGeometry',

        distanceField:
          'candidateDistanceMeters',

        maxDistance:
          input.maxDistanceMeters + 25,

        spherical: true,

        query: {
          status: 'published',

          availableSeats: 1,

          departureTime: {
            $gte: start,
            $gt: now,
            $lt: end,
          },

          'routeGeometry.type': 'LineString',
        },
      },
    },

    // Retrieve active driver information.
    {
      $lookup: {
        from: 'users',

        localField: 'driver',
        foreignField: '_id',

        pipeline: [
          {
            $match: {
              isActive: true,
            },
          },
          {
            $project: {
              _id: 1,
              name: 1,
            },
          },
        ],

        as: 'driver',
      },
    },

    {
      $unwind: '$driver',
    },

    // Retrieve active vehicle information.
    {
      $lookup: {
        from: 'vehicles',

        localField: 'vehicle',
        foreignField: '_id',

        let: {
          driverId: '$driver._id',
        },

        pipeline: [
          {
            $match: {
              isActive: true,
              passengerCapacity: 1,

              $expr: {
                $eq: [
                  '$owner',
                  '$$driverId',
                ],
              },
            },
          },
          {
            $project: {
              _id: 1,
              vehicleType: 1,
              brand: 1,
              modelName: 1,
              color: 1,
            },
          },
        ],

        as: 'vehicle',
      },
    },

    {
      $unwind: '$vehicle',
    },

    // Deterministic candidate ordering.
    {
      $sort: {
        candidateDistanceMeters: 1,
        departureTime: 1,
        _id: 1,
      },
    },

    // Retrieve one additional record to detect truncation.
    {
      $limit: MAX_SMART_SEARCH_CANDIDATES + 1,
    },

    // Return only public ride information.
    {
      $project: {
        _id: 1,

        rideId: {
          $toString: '$_id',
        },

        driver: 1,
        vehicle: 1,

        origin: 1,
        destination: 1,

        routeGeometry: 1,
        routeDistanceMeters: 1,
        routeDurationSeconds: 1,

        departureTime: 1,

        price: 1,
        totalSeats: 1,
        availableSeats: 1,

        description: 1,
        status: 1,
        createdAt: 1,

        candidateDistanceMeters: 1,
      },
    },
  ];
}

// ========================================
// Retrieve eligible candidate rides
// ========================================

export async function findRideCandidates(
  input: SmartSearchInput,
): Promise<RideCandidateResult> {
  const pipeline =
    buildCandidatePipeline(input);

  const results =
    await Ride.aggregate<SmartRideCandidate>(
      pipeline,
    )
      .option({
        maxTimeMS: SEARCH_TIMEOUT_MS,
      })
      .exec();

  return {
    candidates: results.slice(
      0,
      MAX_SMART_SEARCH_CANDIDATES,
    ),

    candidateLimitReached:
      results.length >
      MAX_SMART_SEARCH_CANDIDATES,
  };
}