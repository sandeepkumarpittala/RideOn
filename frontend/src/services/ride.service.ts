
import api from './api';

import type {
  CreateRideRequest,
  UpdateRideRequest,
  CancelRideRequest,
  RideSearchParams,
  RideResponse,
  PublicRideResponse,
  RidesResponse,
  MyRidesResponse,
} from '../types/ride.types';

// Publish a new ride
export async function createRide(
  payload: CreateRideRequest,
  token: string,
): Promise<RideResponse> {
  const response = await api.post<RideResponse>(
    '/rides',
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Search available public rides
export async function searchRides(
  params: RideSearchParams = {},
): Promise<RidesResponse> {
  const response = await api.get<RidesResponse>(
    '/rides',
    {
      params,
    },
  );

  return response.data;
}

// Retrieve a public ride
export async function getRideById(
  rideId: string,
): Promise<PublicRideResponse> {
  const response = await api.get<PublicRideResponse>(
    `/rides/${rideId}`,
  );

  return response.data;
}

// Retrieve authenticated user's rides
export async function getMyRides(
  token: string,
): Promise<MyRidesResponse> {
  const response = await api.get<MyRidesResponse>(
    '/rides/my',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Update an existing ride
export async function updateRide(
  rideId: string,
  payload: UpdateRideRequest,
  token: string,
): Promise<RideResponse> {
  const response = await api.patch<RideResponse>(
    `/rides/${rideId}`,
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Cancel an existing ride
export async function cancelRide(
  rideId: string,
  payload: CancelRideRequest,
  token: string,
): Promise<RideResponse> {
  const response = await api.patch<RideResponse>(
    `/rides/${rideId}/cancel`,
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}
