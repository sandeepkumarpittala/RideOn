import api from './api';

import type {
  Coordinates,
  LocationSearchResponse,
  ReverseGeocodingResponse,
  RoadRouteResponse,
} from '../types/location.types';

// ========================================
// Forward geocoding
// Address -> Geographic coordinates
// ========================================

export async function searchLocations(
  query: string,
  token: string,
  signal?: AbortSignal,
): Promise<LocationSearchResponse> {
  const response =
    await api.get<LocationSearchResponse>(
      '/locations/search',
      {
        params: {
          q: query.trim(),
        },

        headers: {
          Authorization: `Bearer ${token}`,
        },

        signal,
      },
    );

  return response.data;
}

// ========================================
// Reverse geocoding
// Geographic coordinates -> Address
// ========================================

export async function reverseGeocode(
  coordinates: Coordinates,
  token: string,
  signal?: AbortSignal,
): Promise<ReverseGeocodingResponse> {
  const response =
    await api.get<ReverseGeocodingResponse>(
      '/locations/reverse',
      {
        params: {
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
        },

        headers: {
          Authorization: `Bearer ${token}`,
        },

        signal,
      },
    );

  return response.data;
}

// ========================================
// Road routing
// Pickup + Destination -> Road geometry
// ========================================

export async function getRoadRoute(
  origin: Coordinates,
  destination: Coordinates,
  token: string,
  signal?: AbortSignal,
): Promise<RoadRouteResponse> {
  const response =
    await api.post<RoadRouteResponse>(
      '/locations/route',
      {
        origin: {
          latitude: origin.latitude,
          longitude: origin.longitude,
        },

        destination: {
          latitude: destination.latitude,
          longitude: destination.longitude,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },

        signal,
      },
    );

  return response.data;
}