import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  ReportError,
  createReport,
  getReportEligibility,
  getMyReports,
  getMyReportById,
} from '../services/report.service.js';

import {
  createReportSchema,
  reportObjectIdSchema,
  reportHistoryQuerySchema,
} from '../validators/report.validator.js';

const handleReportError = (
  error: unknown,
  res: Response,
  next: NextFunction,
): void => {
  if (error instanceof ReportError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });

    return;
  }

  next(error);
};

const getAuthenticatedUserId = (
  req: AuthRequest,
): string => {
  if (!req.user) {
    throw new ReportError(
      401,
      'Authentication required',
    );
  }

  return req.user.id;
};

const parseId = (
  value: unknown,
  message: string,
): string => {
  const result =
    reportObjectIdSchema.safeParse(value);

  if (!result.success) {
    throw new ReportError(400, message);
  }

  return result.data;
};

// POST /api/reports
export const submitReport = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getAuthenticatedUserId(req);

    const validation =
      createReportSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',

        errors: validation.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',
            message: issue.message,
          }),
        ),
      });

      return;
    }

    const report = await createReport(
      userId,
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: 'Safety report submitted successfully',
      data: { report },
    });
  } catch (error) {
    handleReportError(error, res, next);
  }
};

// GET /api/reports/booking/:bookingId/eligibility
export const checkReportEligibility = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getAuthenticatedUserId(req);

    const bookingId = parseId(
      req.params.bookingId,
      'Invalid booking ID',
    );

    const data = await getReportEligibility(
      bookingId,
      userId,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleReportError(error, res, next);
  }
};

// GET /api/reports/my
export const listMyReports = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getAuthenticatedUserId(req);

    const validation =
      reportHistoryQuerySchema.safeParse(
        req.query,
      );

    if (!validation.success) {
      throw new ReportError(
        400,
        'Invalid report history query',
      );
    }

    const data = await getMyReports(
      userId,
      validation.data,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleReportError(error, res, next);
  }
};

// GET /api/reports/my/:reportId
export const getReportDetails = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getAuthenticatedUserId(req);

    const reportId = parseId(
      req.params.reportId,
      'Invalid report ID',
    );

    const report = await getMyReportById(
      userId,
      reportId,
    );

    res.status(200).json({
      success: true,
      data: { report },
    });
  } catch (error) {
    handleReportError(error, res, next);
  }
};
