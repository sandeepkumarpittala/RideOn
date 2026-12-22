import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  AdminError,
  getAdminDashboard,
  getAdminUsers,
  getAdminUser,
  getAdminRides,
  getAdminBookings,
  getAdminReports,
  getAdminReport,
  getAdminReviews,
} from '../services/admin.service.js';

import {
  adminObjectIdSchema,
  adminUserQuerySchema,
  adminRideQuerySchema,
  adminBookingQuerySchema,
  adminReportQuerySchema,
  adminReviewQuerySchema,
} from '../validators/admin.validator.js';

const handleError = (
  error: unknown,
  res: Response,
  next: NextFunction,
): void => {
  if (error instanceof AdminError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });

    return;
  }

  next(error);
};

const invalidQuery = (res: Response): void => {
  res.status(400).json({
    success: false,
    message: 'Invalid query parameters',
  });
};

export const dashboard = async (
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const data = await getAdminDashboard();

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const listUsers = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminUserQuerySchema.safeParse(req.query);

    if (!validation.success) {
      invalidQuery(res);
      return;
    }

    const data = await getAdminUsers(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const userDetails = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminObjectIdSchema.safeParse(
        req.params.userId,
      );

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid user ID',
      });
      return;
    }

    const data = await getAdminUser(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const listRides = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminRideQuerySchema.safeParse(req.query);

    if (!validation.success) {
      invalidQuery(res);
      return;
    }

    const data = await getAdminRides(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const listBookings = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminBookingQuerySchema.safeParse(
        req.query,
      );

    if (!validation.success) {
      invalidQuery(res);
      return;
    }

    const data = await getAdminBookings(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const listReports = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminReportQuerySchema.safeParse(
        req.query,
      );

    if (!validation.success) {
      invalidQuery(res);
      return;
    }

    const data = await getAdminReports(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const reportDetails = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminObjectIdSchema.safeParse(
        req.params.reportId,
      );

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid report ID',
      });
      return;
    }

    const data = await getAdminReport(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};

export const listReviews = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation =
      adminReviewQuerySchema.safeParse(
        req.query,
      );

    if (!validation.success) {
      invalidQuery(res);
      return;
    }

    const data = await getAdminReviews(
      validation.data,
    );

    res.json({ success: true, data });
  } catch (error) {
    handleError(error, res, next);
  }
};
