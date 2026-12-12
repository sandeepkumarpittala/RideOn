export type VehicleType =
  | 'motorcycle'
  | 'scooter';

export interface Vehicle {
  _id: string;
  owner: string;
  vehicleType: VehicleType;
  brand: string;
  modelName: string;
  registrationNumber: string;
  color: string;
  passengerCapacity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

export interface CreateVehicleRequest {
  vehicleType: VehicleType;
  brand: string;
  modelName: string;
  registrationNumber: string;
  color: string;
  passengerCapacity: 1;
}

export type UpdateVehicleRequest =
  Partial<CreateVehicleRequest>;

export interface VehicleResponse {
  success: boolean;
  message: string;
  data: {
    vehicle: Vehicle;
  };
}

export interface VehiclesResponse {
  success: boolean;
  message: string;
  data: {
    count: number;
    vehicles: Vehicle[];
  };
}

export interface DeleteVehicleResponse {
  success: boolean;
  message: string;
}