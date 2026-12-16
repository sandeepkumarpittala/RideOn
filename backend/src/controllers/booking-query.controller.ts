
import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import Booking from '../models/booking.model.js';

import {
  bookingIdSchema,
} from '../validators/booking.validator.js';

// Explicitly select permitted booking fields
const bookingFields =
  '_id ride passenger driver price status ' +
  'cancelledBy cancellationReason cancelledAt ' +
  'startedAt completedAt createdAt updatedAt';

// Reusable population configuration
const bookingPopulation = [
  {
    path: 'ride',

    select:
      '_id origin destination departureTime ' +
      'status totalSeats availableSeats vehicle',

    populate: {
      path: 'vehicle',

      select:
        '_id vehicleType brand modelName color',
    },
  },
  {
    path: 'passenger',
    select: '_id name',
  },
  {
    path: 'driver',
    select: '_id name',
  },
];

// ========================================
// Retrieve passenger booking history
// GET /api/bookings/my
// ========================================

export const getMyBookings = async (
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

    const bookings = await Booking.find({
      passenger: req.user.id,
    })
      .select(bookingFields)
      .populate(bookingPopulation)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .lean();

    res.status(200).json({
      success: true,

      message:
        'Your bookings retrieved successfully',

      data: {
        count: bookings.length,
        bookings,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// Retrieve bookings received by driver
// GET /api/bookings/driver
// ========================================

export const getDriverBookings = async (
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

    const bookings = await Booking.find({
      driver: req.user.id,
    })
      .select(bookingFields)
      .populate(bookingPopulation)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .lean();

    res.status(200).json({
      success: true,

      message:
        'Driver bookings retrieved successfully',

      data: {
        count: bookings.length,
        bookings,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// Retrieve individual booking details
// GET /api/bookings/:id
// ========================================

export const getBookingById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // Verify authentication
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });

      return;
    }

    // Validate booking ID
    const result = bookingIdSchema.safeParse(
      req.params.id,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid booking ID',
      });

      return;
    }

    // Restrict access to booking participants
    const booking = await Booking.findOne({
      _id: result.data,

      $or: [
        {
          passenger: req.user.id,
        },
        {
          driver: req.user.id,
        },
      ],
    })
      .select(bookingFields)
      .populate(bookingPopulation)
      .lean();

    if (!booking) {
      res.status(404).json({
        success: false,
        message: 'Booking not found',
      });

      return;
    }

    res.status(200).json({
      success: true,

      message:
        'Booking retrieved successfully',

      data: {
        booking,
      },
    });
  } catch (error) {
    next(error);
  }
};
