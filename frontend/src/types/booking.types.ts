import type {
  RideStatus,
  RideLocation,
  RideVehicle,
} from './ride.types';

// Booking lifecycle
export type BookingStatus =
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

// Public user information
export interface BookingUser {
  _id: string;
  name: string;
}

// Ride state returned after booking actions
export interface BookingRideState {
  _id: string;
  status: RideStatus;
  totalSeats: number;
  availableSeats: number;
}

// Populated ride information
export interface BookingRide extends BookingRideState {
  origin: RideLocation;
  destination: RideLocation;
  departureTime: string;
  vehicle: RideVehicle | null;
}

// Common booking fields
export interface BookingBase {
  _id: string;
  price: number;
  status: BookingStatus;

  cancelledBy?: string;
  cancellationReason?: string;
  cancelledAt?: string;

  startedAt?: string;
  completedAt?: string;

  createdAt: string;
  updatedAt: string;
}

// Raw booking returned by mutation endpoints
export interface Booking extends BookingBase {
  ride: string;
  passenger: string;
  driver: string;
  __v?: number;
}

// Populated booking returned by retrieval endpoints
export interface BookingDetails extends BookingBase {
  ride: BookingRide | null;
  passenger: BookingUser | null;
  driver: BookingUser | null;
}

// Create booking request
export interface CreateBookingRequest {
  ride: string;
}

// Cancel booking request
export interface CancelBookingRequest {
  reason?: string;
}

// Common API response
export interface BookingApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

// Create booking response
export type CreateBookingResponse =
  BookingApiResponse<{
    booking: Booking;
  }>;

// Single booking details response
export type BookingDetailsResponse =
  BookingApiResponse<{
    booking: BookingDetails;
  }>;

// Passenger or driver booking history
export type BookingsResponse =
  BookingApiResponse<{
    count: number;
    bookings: BookingDetails[];
  }>;

// Cancel booking response
export type CancelBookingResponse =
  BookingApiResponse<{
    booking: Booking;
    ride: BookingRideState;
    seatRestored: boolean;
  }>;

// Start or complete journey response
export type JourneyActionResponse =
  BookingApiResponse<{
    booking: Booking;
    ride: BookingRideState;
  }>;