import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  routingRequestSchema,
} from '../validators/routing.validator.js';

import {
  generateRoadRoute,
  RoutingError,
} from '../services/routing.service.js';

// ========================================
// Generate road route
// POST /api/locations/route
// ========================================

export async function getRoadRoute(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    res.setHeader(
      'Cache-Control',
      'no-store',
    );

    // Require authenticated user
    if (!req.user) {
      res.status(401).json({
        success: false,

        message:
          'Authentication is required.',
      });

      return;
    }

    // Validate request body
    const result =
      routingRequestSchema.safeParse(
        req.body,
      );

    if (!result.success) {
      res.status(400).json({
        success: false,

        message:
          'Routing request validation failed.',

        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'body',

            message: issue.message,
          }),
        ),
      });

      return;
    }

    const {
      origin,
      destination,
    } = result.data;

    // Generate road route
    const route = await generateRoadRoute(
      origin,
      destination,
    );

    // Return validated routing information
    res.status(200).json({
      success: true,

      message:
        'Road route retrieved successfully.',

      data: {
        route,
      },
    });

  } catch (error) {
    // Handle known routing errors
    if (error instanceof RoutingError) {
      res.status(error.statusCode).json({
        success: false,

        message: error.message,
      });

      return;
    }

    // Forward unexpected errors
    next(error);
  }
}