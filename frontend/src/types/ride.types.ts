import type { VehicleType } from './vehicle.types';

import type {
  GeoLineString,
} from './location.types';

export type RideStatus =
  | 'published'
  | 'booked'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired';

export interface RideLocation {
  address: string;
  latitude?: number;
  longitude?: number;
}

export interface RideDriver {
  _id: string;
  name: string;
}

export interface RideVehicle {
  _id: string;
  vehicleType: VehicleType;
  brand: string;
  modelName: string;
  color: string;
}

export interface PrivateRideVehicle
  extends RideVehicle {
  registrationNumber: string;
  isActive: boolean;
}

export interface RideBase {
  _id: string;
  origin: RideLocation;
  destination: RideLocation;

  routeGeometry?: GeoLineString;
  routeDistanceMeters?: number;
  routeDurationSeconds?: number;

  departureTime: string;
  price: number;
  totalSeats: number;
  availableSeats: number;
  description?: string;
  status: RideStatus;
  createdAt: string;
}

export interface Ride extends RideBase {
  driver: string;
  vehicle: string;
  updatedAt: string;
  cancelledAt?: string;
  expiredAt?: string;
  cancellationReason?: string;
}

export interface PublicRide extends RideBase {
  driver: RideDriver;
  vehicle: RideVehicle;
}

export interface MyRide extends RideBase {
  driver: string;
  vehicle: PrivateRideVehicle | null;
  updatedAt: string;
  cancelledAt?: string;
  expiredAt?: string;
  cancellationReason?: string;
}

export interface CreateRideRequest {
  vehicle: string;
  origin: RideLocation;
  destination: RideLocation;
  departureTime: string;
  price: number;
  description?: string;
}

export type UpdateRideRequest =
  Partial<CreateRideRequest>;

export interface CancelRideRequest {
  reason?: string;
}

export interface RideSearchParams {
  pickup?: string;
  destination?: string;
  date?: string;
  page?: number;
  limit?: number;
  sortBy?: 'departureTime' | 'price';
  sortOrder?: 'asc' | 'desc';
}

export interface RidePagination {
  page: number;
  limit: number;
  totalRides: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface RideResponse {
  success: boolean;
  message: string;
  data: {
    ride: Ride;
  };
}

export interface PublicRideResponse {
  success: boolean;
  message: string;
  data: {
    ride: PublicRide;
  };
}

export interface RidesResponse {
  success: boolean;
  message: string;
  data: {
    rides: PublicRide[];
    pagination: RidePagination;
  };
}

export interface MyRidesResponse {
  success: boolean;
  message: string;
  data: {
    count: number;
    rides: MyRide[];
  };
}