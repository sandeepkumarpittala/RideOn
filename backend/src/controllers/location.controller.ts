import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  locationSearchSchema,
  reverseGeocodingSchema,
} from '../validators/location.validator.js';

import {
  searchLocations,
  reverseGeocode,
  GeocodingError,
} from '../services/geocoding.service.js';

// ========================================
// Forward geocoding controller
// GET /api/locations/search
// ========================================

export async function searchLocation(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication is required',
      });

      return;
    }

    // Validate query parameters
    const result =
      locationSearchSchema.safeParse(req.query);

    if (!result.success) {
      res.status(400).json({
        success: false,

        message: 'Location search validation failed',

        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'query',

            message: issue.message,
          }),
        ),
      });

      return;
    }

    // Search for matching locations
    const locations = await searchLocations(
      result.data.q,
    );

    res.status(200).json({
      success: true,

      message:
        locations.length > 0
          ? 'Locations retrieved successfully'
          : 'No matching locations found',

      data: {
        count: locations.length,
        locations,
      },
    });
  } catch (error) {
    if (error instanceof GeocodingError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    next(error);
  }
}

// ========================================
// Reverse geocoding controller
// GET /api/locations/reverse
// ========================================

export async function reverseLocation(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication is required',
      });

      return;
    }

    // Validate geographic coordinates
    const result =
      reverseGeocodingSchema.safeParse(
        req.query,
      );

    if (!result.success) {
      res.status(400).json({
        success: false,

        message: 'Coordinate validation failed',

        errors: result.error.issues.map(
          (issue) => ({
            field:
              issue.path.join('.') || 'query',

            message: issue.message,
          }),
        ),
      });

      return;
    }

    const {
      latitude,
      longitude,
    } = result.data;

    // Convert coordinates into an address
    const location = await reverseGeocode(
      latitude,
      longitude,
    );

    if (!location) {
      res.status(404).json({
        success: false,
        message: 'No address found for this location',
      });

      return;
    }

    res.status(200).json({
      success: true,

      message: 'Location retrieved successfully',

      data: {
        location,
      },
    });
  } catch (error) {
    if (error instanceof GeocodingError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    next(error);
  }
}