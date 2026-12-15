
import type { AuthRequest } from '../middleware/auth.middleware.js';

import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import bcrypt from 'bcrypt';

import User from '../models/user.model.js';

import {
  registerSchema,
  loginSchema,
} from '../validators/auth.validator.js';

import { generateToken } from '../utils/jwt.js';

// Register a new user
export const register = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // Validate request body
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });

      return;
    }

    const {
      name,
      email,
      password,
      phone,
    } = result.data;

    // Check whether the email is already registered
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'Email is already registered',
      });

      return;
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(
      password,
      12,
    );

    // Create the user
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      phone,
      role: 'user',
    });

    // Generate authentication token
    const token = generateToken(user._id.toString());

    // Return safe user information
    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        },
        token,
      },
    });
  } catch (error) {
    // Preserve duplicate email handling
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      res.status(409).json({
        success: false,
        message: 'Email is already registered',
      });

      return;
    }

    // Forward unexpected errors
    next(error);
  }
};

// Authenticate an existing user
export const login = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // Validate request body
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });

      return;
    }

    const { email, password } = result.data;

    // Retrieve the user and password hash
    const user = await User.findOne({
      email,
    }).select('+password');

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });

      return;
    }

    // Verify the password
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password,
    );

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });

      return;
    }

    // Reject inactive accounts
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        message: 'Your account is inactive',
      });

      return;
    }

    // Generate authentication token
    const token = generateToken(user._id.toString());

    // Return safe user information
    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        },
        token,
      },
    });
  } catch (error) {
    // Forward unexpected errors
    next(error);
  }
};

// Retrieve the authenticated user's profile
export const getMe = async (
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

    const user = await User.findById(req.user.id);

    if (!user) {
      res.status(404).json({
        success: false,
        message: 'User not found',
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: 'User profile retrieved successfully',
      data: {
        user: {
          id: user._id,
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
    // Forward unexpected errors
    next(error);
  }
};
