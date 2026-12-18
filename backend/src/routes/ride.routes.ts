import { Router } from 'express';

import { rateLimit } from 'express-rate-limit';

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

import {
  smartSearchRides,
} from '../controllers/smart-search.controller.js';

const router = Router();

// ========================================
// Smart search rate limiter
// ========================================

const smartSearchLimiter = rateLimit({
  windowMs: 60 * 1000,

  limit: 10,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  skipSuccessfulRequests: false,

  skipFailedRequests: false,

  passOnStoreError: false,

  handler: (_req, res) => {
    res.status(429).json({
      success: false,

      message:
        'Too many smart search requests. Please try again shortly.',
    });
  },
});

// ========================================
// Public ride search routes
// ========================================

// Search available rides - public
router.get(
  '/',
  searchRides,
);

// Intelligent route-based search - public
router.post(
  '/smart-search',
  smartSearchLimiter,
  smartSearchRides,
);

// ========================================
// Existing ride management routes
// ========================================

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