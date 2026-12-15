
import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  updateProfile,
  changePassword,
} from '../controllers/user.controller.js';

import {
  passwordChangeLimiter,
} from '../middleware/rate-limit.middleware.js';

const router = Router();

// Update authenticated user's profile
router.patch(
  '/me',
  protect,
  updateProfile,
);

// Change authenticated user's password
router.patch(
  '/me/password',
  passwordChangeLimiter,
  protect,
  changePassword,
);

export default router;
