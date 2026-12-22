import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  ReviewError,
  createReview,
  getReviewEligibility,
  getUserReputation,
  getReceivedReviews,
} from '../services/review.service.js';

import {
  createReviewSchema,
  reviewObjectIdSchema,
  reviewHistoryQuerySchema,
} from '../validators/review.validator.js';

const handleReviewError = (
  error: unknown,
  res: Response,
  next: NextFunction,
): void => {
  if (error instanceof ReviewError) {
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
    throw new ReviewError(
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
    reviewObjectIdSchema.safeParse(value);

  if (!result.success) {
    throw new ReviewError(400, message);
  }

  return result.data;
};

// POST /api/reviews
export const submitReview = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getAuthenticatedUserId(req);

    const validation =
      createReviewSchema.safeParse(req.body);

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

    const review = await createReview(
      userId,
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      data: { review },
    });
  } catch (error) {
    handleReviewError(error, res, next);
  }
};

// GET /api/reviews/booking/:bookingId/eligibility
export const checkReviewEligibility = async (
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

    const data = await getReviewEligibility(
      bookingId,
      userId,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleReviewError(error, res, next);
  }
};

// GET /api/reviews/user/:userId/reputation
export const getReputation = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    getAuthenticatedUserId(req);

    const userId = parseId(
      req.params.userId,
      'Invalid user ID',
    );

    const data = await getUserReputation(
      userId,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleReviewError(error, res, next);
  }
};

// GET /api/reviews/user/:userId
export const getUserReviews = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    getAuthenticatedUserId(req);

    const userId = parseId(
      req.params.userId,
      'Invalid user ID',
    );

    const validation =
      reviewHistoryQuerySchema.safeParse(
        req.query,
      );

    if (!validation.success) {
      throw new ReviewError(
        400,
        'Invalid review history query',
      );
    }

    const data = await getReceivedReviews(
      userId,
      validation.data,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleReviewError(error, res, next);
  }
};
