import type { AuthRequest } from '../middleware/auth.middleware.js';
import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';

import User from '../models/user.model.js';
import {
  registerSchema,
  loginSchema,
} from '../validators/auth.validator.js';
import { generateToken } from '../utils/jwt.js';

export const register = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // 1. Validate request body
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

    const { name, email, password, phone } = result.data;

    // 2. Check whether the user already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'Email is already registered',
      });
      return;
    }

    // 3. Hash the password
    const hashedPassword = await bcrypt.hash(password, 12);

    // 4. Create user in MongoDB
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      phone,
      role: 'user',
    });

    // 5. Generate JWT token
    const token = generateToken(user._id.toString());

    // 6. Return successful response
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
    // Handle duplicate email database errors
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

    console.error('Registration failed');

    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const login = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // 1. Validate login credentials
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

    // 2. Find user and include password hash
    const user = await User.findOne({ email })
      .select('+password');

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
      return;
    }

    // 3. Verify password
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
      return;
    }

    // 4. Check account status
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        message: 'Your account is inactive',
      });
      return;
    }

    // 5. Generate JWT token
    const token = generateToken(user._id.toString());

    // 6. Return successful response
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
    console.error('Login failed');

    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

export const getMe = async (
  req: AuthRequest,
  res: Response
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
    console.error('Failed to retrieve user profile');

    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};
