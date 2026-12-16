
import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import Booking from '../models/booking.model.js';
import Ride from '../models/ride.model.js';

import {
  bookingIdSchema,
  bookingActionSchema,
} from '../validators/booking.validator.js';

import {
  runTransaction,
  TransactionError,
} from '../utils/transaction.js';

type JourneyAction = 'start' | 'complete';

// Reusable journey lifecycle handler
const updateJourney = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
  action: JourneyAction,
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

    const driverId = req.user.id;

    // 2. Validate booking ID
    const idResult = bookingIdSchema.safeParse(
      req.params.id,
    );

    if (!idResult.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid booking ID',
      });

      return;
    }

    // 3. Reject unexpected request fields
    const bodyResult = bookingActionSchema.safeParse(
      req.body === undefined ? {} : req.body,
    );

    if (!bodyResult.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',

        errors: bodyResult.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',

            message: issue.message,
          }),
        ),
      });

      return;
    }

    const bookingId = idResult.data;

    const isStarting = action === 'start';

    const expectedBookingStatus = isStarting
      ? 'confirmed'
      : 'in_progress';

    const expectedRideStatus = isStarting
      ? 'booked'
      : 'in_progress';

    const nextStatus = isStarting
      ? 'in_progress'
      : 'completed';

    // 4. Execute journey transaction
    const result = await runTransaction(
      async (session) => {
        // Only the associated driver can manage journey
        const booking = await Booking.findOne({
          _id: bookingId,
          driver: driverId,
        }).session(session);

        if (!booking) {
          throw new TransactionError(
            404,
            'Booking not found',
          );
        }

        // Verify booking lifecycle state
        if (
          booking.status !== expectedBookingStatus
        ) {
          throw new TransactionError(
            409,

            isStarting
              ? 'Only confirmed bookings can be started'
              : 'Only in-progress bookings can be completed',
          );
        }

        // Retrieve associated ride
        const ride = await Ride.findOne({
          _id: booking.ride,
          driver: driverId,
        }).session(session);

        if (!ride) {
          throw new TransactionError(
            409,
            'Associated ride is unavailable',
          );
        }

        // Verify ride and booking consistency
        if (
          ride.status !== expectedRideStatus ||
          ride.totalSeats !== 1 ||
          ride.availableSeats !== 0
        ) {
          throw new TransactionError(
            409,
            'Ride is not in the required journey state',
          );
        }

        const actionTime = new Date();

        // Prevent starting before departure
        if (
          isStarting &&
          ride.departureTime.getTime() >
            actionTime.getTime()
        ) {
          throw new TransactionError(
            409,
            'Journey cannot start before departure time',
          );
        }

        // Completion requires a valid start timestamp
        if (
          !isStarting &&
          (
            !booking.startedAt ||
            booking.startedAt.getTime() >
              actionTime.getTime()
          )
        ) {
          throw new TransactionError(
            409,
            'Journey does not have a valid start time',
          );
        }

        // 5. Update ride status
        const updatedRide =
          await Ride.findOneAndUpdate(
            {
              _id: ride._id,
              driver: driverId,

              status: expectedRideStatus,

              totalSeats: 1,
              availableSeats: 0,

              updatedAt: ride.updatedAt,

              ...(isStarting
                ? {
                    departureTime: {
                      $lte: actionTime,
                    },
                  }
                : {}),
            },
            {
              $set: {
                status: nextStatus,
                availableSeats: 0,
              },
            },
            {
              session,
              returnDocument: 'after',
              runValidators: true,
            },
          );

        if (!updatedRide) {
          throw new TransactionError(
            409,
            'Ride has changed or is no longer eligible',
          );
        }

        // 6. Update booking status and timestamp
        const updatedBooking =
          await Booking.findOneAndUpdate(
            {
              _id: booking._id,
              ride: ride._id,
              driver: driverId,

              status: expectedBookingStatus,

              updatedAt: booking.updatedAt,
            },
            {
              $set: {
                status: nextStatus,

                ...(isStarting
                  ? {
                      startedAt: actionTime,
                    }
                  : {
                      completedAt: actionTime,
                    }),
              },
            },
            {
              session,
              returnDocument: 'after',
              runValidators: true,
            },
          );

        if (!updatedBooking) {
          throw new TransactionError(
            409,
            'Booking has changed or is no longer eligible',
          );
        }

        return {
          booking: updatedBooking,

          ride: {
            _id: updatedRide._id,
            status: updatedRide.status,
            totalSeats: updatedRide.totalSeats,
            availableSeats: updatedRide.availableSeats,
          },
        };
      },
    );

    // 7. Respond after successful commit
    res.status(200).json({
      success: true,

      message: isStarting
        ? 'Journey started successfully'
        : 'Journey completed successfully',

      data: result,
    });
  } catch (error) {
    if (error instanceof TransactionError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    next(error);
  }
};

// PATCH /api/bookings/:id/start
export const startJourney = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await updateJourney(
    req,
    res,
    next,
    'start',
  );
};

// PATCH /api/bookings/:id/complete
export const completeJourney = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await updateJourney(
    req,
    res,
    next,
    'complete',
  );
};
