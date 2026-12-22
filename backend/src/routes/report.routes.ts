import { Router } from 'express';

import {
  protect,
} from '../middleware/auth.middleware.js';

import {
  submitReport,
  checkReportEligibility,
  listMyReports,
  getReportDetails,
} from '../controllers/report.controller.js';

const router = Router();

router.use(protect);

router.post(
  '/',
  submitReport,
);

router.get(
  '/booking/:bookingId/eligibility',
  checkReportEligibility,
);

router.get(
  '/my',
  listMyReports,
);

router.get(
  '/my/:reportId',
  getReportDetails,
);

export default router;
