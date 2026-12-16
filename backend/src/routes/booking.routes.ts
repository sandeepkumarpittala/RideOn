
import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  createBooking,
} from '../controllers/booking.controller.js';

import {
  getMyBookings,
  getDriverBookings,
  getBookingById,
} from '../controllers/booking-query.controller.js';

import {
  cancelBooking,
} from '../controllers/booking-cancel.controller.js';

import {
  startJourney,
  completeJourney,
} from '../controllers/booking-journey.controller.js';

const router = Router();

// Passenger booking history
router.get(
  '/my',
  protect,
  getMyBookings,
);

// Driver received bookings
router.get(
  '/driver',
  protect,
  getDriverBookings,
);

// Individual booking details
router.get(
  '/:id',
  protect,
  getBookingById,
);

// Create booking
router.post(
  '/',
  protect,
  createBooking,
);

// Cancel booking
router.patch(
  '/:id/cancel',
  protect,
  cancelBooking,
);

// Start journey
router.patch(
  '/:id/start',
  protect,
  startJourney,
);

// Complete journey
router.patch(
  '/:id/complete',
  protect,
  completeJourney,
);

export default router;
