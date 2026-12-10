
import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/user.model.js';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: 'user' | 'admin';
  };
}

export const protect = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // 1. Extract Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Authentication token is required',
      });
      return;
    }

    // 2. Extract JWT token
    const token = authHeader.split(' ')[1];

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Authentication token is required',
      });
      return;
    }

    // 3. Retrieve JWT secret
    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 64) {
      throw new Error('JWT_SECRET is not configured');
    }

    // 4. Verify token
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
    });

    // 5. Validate token payload
    if (
      typeof decoded === 'string' ||
      typeof decoded.userId !== 'string' ||
      !mongoose.isValidObjectId(decoded.userId)
    ) {
      res.status(401).json({
        success: false,
        message: 'Invalid authentication token',
      });
      return;
    }

    // 6. Find authenticated user
    const user = await User.findById(decoded.userId);

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'User no longer exists',
      });
      return;
    }

    // 7. Check account status
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        message: 'Your account is inactive',
      });
      return;
    }

    // 8. Attach user information to request
    req.user = {
      id: user._id.toString(),
      role: user.role,
    };

    // 9. Continue to the next middleware
    next();

  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        message: 'Authentication token has expired',
      });
      return;
    }

    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        success: false,
        message: 'Invalid authentication token',
      });
      return;
    }

    next(error);
  }
};
