import type {
  Response,
  NextFunction,
} from 'express';

import bcrypt from 'bcrypt';

import User from '../models/user.model.js';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/user.validator.js';

// Update user profile
export const updateProfile = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    const result = updateProfileSchema.safeParse(
      req.body
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          message: issue.message,
        })),
      });
      return;
    }

    const updates: {
      name?: string;
      phone?: string;
    } = {};

    if (result.data.name !== undefined) {
      updates.name = result.data.name;
    }

    if (result.data.phone !== undefined) {
      updates.phone = result.data.phone;
    }

    const user = await User.findOneAndUpdate(
      {
        _id: req.user.id,
        isActive: true,
      },
      {
        $set: updates,
      },
      {
        returnDocument: 'after',
        runValidators: true,
      }
    );

    if (!user) {
      res.status(404).json({
        success: false,
        message: 'Active user account not found',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// Change user password
export const changePassword = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // 1. Verify authenticated user
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    // 2. Validate request body
    const result = changePasswordSchema.safeParse(
      req.body
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'body',
          message: issue.message,
        })),
      });
      return;
    }

    const {
      currentPassword,
      newPassword,
    } = result.data;

    // 3. Retrieve user with password hash
    const user = await User.findOne({
      _id: req.user.id,
      isActive: true,
    }).select('+password');

    if (!user) {
      res.status(404).json({
        success: false,
        message: 'Active user account not found',
      });
      return;
    }

    // 4. Verify current password
    const isPasswordCorrect = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPasswordCorrect) {
      res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
      return;
    }

    // 5. Hash new password
    const hashedPassword = await bcrypt.hash(
      newPassword,
      12
    );

    // 6. Update password safely
    const updateResult = await User.updateOne(
      {
        _id: req.user.id,
        isActive: true,
        password: user.password,
      },
      {
        $set: {
          password: hashedPassword,
        },
      },
      {
        runValidators: true,
      }
    );

    // Prevent conflicting password updates
    if (updateResult.matchedCount === 0) {
      res.status(409).json({
        success: false,
        message: 'Account changed. Please try again',
      });
      return;
    }

    // 7. Return success response
    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    next(error);
  }
};