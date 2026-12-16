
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
  bookingIdSchema,
  cancelBookingSchema,
} from '../validators/booking.validator.js';

import {
  runTransaction,
  TransactionError,
  lockActiveVehicle,
} from '../utils/transaction.js';

// ========================================
// Cancel a booking
// PATCH /api/bookings/:id/cancel
// ========================================

export const cancelBooking = async (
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

    const userId = req.user.id;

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

    // 3. Validate cancellation request
    const bodyResult = cancelBookingSchema.safeParse(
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
    const reason = bodyResult.data.reason;

    // 4. Execute cancellation transaction
    const result = await runTransaction(
      async (session) => {
        // Only booking participants can cancel
        const booking = await Booking.findOne({
          _id: bookingId,

          $or: [
            { passenger: userId },
            { driver: userId },
          ],
        }).session(session);

        if (!booking) {
          throw new TransactionError(
            404,
            'Booking not found',
          );
        }

        // Prevent repeated cancellation
        if (booking.status === 'cancelled') {
          throw new TransactionError(
            409,
            'Booking is already cancelled',
          );
        }

        // Only confirmed bookings can be cancelled
        if (booking.status !== 'confirmed') {
          throw new TransactionError(
            409,
            'Only confirmed bookings can be cancelled',
          );
        }

        // Determine who initiated cancellation
        const isDriver =
          booking.driver.toString() === userId;

        // Retrieve associated ride
        const ride = await Ride.findById(
          booking.ride,
        ).session(session);

        if (!ride) {
          throw new TransactionError(
            409,
            'Associated ride is unavailable',
          );
        }

        // Verify booking and ride consistency
        if (
          !ride.driver.equals(booking.driver) ||
          ride.status !== 'booked' ||
          ride.totalSeats !== 1 ||
          ride.availableSeats !== 0
        ) {
          throw new TransactionError(
            409,
            'Ride is not in a cancellable state',
          );
        }

        // Cancellation must occur before departure
        if (
          ride.departureTime.getTime() <= Date.now()
        ) {
          throw new TransactionError(
            409,
            'Booking cannot be cancelled after departure time',
          );
        }

        // Check whether the ride can be reopened
        // when the passenger cancels
        let canReopen = false;

        if (!isDriver) {
          const activeDriver = await User.exists({
            _id: ride.driver,
            isActive: true,
          }).session(session);

          const activeVehicle =
            await lockActiveVehicle(
              ride.vehicle,
              ride.driver,
              session,
            );

          canReopen = Boolean(
            activeDriver &&
            activeVehicle &&
            activeVehicle.passengerCapacity === 1,
          );
        }

        const cancelledAt = new Date();

        // Driver cancellation closes the entire ride.
        // Passenger cancellation reopens an eligible ride.
        const rideUpdate = canReopen
          ? {
              status: 'published',
              availableSeats: 1,
            }
          : {
              status: 'cancelled',
              availableSeats: 0,
              cancelledAt,

              cancellationReason: isDriver
                ? reason ?? 'Cancelled by driver'
                : 'Ride is no longer eligible for publication',
            };

        // 5. Update the associated ride
        const updatedRide =
          await Ride.findOneAndUpdate(
            {
              _id: ride._id,
              driver: booking.driver,
              vehicle: ride.vehicle,

              status: 'booked',
              totalSeats: 1,
              availableSeats: 0,

              departureTime: {
                $gt: cancelledAt,
              },

              updatedAt: ride.updatedAt,
            },
            {
              $set: rideUpdate,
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
            'Ride has changed or is no longer cancellable',
          );
        }

        // 6. Cancel the booking
        const cancelledBooking =
          await Booking.findOneAndUpdate(
            {
              _id: booking._id,
              ride: ride._id,

              status: 'confirmed',

              $or: [
                { passenger: userId },
                { driver: userId },
              ],

              updatedAt: booking.updatedAt,
            },
            {
              $set: {
                status: 'cancelled',
                cancelledBy: userId,
                cancelledAt,

                ...(reason !== undefined
                  ? { cancellationReason: reason }
                  : {}),
              },
            },
            {
              session,
              returnDocument: 'after',
              runValidators: true,
            },
          );

        if (!cancelledBooking) {
          throw new TransactionError(
            409,
            'Booking has changed or is no longer cancellable',
          );
        }

        return {
          booking: cancelledBooking,

          ride: {
            _id: updatedRide._id,
            status: updatedRide.status,
            totalSeats: updatedRide.totalSeats,
            availableSeats: updatedRide.availableSeats,
          },

          seatRestored: canReopen,
        };
      },
    );

    // 7. Respond after successful transaction commit
    res.status(200).json({
      success: true,

      message: 'Booking cancelled successfully',

      data: result,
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

    // Unexpected errors
    next(error);
  }
};
