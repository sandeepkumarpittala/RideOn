import api from './api';

import type {
  CreateBookingRequest,
  CreateBookingResponse,
  BookingDetailsResponse,
  BookingsResponse,
  CancelBookingRequest,
  CancelBookingResponse,
  JourneyActionResponse,
} from '../types/booking.types';

// Create a new booking
export async function createBooking(
  payload: CreateBookingRequest,
  token: string,
): Promise<CreateBookingResponse> {
  const response = await api.post<CreateBookingResponse>(
    '/bookings',
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Retrieve passenger booking history
export async function getMyBookings(
  token: string,
): Promise<BookingsResponse> {
  const response = await api.get<BookingsResponse>(
    '/bookings/my',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Retrieve bookings received by the driver
export async function getDriverBookings(
  token: string,
): Promise<BookingsResponse> {
  const response = await api.get<BookingsResponse>(
    '/bookings/driver',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Retrieve a single booking
export async function getBookingById(
  bookingId: string,
  token: string,
): Promise<BookingDetailsResponse> {
  const response = await api.get<BookingDetailsResponse>(
    `/bookings/${bookingId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Cancel a confirmed booking
export async function cancelBooking(
  bookingId: string,
  payload: CancelBookingRequest,
  token: string,
): Promise<CancelBookingResponse> {
  const response = await api.patch<CancelBookingResponse>(
    `/bookings/${bookingId}/cancel`,
    payload,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Start a confirmed journey
export async function startJourney(
  bookingId: string,
  token: string,
): Promise<JourneyActionResponse> {
  const response = await api.patch<JourneyActionResponse>(
    `/bookings/${bookingId}/start`,
    {},
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

// Complete an in-progress journey
export async function completeJourney(
  bookingId: string,
  token: string,
): Promise<JourneyActionResponse> {
  const response = await api.patch<JourneyActionResponse>(
    `/bookings/${bookingId}/complete`,
    {},
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}