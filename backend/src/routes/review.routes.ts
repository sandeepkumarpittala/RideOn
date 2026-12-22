import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  submitReview,
  checkReviewEligibility,
  getReputation,
  getUserReviews,
} from '../controllers/review.controller.js';

const router = Router();

router.use(protect);

router.post(
  '/',
  submitReview,
);

router.get(
  '/booking/:bookingId/eligibility',
  checkReviewEligibility,
);

router.get(
  '/user/:userId/reputation',
  getReputation,
);

router.get(
  '/user/:userId',
  getUserReviews,
);

export default router;
