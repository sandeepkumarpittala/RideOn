import type {
  Response,
  NextFunction,
} from 'express';

import Vehicle from '../models/vehicle.model.js';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  createVehicleSchema,
  updateVehicleSchema,
  vehicleIdSchema,
} from '../validators/vehicle.validator.js';

// Check MongoDB duplicate-key errors
function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

// CREATE VEHICLE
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

// GET ALL MY VEHICLES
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

// GET SINGLE VEHICLE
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

// UPDATE VEHICLE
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

// DEACTIVATE VEHICLE
export const deleteVehicle = async (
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

    const vehicle = await Vehicle.findOneAndUpdate(
      {
        _id: idResult.data,
        owner: req.user.id,
        isActive: true,
      },
      {
        $set: {
          isActive: false,
        },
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
      message: 'Vehicle removed successfully',
    });
  } catch (error) {
    next(error);
  }
};