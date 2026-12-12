import { Router } from 'express';

import {
  createVehicle,
  getMyVehicles,
  getVehicleById,
  updateVehicle,
  deleteVehicle,
} from '../controllers/vehicle.controller.js';

import {
  protect,
} from '../middleware/auth.middleware.js';

const router = Router();

// Protect all vehicle endpoints
router.use(protect);

// Register a vehicle
router.post('/', createVehicle);

// Get all vehicles belonging to the user
router.get('/', getMyVehicles);

// Get a specific vehicle
router.get('/:id', getVehicleById);

// Update a vehicle
router.patch('/:id', updateVehicle);

// Deactivate a vehicle
router.delete('/:id', deleteVehicle);

export default router;