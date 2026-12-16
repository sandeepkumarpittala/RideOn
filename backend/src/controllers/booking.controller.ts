
import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import Booking from '../models/booking.model.js';
import Ride from '../models/ride.model.js';
import User from '../models/user.model.js';

import {
  createBookingSchema,
} from '../validators/booking.validator.js';

import {
  runTransaction,
  TransactionError,
  lockActiveVehicle,
} from '../utils/transaction.js';

import {
  isDuplicateKeyError,
} from '../utils/mongodb-error.js';

// ========================================
// Create a booking
// POST /api/bookings
// ========================================

export const createBooking = async (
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

    // 2. Validate request body
    const result = createBookingSchema.safeParse(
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

    const passengerId = req.user.id;
    const rideId = result.data.ride;

    // 3. Execute booking transaction
    const booking = await runTransaction(
      async (session) => {
        // Verify passenger account
        const passenger = await User.exists({
          _id: passengerId,
          isActive: true,
        }).session(session);

        if (!passenger) {
          throw new TransactionError(
            403,
            'Passenger account is not active',
          );
        }

        // Find requested ride
        const ride = await Ride.findById(
          rideId,
        ).session(session);

        if (!ride) {
          throw new TransactionError(
            404,
            'Ride not found',
          );
        }

        // Prevent self-booking
        if (
          ride.driver.toString() === passengerId
        ) {
          throw new TransactionError(
            400,
            'You cannot book your own ride',
          );
        }

        // Verify ride availability
        if (
          ride.status !== 'published' ||
          ride.availableSeats !== 1 ||
          ride.totalSeats !== 1
        ) {
          throw new TransactionError(
            409,
            'Ride is no longer available for booking',
          );
        }

        // Prevent booking past rides
        if (
          ride.departureTime.getTime() <=
          Date.now()
        ) {
          throw new TransactionError(
            409,
            'Departure time has already passed',
          );
        }

        // Verify driver account
        const driver = await User.exists({
          _id: ride.driver,
          isActive: true,
        }).session(session);

        if (!driver) {
          throw new TransactionError(
            409,
            'Ride is no longer available for booking',
          );
        }

        // Coordinate concurrent vehicle operations
        const vehicle = await lockActiveVehicle(
          ride.vehicle,
          ride.driver,
          session,
        );

        if (
          !vehicle ||
          vehicle.passengerCapacity !== 1
        ) {
          throw new TransactionError(
            409,
            'Ride vehicle is no longer available',
          );
        }

        // Check for an existing active booking
        const existingBooking =
          await Booking.exists({
            ride: ride._id,

            status: {
              $in: [
                'confirmed',
                'in_progress',
              ],
            },
          }).session(session);

        if (existingBooking) {
          throw new TransactionError(
            409,
            'Ride is already booked',
          );
        }

        // Atomically reserve the available seat
        const reservedRide =
          await Ride.findOneAndUpdate(
            {
              _id: ride._id,
              driver: ride.driver,
              vehicle: ride.vehicle,

              status: 'published',
              totalSeats: 1,
              availableSeats: 1,

              departureTime: {
                $gt: new Date(),
              },

              updatedAt: ride.updatedAt,
            },
            {
              $set: {
                status: 'booked',
                availableSeats: 0,
              },
            },
            {
              session,
              returnDocument: 'after',
              runValidators: true,
            },
          );

        if (!reservedRide) {
          throw new TransactionError(
            409,
            'Ride is no longer available for booking',
          );
        }

        // Create booking using trusted database values
        const [createdBooking] =
          await Booking.create(
            [
              {
                ride: reservedRide._id,

                passenger: passengerId,

                driver: reservedRide.driver,

                price: reservedRide.price,

                status: 'confirmed',
              },
            ],
            {
              session,
            },
          );

        if (!createdBooking) {
          throw new Error(
            'Booking creation failed',
          );
        }

        return createdBooking;
      },
    );

    // 4. Respond only after transaction commits
    res.status(201).json({
      success: true,
      message: 'Booking confirmed successfully',

      data: {
        booking,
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

    // Database-level duplicate booking protection
    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,
        message: 'Ride is already booked',
      });

      return;
    }

    // Unexpected errors
    next(error);
  }
};
