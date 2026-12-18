import { z } from 'zod';

import {
  createGeoPoint,
  type IGeoLineString,
} from '../models/geo.schema.js';

// ========================================
// Routing types
// ========================================

export interface RoutingCoordinates {
  latitude: number;
  longitude: number;
}

export interface RoadRoute {
  geometry: IGeoLineString;
  distanceMeters: number;
  durationSeconds: number;
}

// ========================================
// Routing error
// ========================================

export class RoutingError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);

    this.name = 'RoutingError';
  }
}

// ========================================
// Provider response validation
// ========================================

const coordinateSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const routeGeometrySchema = z.object({
  type: z.literal('LineString'),

  coordinates: z
    .array(coordinateSchema)
    .min(2)
    .max(10000)
    .refine(
      (coordinates) =>
        coordinates.some(
          (point, index) =>
            index > 0 &&
            (
              point[0] !== coordinates[0][0] ||
              point[1] !== coordinates[0][1]
            ),
        ),
      {
        message: 'Route must contain distinct points',
      },
    ),
});

const providerRouteSchema = z.object({
  geometry: routeGeometrySchema,

  distance: z.number().positive(),

  duration: z.number().positive(),
});

const providerResponseSchema = z.object({
  code: z.literal('Ok'),

  routes: z
    .array(providerRouteSchema)
    .min(1)
    .max(1),
});

// ========================================
// Configuration
// ========================================

function getRoutingConfig() {
  if (
    process.env.ROUTING_ENABLED !== 'true'
  ) {
    throw new RoutingError(
      503,
      'Road routing is currently unavailable.',
    );
  }

  const baseUrl =
    process.env.ROUTING_BASE_URL?.trim();

  const profile =
    process.env.ROUTING_PROFILE?.trim() ||
    'driving';

  if (!baseUrl) {
    throw new RoutingError(
      503,
      'Road routing is not configured.',
    );
  }

  let url: URL;

  try {
    url = new URL(baseUrl);
  } catch {
    throw new RoutingError(
      503,
      'Road routing configuration is invalid.',
    );
  }

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^[a-zA-Z0-9_-]+$/.test(profile)
  ) {
    throw new RoutingError(
      503,
      'Road routing configuration is invalid.',
    );
  }

  return {
    baseUrl: url.toString().replace(/\/+$/, ''),
    profile,
  };
}

// ========================================
// Request protection
// ========================================

const REQUEST_TIMEOUT_MS = 8000;

const MAX_CONCURRENT_REQUESTS = 2;

let activeRequests = 0;

let providerBlockedUntil = 0;

// ========================================
// Route generation
// ========================================

export async function generateRoadRoute(
  origin: RoutingCoordinates,
  destination: RoutingCoordinates,
): Promise<RoadRoute> {
  let originPoint;
  let destinationPoint;

  try {
    originPoint = createGeoPoint(
      origin.latitude,
      origin.longitude,
    );

    destinationPoint = createGeoPoint(
      destination.latitude,
      destination.longitude,
    );
  } catch {
    throw new RoutingError(
      400,
      'Invalid routing coordinates.',
    );
  }

  const [originLng, originLat] =
    originPoint.coordinates;

  const [destinationLng, destinationLat] =
    destinationPoint.coordinates;

  if (
    originLat === destinationLat &&
    originLng === destinationLng
  ) {
    throw new RoutingError(
      400,
      'Pickup and destination must be different.',
    );
  }

  const config = getRoutingConfig();

  if (Date.now() < providerBlockedUntil) {
    throw new RoutingError(
      503,
      'Routing is temporarily unavailable. Please try again later.',
    );
  }

  if (
    activeRequests >= MAX_CONCURRENT_REQUESTS
  ) {
    throw new RoutingError(
      503,
      'Routing service is busy. Please try again shortly.',
    );
  }

  const coordinates =
    `${originLng},${originLat};` +
    `${destinationLng},${destinationLat}`;

  const url = new URL(
    `${config.baseUrl}/route/v1/` +
    `${config.profile}/${coordinates}`,
  );

  url.searchParams.set('overview', 'full');
  url.searchParams.set('geometries', 'geojson');
  url.searchParams.set('steps', 'false');
  url.searchParams.set('alternatives', 'false');

  activeRequests++;

  try {
    const response = await fetch(url, {
      method: 'GET',

      headers: {
        Accept: 'application/json',
      },

      signal: AbortSignal.timeout(
        REQUEST_TIMEOUT_MS,
      ),

      redirect: 'error',
    });

    if (
      response.status === 429 ||
      response.status === 503
    ) {
      providerBlockedUntil =
        Date.now() + 60000;

      await response.body?.cancel();

      throw new RoutingError(
        503,
        'Routing provider is temporarily unavailable.',
      );
    }

    if (response.status === 403) {
      providerBlockedUntil =
        Date.now() + 3600000;

      await response.body?.cancel();

      throw new RoutingError(
        503,
        'Routing provider access is unavailable.',
      );
    }

    if (
      !response.ok &&
      response.status !== 400
    ) {
      await response.body?.cancel();

      throw new RoutingError(
        502,
        'Unable to retrieve a road route.',
      );
    }

    const body: unknown =
      await response.json();

    const status = z.object({
      code: z.string(),
    }).safeParse(body);

    if (
      status.success &&
      (
        status.data.code === 'NoRoute' ||
        status.data.code === 'NoSegment'
      )
    ) {
      throw new RoutingError(
        422,
        'No road route found between these locations.',
      );
    }

    if (!response.ok) {
      throw new RoutingError(
        502,
        'Unable to retrieve a road route.',
      );
    }

    const parsed =
      providerResponseSchema.safeParse(body);

    if (!parsed.success) {
      throw new RoutingError(
        502,
        'Routing provider returned invalid route information.',
      );
    }

    const route = parsed.data.routes[0];

    return {
      geometry: route.geometry,

      distanceMeters: route.distance,

      durationSeconds: route.duration,
    };

  } catch (error) {
    if (error instanceof RoutingError) {
      throw error;
    }

    if (
      error instanceof Error &&
      (
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
      )
    ) {
      throw new RoutingError(
        504,
        'Road routing request timed out.',
      );
    }

    throw new RoutingError(
      502,
      'Unable to retrieve a road route.',
    );

  } finally {
    activeRequests--;
  }
}