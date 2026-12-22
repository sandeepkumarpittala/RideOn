import { Router } from 'express';

import type {
  Response,
  NextFunction,
} from 'express';

import type { ZodType } from 'zod';

import {
  protect,
  type AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  authorize,
} from '../middleware/role.middleware.js';

import {
  AdminError,
} from '../services/admin.service.js';

import {
  changeUserStatus,
  changeReportStatus,
  changeReviewVisibility,
  getAdminAuditLogs,
} from '../services/admin-moderation.service.js';

import {
  adminObjectIdSchema,
} from '../validators/admin.validator.js';

import {
  adminUserStatusSchema,
  adminReportStatusSchema,
  adminReviewVisibilitySchema,
  adminAuditQuerySchema,
} from '../validators/admin-moderation.validator.js';

const router = Router();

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

const mutationHandler = <T>(
  paramName: string,
  schema: ZodType<T>,
  operation: (
    actorId: string,
    targetId: string,
    input: T,
  ) => Promise<unknown>,
) => {
  return async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
        return;
      }

      const id = adminObjectIdSchema.safeParse(
        req.params[paramName],
      );

      const validation = schema.safeParse(
        req.body,
      );

      if (!id.success || !validation.success) {
        res.status(400).json({
          success: false,
          message: 'Invalid administrative request',
        });
        return;
      }

      const data = await operation(
        req.user.id,
        id.data,
        validation.data,
      );

      res.status(200).json({
        success: true,
        message: 'Administrative action completed',
        data,
      });
    } catch (error) {
      handleError(error, res, next);
    }
  };
};

router.patch(
  '/users/:userId/status',
  protect,
  authorize('admin'),
  mutationHandler(
    'userId',
    adminUserStatusSchema,
    changeUserStatus,
  ),
);

router.patch(
  '/reports/:reportId/status',
  protect,
  authorize('admin'),
  mutationHandler(
    'reportId',
    adminReportStatusSchema,
    changeReportStatus,
  ),
);

router.patch(
  '/reviews/:reviewId/visibility',
  protect,
  authorize('admin'),
  mutationHandler(
    'reviewId',
    adminReviewVisibilitySchema,
    changeReviewVisibility,
  ),
);

router.get(
  '/audit-logs',
  protect,
  authorize('admin'),
  async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const validation =
        adminAuditQuerySchema.safeParse(
          req.query,
        );

      if (!validation.success) {
        res.status(400).json({
          success: false,
          message: 'Invalid audit query',
        });

        return;
      }

      const data = await getAdminAuditLogs(
        validation.data,
      );

      res.json({
        success: true,
        data,
      });
    } catch (error) {
      handleError(error, res, next);
    }
  },
);

export default router;
