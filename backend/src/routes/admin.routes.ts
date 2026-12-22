import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  authorize,
} from '../middleware/role.middleware.js';

import {
  dashboard,
  listUsers,
  userDetails,
  listRides,
  listBookings,
  listReports,
  reportDetails,
  listReviews,
} from '../controllers/admin.controller.js';

const router = Router();

// Every administrative endpoint requires
// authentication and the admin role.
router.use(
  protect,
  authorize('admin'),
);

router.get('/dashboard', dashboard);

router.get('/users', listUsers);

router.get('/users/:userId', userDetails);

router.get('/rides', listRides);

router.get('/bookings', listBookings);

router.get('/reports', listReports);

router.get('/reports/:reportId', reportDetails);

router.get('/reviews', listReviews);

export default router;
