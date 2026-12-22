import { buildRideLocation } from '../utils/geo.utils.js';
import { buildRideRoute } from '../utils/ride-routing.utils.js';


import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  Types,
  type PipelineStage,
} from 'mongoose';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import Ride from '../models/ride.model.js';

import {
  TransactionError,
  runTransaction,
  lockActiveVehicle,
  lockActiveUser,
} from '../utils/transaction.js';

import {
  isDuplicateKeyError,
} from '../utils/mongodb-error.js';

import {
  createRideSchema,
  rideSearchSchema,
  rideIdSchema,
  updateRideSchema,
  cancelRideSchema,
} from '../validators/ride.validator.js';

// ========================================
// Publish a new ride
// POST /api/rides
// ========================================

export const createRide = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Verify authenticated user
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });

      return;
    }

    // 2. Validate request body
    const result = createRideSchema.safeParse(
      req.body,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',
            message: issue.message,
          }),
        ),
      });

      return;
    }

    const {
      vehicle,
      origin,
      destination,
      departureTime,
      price,
      description,
    } = result.data;

    const driverId = req.user.id;

    // Generate optional road geometry outside the transaction.
    const routeFields = await buildRideRoute(
      origin,
      destination,
    );

    // 3. Execute ride creation inside a transaction
    const ride = await runTransaction(
      async (session) => {
        // Coordinate ride creation with account suspension.
        const activeDriver = await lockActiveUser(
          driverId,
          session,
        );

        if (!activeDriver) {
          throw new TransactionError(
            403,
            'Driver account is not active',
          );
        }

        // Coordinate writes to the selected vehicle
        const selectedVehicle =
          await lockActiveVehicle(
            vehicle,
            driverId,
            session,
          );

        if (!selectedVehicle) {
          throw new TransactionError(
            404,
            'Active vehicle not found',
          );
        }

        // Verify passenger capacity
        if (
          selectedVehicle.passengerCapacity !== 1
        ) {
          throw new TransactionError(
            400,
            'Vehicle must support one passenger',
          );
        }

        // Check conflicting departure times
        const conflictingRide =
          await Ride.exists({
            $or: [
              { driver: driverId },
              { vehicle: selectedVehicle._id },
            ],

            status: {
              $in: [
                'published',
                'booked',
                'in_progress',
              ],
            },

            departureTime,
          }).session(session);

        if (conflictingRide) {
          throw new TransactionError(
            409,
            'A ride is already scheduled at this departure time',
          );
        }

        // Recheck departure time on every attempt
        if (
          departureTime.getTime() <= Date.now()
        ) {
          throw new TransactionError(
            400,
            'Departure time must be in the future',
          );
        }

        // Create ride using the transaction session
        const [createdRide] = await Ride.create(
          [
            {
              driver: driverId,
              vehicle: selectedVehicle._id,
              origin: buildRideLocation(origin),
              destination: buildRideLocation(destination),
              ...(routeFields ?? {}),
              departureTime,
              price,
              description,
              totalSeats: 1,
              availableSeats: 1,
              status: 'published',
            },
          ],
          {
            session,
          },
        );

        if (!createdRide) {
          throw new Error(
            'Ride creation returned no document',
          );
        }

        return createdRide;
      },
    );

    // 4. Respond only after transaction commits
    res.status(201).json({
      success: true,
      message: 'Ride published successfully',
      data: {
        ride,
      },
    });
  } catch (error) {
    // Expected business rule failures
    if (error instanceof TransactionError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    // Database-level duplicate protection
    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,
        message:
          'A ride is already scheduled at this departure time',
      });

      return;
    }

    // Unexpected errors
    next(error);
  }
};

// ========================================
// Ride search helpers
// ========================================

// Escape special characters in search input
function escapeRegex(value: string): string {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&',
  );
}

// Convert an Indian calendar date to UTC boundaries
function getISTDateRange(date: string) {
  const start = new Date(
    `${date}T00:00:00+05:30`,
  );

  const end = new Date(
    start.getTime() + 24 * 60 * 60 * 1000,
  );

  return { start, end };
}

// Retrieve the current calendar date in India
function getISTToday(): string {
  return new Date(
    Date.now() + 330 * 60 * 1000,
  )
    .toISOString()
    .slice(0, 10);
}

