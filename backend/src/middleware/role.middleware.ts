
import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from './auth.middleware.js';

type UserRole = 'user' | 'admin';

export const authorize = (...allowedRoles: UserRole[]) => {
  return (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): void => {

    // 1. Check whether the user is authenticated
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    // 2. Check whether the user has permission
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient permissions',
      });
      return;
    }

    // 3. Allow access
    next();
  };
};
