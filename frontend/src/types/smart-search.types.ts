import type {
  Coordinates,
} from './location.types';

import type {
  PublicRide,
} from './ride.types';

// Smart search request
export interface SmartSearchRequest {
  pickup: Coordinates;
  destination: Coordinates;
  date: string;
  maxDistanceMeters?: number;
  limit?: number;
}

// Geographic matching information
export interface RideMatch {
  score: number;

  pickupDistanceMeters: number;
  destinationDistanceMeters: number;
  journeyDistanceMeters: number;

  sameDirection: boolean;

  pickupPoint: Coordinates;
  destinationPoint: Coordinates;

  pickupAlongRouteMeters: number;
  destinationAlongRouteMeters: number;
}

// Public ride with geographic matching information
export interface SmartMatchedRide
  extends PublicRide {
  match: RideMatch;
}

// Applied search settings
export interface SmartSearchSettings {
  date: string;
  maxDistanceMeters: number;
  limit: number;
  minJourneyMeters: number;
}

// Search result summary
export interface SmartSearchSummary {
  totalMatches: number;
  returnedMatches: number;
  candidateLimitReached: boolean;
}

// Smart search API response
export interface SmartSearchResponse {
  success: boolean;
  message: string;

  data: {
    rides: SmartMatchedRide[];
    search: SmartSearchSettings;
    summary: SmartSearchSummary;
  };
}