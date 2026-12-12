import api from './api';

import type {
  CreateVehicleRequest,
  UpdateVehicleRequest,
  VehicleResponse,
  VehiclesResponse,
  DeleteVehicleResponse,
} from '../types/vehicle.types';

// Get all active vehicles
export async function getVehicles(
  token: string,
): Promise<VehiclesResponse> {
  const response = await api.get<VehiclesResponse>(
    '/vehicles',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Get a single vehicle
export async function getVehicleById(
  vehicleId: string,
  token: string,
): Promise<VehicleResponse> {
  const response = await api.get<VehicleResponse>(
    `/vehicles/${vehicleId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Register a new vehicle
export async function createVehicle(
  payload: CreateVehicleRequest,
  token: string,
): Promise<VehicleResponse> {
  const response = await api.post<VehicleResponse>(
    '/vehicles',
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Update an existing vehicle
export async function updateVehicle(
  vehicleId: string,
  payload: UpdateVehicleRequest,
  token: string,
): Promise<VehicleResponse> {
  const response = await api.patch<VehicleResponse>(
    `/vehicles/${vehicleId}`,
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Remove a vehicle
export async function deleteVehicle(
  vehicleId: string,
  token: string,
): Promise<DeleteVehicleResponse> {
  const response = await api.delete<DeleteVehicleResponse>(
    `/vehicles/${vehicleId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}