// Normalize locations for comparison
function normalizeRideLocation(
  value: string,
): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// Join only active drivers and active vehicles
function getPublicRideStages(): PipelineStage[] {
  return [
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

              $expr: {
                $eq: ['$owner', '$$driverId'],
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

    {
      $project: {
        _id: 1,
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
      },
    },
  ];
}

// ========================================
// Search available rides
// GET /api/rides
// ========================================

export const searchRides = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Validate query parameters
    const result = rideSearchSchema.safeParse(
      req.query,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',

        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'query',
            message: issue.message,
          }),
        ),
      });

      return;
    }

    const {
      pickup,
      destination,
      date,
      page,
      limit,
      sortBy,
      sortOrder,
    } = result.data;

    // 2. Build the base search filter
    const now = new Date();

    const filter: Record<string, unknown> = {
      status: 'published',

      availableSeats: {
        $gt: 0,
      },

      departureTime: {
        $gt: now,
      },
    };

    // 3. Filter pickup location
    if (pickup) {
      filter['origin.address'] = {
        $regex: escapeRegex(pickup),
        $options: 'i',
      };
    }

    // 4. Filter destination
    if (destination) {
      filter['destination.address'] = {
        $regex: escapeRegex(destination),
        $options: 'i',
      };
    }

    // 5. Filter travel date using IST
    if (date) {
      if (date < getISTToday()) {
        res.status(400).json({
          success: false,
          message:
            'Travel date cannot be in the past',
        });

        return;
      }

      const { start, end } =
        getISTDateRange(date);

      filter.departureTime = {
        $gte: start,
        $gt: now,
        $lt: end,
      };
    }

    // 6. Configure pagination and sorting
    const skip = (page - 1) * limit;

    const direction: 1 | -1 =
      sortOrder === 'asc' ? 1 : -1;

    const sort: Record<string, 1 | -1> = {
      [sortBy]: direction,
      _id: 1,
    };

    // 7. Build aggregation pipeline
    const pipeline: PipelineStage[] = [
      {
        $match: filter,
      },

      ...getPublicRideStages(),

      {
        $facet: {
          rides: [
            {
              $sort: sort,
            },
            {
              $skip: skip,
            },
            {
              $limit: limit,
            },
          ],

          metadata: [
            {
              $count: 'totalRides',
            },
          ],
        },
      },
    ];

    // 8. Execute database query
    const [searchResult] =
      await Ride.aggregate(pipeline);

    const rides = searchResult?.rides ?? [];

    const totalRides =
      searchResult?.metadata?.[0]?.totalRides ?? 0;

    const totalPages = Math.ceil(
      totalRides / limit,
    );

    // 9. Return search results
    res.status(200).json({
      success: true,

      message: 'Rides retrieved successfully',

      data: {
        rides,

        pagination: {
          page,
          limit,
          totalRides,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// Retrieve authenticated user's rides
// GET /api/rides/my
// ========================================

export const getMyRides = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });

      return;
    }

    const rides = await Ride.find({
      driver: req.user.id,
    })
      .populate({
        path: 'vehicle',

        select:
          'vehicleType brand modelName color registrationNumber isActive',
      })
      .sort({
        departureTime: -1,
        _id: 1,
      })
      .lean();

    res.status(200).json({
      success: true,

      message: 'Your rides retrieved successfully',

      data: {
        count: rides.length,
        rides,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// Retrieve public ride details
// GET /api/rides/:id
// ========================================

export const getRideById = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Validate ride ID
    const result = rideIdSchema.safeParse(
      req.params.id,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid ride ID',
      });

      return;
    }

    // 2. Find publicly available ride
    const pipeline: PipelineStage[] = [
      {
        $match: {
          _id: new Types.ObjectId(result.data),

          status: 'published',

          availableSeats: {
            $gt: 0,
          },

          departureTime: {
            $gt: new Date(),
          },
        },
      },

      ...getPublicRideStages(),

      {
        $limit: 1,
      },
    ];

    const [ride] = await Ride.aggregate(
      pipeline,
    );

    // 3. Handle unavailable rides
    if (!ride) {
      res.status(404).json({
        success: false,
        message: 'Available ride not found',
      });

      return;
    }

    // 4. Return ride details
    res.status(200).json({
      success: true,

      message: 'Ride retrieved successfully',

      data: {
        ride,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// Update an existing ride
// PATCH /api/rides/:id
// ========================================

export const updateRide = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Verify authentication
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });

      return;
    }

    // 2. Validate ride ID
    const idResult = rideIdSchema.safeParse(
      req.params.id,
    );

    if (!idResult.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid ride ID',
      });

      return;
    }

    // 3. Validate request body
    const result = updateRideSchema.safeParse(
      req.body,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',

        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',
            message: issue.message,
          }),
        ),
      });

      return;
    }

    const driverId = req.user.id;
    const updates = result.data;

    const locationsChanged =
      updates.origin !== undefined ||
      updates.destination !== undefined;

    let routeFields: Awaited<
      ReturnType<typeof buildRideRoute>
    > = null;

    let routeSourceUpdatedAt: Date | undefined;

    if (locationsChanged) {
      const routeSource = await Ride.findOne({
        _id: idResult.data,
        driver: driverId,
      });

      if (!routeSource) {
        throw new TransactionError(
          404,
          'Ride not found',
        );
      }

      if (
        routeSource.status !== 'published' ||
        routeSource.availableSeats !== 1 ||
        routeSource.departureTime.getTime() <= Date.now()
      ) {
        throw new TransactionError(
          409,
          'Only future published and unbooked rides can be updated',
        );
      }

      const routeOrigin =
        updates.origin ?? routeSource.origin;

      const routeDestination =
        updates.destination ?? routeSource.destination;

      if (
        normalizeRideLocation(routeOrigin.address) ===
        normalizeRideLocation(routeDestination.address)
      ) {
        throw new TransactionError(
          400,
          'Pickup and destination must be different',
        );
      }

      routeSourceUpdatedAt = routeSource.updatedAt;

      routeFields = await buildRideRoute(
        routeOrigin,
        routeDestination,
      );
    }

    // 4. Execute ride update inside a transaction
    const updatedRide = await runTransaction(
      async (session) => {
        // Find ride owned by authenticated driver
        const existingRide = await Ride.findOne({
          _id: idResult.data,
          driver: driverId,
        }).session(session);

        if (!existingRide) {
          throw new TransactionError(
            404,
            'Ride not found',
          );
        }

        // Verify ride status and availability
        if (
          existingRide.status !== 'published' ||
          existingRide.availableSeats !== 1
        ) {
          throw new TransactionError(
            409,
            'Only published and unbooked rides can be updated',
          );
        }

        // Prevent updates to past rides
        if (
          existingRide.departureTime.getTime() <=
          Date.now()
        ) {
          throw new TransactionError(
            409,
            'Past rides cannot be updated',
          );
        }

        // Reject changes made while routing was being prepared.
        if (
          routeSourceUpdatedAt !== undefined &&
          existingRide.updatedAt.getTime() !==
            routeSourceUpdatedAt.getTime()
        ) {
          throw new TransactionError(
            409,
            'Ride has changed. Please refresh and try again.',
          );
        }

        // Determine final ride values
        const finalOrigin =
          updates.origin ?? existingRide.origin;

        const finalDestination =
          updates.destination ??
          existingRide.destination;

        const finalDepartureTime =
          updates.departureTime ??
          existingRide.departureTime;

        const finalVehicleId =
          updates.vehicle ??
          existingRide.vehicle.toString();

        // Validate final pickup and destination
        if (
          normalizeRideLocation(finalOrigin.address) ===
          normalizeRideLocation(finalDestination.address)
        ) {
          throw new TransactionError(
            400,
            'Pickup and destination must be different',
          );
        }

        // Coordinate writes to the target vehicle
        const selectedVehicle =
          await lockActiveVehicle(
            finalVehicleId,
            driverId,
            session,
          );

        if (!selectedVehicle) {
          throw new TransactionError(
            404,
            'Active vehicle not found',
          );
        }

        // Verify passenger capacity
        if (
          selectedVehicle.passengerCapacity !== 1
        ) {
          throw new TransactionError(
            400,
            'Vehicle must support one passenger',
          );
        }

        // Check scheduling conflicts
        const conflictingRide = await Ride.exists({
          _id: {
            $ne: existingRide._id,
          },

          $or: [
            {
              driver: driverId,
            },
            {
              vehicle: selectedVehicle._id,
            },
          ],

          status: {
            $in: [
              'published',
              'booked',
              'in_progress',
            ],
          },

          departureTime: finalDepartureTime,
        }).session(session);

        if (conflictingRide) {
          throw new TransactionError(
            409,
            'A ride is already scheduled at this departure time',
          );
        }

        // Recheck departure time on every attempt
        if (
          finalDepartureTime.getTime() <= Date.now()
        ) {
          throw new TransactionError(
            400,
            'Departure time must be in the future',
          );
        }

        // Generate consistent geographic data.
        const geographicUpdates = {
          ...updates,
          ...(routeFields ?? {}),

          ...(updates.origin !== undefined
            ? {
                origin: buildRideLocation(
                  updates.origin,
                ),
              }
            : {}),

          ...(updates.destination !== undefined
            ? {
                destination: buildRideLocation(
                  updates.destination,
                ),
              }
            : {}),
        };


        // Update ride using the transaction session
        const ride = await Ride.findOneAndUpdate(
          {
            _id: existingRide._id,
            driver: driverId,
            status: 'published',
            availableSeats: 1,

            departureTime: {
              $gt: new Date(),
            },

            updatedAt: existingRide.updatedAt,
          },
          {
            $set: geographicUpdates,

            ...(locationsChanged && routeFields === null
              ? {
                  $unset: {
                    routeGeometry: 1,
                    routeDistanceMeters: 1,
                    routeDurationSeconds: 1,
                  },
                }
              : {}),
          },
          {
            session,
            returnDocument: 'after',
            runValidators: true,
          },
        );

        if (!ride) {
          throw new TransactionError(
            409,
            'Ride has changed or is no longer available for updates. Please refresh and try again.',
          );
        }

        return ride;
      },
    );

    // 5. Respond only after transaction commits
    res.status(200).json({
      success: true,
      message: 'Ride updated successfully',

      data: {
        ride: updatedRide,
      },
    });
  } catch (error) {
    // Expected business rule failures
    if (error instanceof TransactionError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    // Database-level duplicate protection
    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,
        message:
          'A ride is already scheduled at this departure time',
      });

      return;
    }

    // Unexpected errors
    next(error);
  }
};

