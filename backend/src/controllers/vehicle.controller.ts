
import type {
  Response,
  NextFunction,
} from 'express';

import Vehicle from '../models/vehicle.model.js';
import Ride from '../models/ride.model.js';

import {
  TransactionError,
  runTransaction,
  lockActiveVehicle,
} from '../utils/transaction.js';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  createVehicleSchema,
  updateVehicleSchema,
  vehicleIdSchema,
} from '../validators/vehicle.validator.js';

import { isDuplicateKeyError } from '../utils/mongodb-error.js';

// ========================================
// CREATE VEHICLE
// POST /api/vehicles
// ========================================

export const createVehicle = async (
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

    const result = createVehicleSchema.safeParse(
      req.body,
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

    const existingVehicle = await Vehicle.findOne({
      registrationNumber:
        result.data.registrationNumber,
    });

    if (existingVehicle) {
      res.status(409).json({
        success: false,
        message:
          'Vehicle registration number is already registered',
      });
      return;
    }

    const vehicle = await Vehicle.create({
      ...result.data,
      owner: req.user.id,
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: 'Vehicle registered successfully',
      data: {
        vehicle,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,
        message:
          'Vehicle registration number is already registered',
      });
      return;
    }

    next(error);
  }
};

// ========================================
// GET ALL MY VEHICLES
// GET /api/vehicles
// ========================================

export const getMyVehicles = async (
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

    const vehicles = await Vehicle.find({
      owner: req.user.id,
      isActive: true,
    }).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      message: 'Vehicles retrieved successfully',
      data: {
        count: vehicles.length,
        vehicles,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// GET SINGLE VEHICLE
// GET /api/vehicles/:id
// ========================================

export const getVehicleById = async (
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

    const idResult = vehicleIdSchema.safeParse(
      req.params.id,
    );

    if (!idResult.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid vehicle ID',
      });
      return;
    }

    const vehicle = await Vehicle.findOne({
      _id: idResult.data,
      owner: req.user.id,
      isActive: true,
    });

    if (!vehicle) {
      res.status(404).json({
        success: false,
        message: 'Vehicle not found',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Vehicle retrieved successfully',
      data: {
        vehicle,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ========================================
// UPDATE VEHICLE
// PATCH /api/vehicles/:id
// ========================================

export const updateVehicle = async (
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

    const idResult = vehicleIdSchema.safeParse(
      req.params.id,
    );

    if (!idResult.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid vehicle ID',
      });
      return;
    }

    const result = updateVehicleSchema.safeParse(
      req.body,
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

    const vehicle = await Vehicle.findOneAndUpdate(
      {
        _id: idResult.data,
        owner: req.user.id,
        isActive: true,
      },
      {
        $set: result.data,
      },
      {
        returnDocument: 'after',
        runValidators: true,
      },
    );

    if (!vehicle) {
      res.status(404).json({
        success: false,
        message: 'Vehicle not found',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Vehicle updated successfully',
      data: {
        vehicle,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,
        message:
          'Vehicle registration number is already registered',
      });
      return;
    }

    next(error);
  }
};

// ========================================
// DEACTIVATE VEHICLE
// DELETE /api/vehicles/:id
// ========================================

export const deleteVehicle = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Verify authentication
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });

      return;
    }

    // 2. Validate vehicle ID
    const idResult = vehicleIdSchema.safeParse(
      req.params.id,
    );

    if (!idResult.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid vehicle ID',
      });

      return;
    }

    const ownerId = req.user.id;

    // 3. Execute vehicle removal inside a transaction
    await runTransaction(async (session) => {
      // Coordinate writes with ride creation and updates
      const existingVehicle =
        await lockActiveVehicle(
          idResult.data,
          ownerId,
          session,
        );

      if (!existingVehicle) {
        throw new TransactionError(
          404,
          'Vehicle not found',
        );
      }

      // Check rides that still require this vehicle
      const blockingRide = await Ride.exists({
        vehicle: existingVehicle._id,

        $or: [
          {
            status: 'published',
            departureTime: {
              $gt: new Date(),
            },
          },
          {
            status: {
              $in: ['booked', 'in_progress'],
            },
          },
        ],
      }).session(session);

      // Prevent removal while blocking rides exist
      if (blockingRide) {
        throw new TransactionError(
          409,
          'Vehicle cannot be removed while it has upcoming or active rides. Resolve those rides first.',
        );
      }

      // Soft delete the vehicle using the same session
      const vehicle = await Vehicle.findOneAndUpdate(
        {
          _id: existingVehicle._id,
          owner: ownerId,
          isActive: true,
        },
        {
          $set: {
            isActive: false,
          },
        },
        {
          session,
          returnDocument: 'after',
          runValidators: true,
        },
      );

      if (!vehicle) {
        throw new TransactionError(
          404,
          'Vehicle not found',
        );
      }
    });

    // 4. Respond only after transaction commits
    res.status(200).json({
      success: true,
      message: 'Vehicle removed successfully',
    });
  } catch (error) {
    // Expected business rule failures
    if (error instanceof TransactionError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    // Unexpected errors
    next(error);
  }
};
