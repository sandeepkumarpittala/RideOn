// Geographic coordinates
export interface Coordinates {
  latitude: number;
  longitude: number;
}

// Location returned by the geocoding API
export interface GeocodedLocation
  extends Coordinates {
  address: string;
}

// Forward geocoding API response
export interface LocationSearchResponse {
  success: boolean;
  message: string;

  data: {
    count: number;
    locations: GeocodedLocation[];
  };
}

// Reverse geocoding API response
export interface ReverseGeocodingResponse {
  success: boolean;
  message: string;

  data: {
    location: GeocodedLocation;
  };
}

// GeoJSON coordinate order:
// [longitude, latitude]
export type GeoCoordinates = [
  number,
  number,
];

// Geographic road geometry
export interface GeoLineString {
  type: 'LineString';
  coordinates: GeoCoordinates[];
}

// Road routing request
export interface RoadRouteRequest {
  origin: Coordinates;
  destination: Coordinates;
}

// Road route returned by the backend
export interface RoadRoute {
  geometry: GeoLineString;
  distanceMeters: number;
  durationSeconds: number;
}

// Road routing API response
export interface RoadRouteResponse {
  success: boolean;
  message: string;

  data: {
    route: RoadRoute;
  };
}