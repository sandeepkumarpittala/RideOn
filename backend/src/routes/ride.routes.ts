
import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  createRide,
  searchRides,
  getMyRides,
  getRideById,
  updateRide,
  cancelRide,
} from '../controllers/ride.controller.js';

const router = Router();

// Search available rides - public
router.get(
  '/',
  searchRides,
);

// Retrieve user's own rides - protected
router.get(
  '/my',
  protect,
  getMyRides,
);

// Retrieve available ride details - public
router.get(
  '/:id',
  getRideById,
);

// Publish a ride - protected
router.post(
  '/',
  protect,
  createRide,
);

// Cancel an existing ride - protected
router.patch(
  '/:id/cancel',
  protect,
  cancelRide,
);

// Update an existing ride - protected
router.patch(
  '/:id',
  protect,
  updateRide,
);

export default router;
