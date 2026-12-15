
import { Router } from 'express';

import {
  register,
  login,
  getMe,
} from '../controllers/auth.controller.js';

import { protect } from '../middleware/auth.middleware.js';

import {
  loginLimiter,
  registerLimiter,
} from '../middleware/rate-limit.middleware.js';

const router = Router();

// Public routes with endpoint-specific rate limiting.
router.post(
  '/register',
  registerLimiter,
  register,
);

router.post(
  '/login',
  loginLimiter,
  login,
);

// Protected routes
router.get('/me', protect, getMe);

export default router;
