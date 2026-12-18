import { Router } from 'express';

import { rateLimit } from 'express-rate-limit';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  searchLocation,
  reverseLocation,
} from '../controllers/location.controller.js';

import {
  getRoadRoute,
} from '../controllers/routing.controller.js';

const router = Router();

// Dedicated location API rate limiter
const locationLimiter = rateLimit({
  windowMs: 60 * 1000,

  limit: 20,

  standardHeaders: 'draft-8',

  legacyHeaders: false,

  skipSuccessfulRequests: false,

  skipFailedRequests: false,

  passOnStoreError: false,

  handler: (_req, res) => {
    res.status(429).json({
      success: false,

      message:
        'Too many location requests. Please try again shortly.',
    });
  },
});

// All location endpoints require authentication
router.use(protect);

// Apply dedicated location rate limiting
router.use(locationLimiter);

// Forward geocoding
router.get('/search', searchLocation);

// Reverse geocoding
router.get('/reverse', reverseLocation);

// Road route generation
router.post('/route', getRoadRoute);

export default router;