// ========================================
// Cancel an existing ride
// PATCH /api/rides/:id/cancel
// ========================================

export const cancelRide = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Verify authentication
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });

      return;
    }

    // 2. Validate ride ID
    const idResult = rideIdSchema.safeParse(
      req.params.id,
    );

    if (!idResult.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid ride ID',
      });

      return;
    }

    // 3. Validate cancellation request
    const result = cancelRideSchema.safeParse(
      req.body === undefined ? {} : req.body,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',

        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',
            message: issue.message,
          }),
        ),
      });

      return;
    }

    const driverId = req.user.id;
    const { reason } = result.data;

    // 4. Find the ride owned by this driver
    const existingRide = await Ride.findOne({
      _id: idResult.data,
      driver: driverId,
    });

    if (!existingRide) {
      res.status(404).json({
        success: false,
        message: 'Ride not found',
      });

      return;
    }

    // 5. Prevent repeated cancellation
    if (existingRide.status === 'cancelled') {
      res.status(409).json({
        success: false,
        message: 'Ride is already cancelled',
      });

      return;
    }

    // 6. Verify ride status and availability
    if (
      existingRide.status !== 'published' ||
      existingRide.availableSeats !== 1
    ) {
      res.status(409).json({
        success: false,
        message:
          'Only published and unbooked rides can be cancelled',
      });

      return;
    }

    // 7. Prevent cancellation of past rides
    if (
      existingRide.departureTime.getTime() <=
      Date.now()
    ) {
      res.status(409).json({
        success: false,
        message: 'Past rides cannot be cancelled',
      });

      return;
    }

    // 8. Cancel the ride atomically
    const now = new Date();

    const cancelledRide =
      await Ride.findOneAndUpdate(
        {
          _id: existingRide._id,
          driver: driverId,
          status: 'published',
          availableSeats: 1,

          departureTime: {
            $gt: now,
          },

          updatedAt: existingRide.updatedAt,
        },
        {
          $set: {
            status: 'cancelled',
            availableSeats: 0,
            cancelledAt: now,

            ...(reason !== undefined
              ? { cancellationReason: reason }
              : {}),
          },
        },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      );

    if (!cancelledRide) {
      res.status(409).json({
        success: false,
        message:
          'Ride has changed or is no longer available for cancellation. Please refresh and try again.',
      });

      return;
    }

    // 9. Return successful response
    res.status(200).json({
      success: true,
      message: 'Ride cancelled successfully',

      data: {
        ride: cancelledRide,
      },
    });
  } catch (error) {
    next(error);
  }
};