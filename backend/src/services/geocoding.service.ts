import { z } from 'zod';

export interface GeocodedLocation {
  address: string;
  latitude: number;
  longitude: number;
}

interface CacheEntry {
  locations: GeocodedLocation[];
  expiresAt: number;
}

interface ProviderConfig {
  baseUrl: URL;
  userAgent: string;
}

const REQUEST_TIMEOUT_MS = 5_000;
const REQUEST_INTERVAL_MS = 1_100;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const MAX_PENDING_REQUESTS = 5;

const cache = new Map<string, CacheEntry>();

const pendingRequests = new Map<
  string,
  Promise<GeocodedLocation[]>
>();

let requestQueue: Promise<void> = Promise.resolve();

let lastRequestStartedAt = 0;

let providerBlockedUntil = 0;

// Safe service errors
export class GeocodingError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);

    this.name = 'GeocodingError';
  }
}

// Validate external provider responses
const providerLocationSchema = z.object({
  display_name: z.string().trim().min(1).max(1000),

  lat: z.string().trim().min(1).transform(Number)
    .pipe(z.number().min(-90).max(90)),

  lon: z.string().trim().min(1).transform(Number)
    .pipe(z.number().min(-180).max(180)),
});

type ProviderLocation = z.infer<
  typeof providerLocationSchema
>;

// Read configuration when a request is made
function getProviderConfig(): ProviderConfig {
  if (process.env.GEOCODING_ENABLED !== 'true') {
    throw new GeocodingError(
      503,
      'Address lookup is currently unavailable. Please select a location manually.',
    );
  }

  const baseUrl = process.env.GEOCODING_BASE_URL;

  const userAgent =
    process.env.GEOCODING_USER_AGENT?.trim();

  if (!baseUrl || !userAgent) {
    throw new GeocodingError(
      503,
      'Geocoding provider is not configured.',
    );
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(baseUrl);
  } catch {
    throw new GeocodingError(
      503,
      'Geocoding provider configuration is invalid.',
    );
  }

  if (
    parsedUrl.protocol !== 'https:' ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new GeocodingError(
      503,
      'Geocoding provider configuration is invalid.',
    );
  }

  return {
    baseUrl: parsedUrl,
    userAgent,
  };
}

// Convert provider results into our own format
function normalizeLocation(
  location: ProviderLocation,
): GeocodedLocation {
  return {
    address: location.display_name,

    latitude: Number(
      location.lat.toFixed(6),
    ),

    longitude: Number(
      location.lon.toFixed(6),
    ),
  };
}

// Return valid cached results
function getCachedLocations(
  key: string,
): GeocodedLocation[] | undefined {
  const entry = cache.get(key);

  if (!entry) {
    return undefined;
  }

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);

    return undefined;
  }

  // Refresh entry order for LRU eviction
  cache.delete(key);
  cache.set(key, entry);

  return entry.locations;
}

// Store results in a bounded cache
function cacheLocations(
  key: string,
  locations: GeocodedLocation[],
): void {
  cache.delete(key);

  while (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;

    if (oldestKey === undefined) {
      break;
    }

    cache.delete(oldestKey);
  }

  cache.set(key, {
    locations,

    expiresAt:
      Date.now() + CACHE_TTL_MS,
  });
}

// Pause execution for a given duration
function delay(
  milliseconds: number,
): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

// Calculate provider cooldown
function getRetryDelay(
  retryAfter: string | null,
): number {
  if (!retryAfter) {
    return 60_000;
  }

  const seconds = Number(retryAfter);

  if (
    Number.isFinite(seconds) &&
    seconds >= 0
  ) {
    return Math.max(
      60_000,
      seconds * 1000,
    );
  }

  const retryDate = Date.parse(retryAfter);

  if (Number.isFinite(retryDate)) {
    return Math.max(
      60_000,
      retryDate - Date.now(),
    );
  }

  return 60_000;
}

// Make an external provider request
async function requestProvider(
  config: ProviderConfig,
  endpoint: 'search' | 'reverse',
  parameters: Record<string, string>,
): Promise<unknown> {
  if (Date.now() < providerBlockedUntil) {
    throw new GeocodingError(
      503,
      'Address lookup is temporarily unavailable. Please try again later.',
    );
  }

  const waitTime = Math.max(
    0,

    REQUEST_INTERVAL_MS -
      (Date.now() - lastRequestStartedAt),
  );

  if (waitTime > 0) {
    await delay(waitTime);
  }

  const url = new URL(
    config.baseUrl.toString(),
  );

  url.pathname =
    `${url.pathname.replace(/\/+$/, '')}/${endpoint}`;

  url.search = new URLSearchParams({
    format: 'jsonv2',
    ...parameters,
  }).toString();

  lastRequestStartedAt = Date.now();

  try {
    const response = await fetch(url, {
      method: 'GET',

      headers: {
        Accept: 'application/json',

        'User-Agent': config.userAgent,

        'Accept-Language': 'en',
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
        Date.now() +
        getRetryDelay(
          response.headers.get('retry-after'),
        );

      throw new GeocodingError(
        503,
        'Address lookup is temporarily unavailable. Please try again later.',
      );
    }

    if (response.status === 403) {
      providerBlockedUntil =
        Date.now() + 60 * 60 * 1000;

      throw new GeocodingError(
        503,
        'Address lookup is currently unavailable.',
      );
    }

    // A reverse lookup may have no matching address.
    // Only recognize the expected provider error.
    if (endpoint === 'reverse' && response.status === 404) {
      const body: unknown = await response.json();

      const parsed = z.object({
        error: z.string(),
      }).safeParse(body);

      if (
        parsed.success &&
        parsed.data.error.trim().toLowerCase() ===
          'unable to geocode'
      ) {
        return null;
      }

      throw new GeocodingError(
        502,
        'Unable to retrieve location information.',
      );
    }

    if (!response.ok) {
      throw new GeocodingError(
        502,
        'Unable to retrieve location information.',
      );
    }

    const result: unknown =
      await response.json();

    return result;
  } catch (error) {
    if (error instanceof GeocodingError) {
      throw error;
    }

    if (
      error instanceof Error &&
      (
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
      )
    ) {
      throw new GeocodingError(
        504,
        'Address lookup timed out. Please try again.',
      );
    }

    throw new GeocodingError(
      502,
      'Unable to connect to the geocoding provider.',
    );
  }
}

// Queue external requests and prevent duplicates
async function getLocations(
  config: ProviderConfig,
  key: string,
  endpoint: 'search' | 'reverse',
  parameters: Record<string, string>,
): Promise<GeocodedLocation[]> {
  const cacheKey =
    `${config.baseUrl.toString()}:${key}`;

  const cached = getCachedLocations(cacheKey);

  if (cached !== undefined) {
    return cached;
  }

  const existingRequest =
    pendingRequests.get(cacheKey);

  if (existingRequest) {
    return existingRequest;
  }

  if (
    pendingRequests.size >=
    MAX_PENDING_REQUESTS
  ) {
    throw new GeocodingError(
      429,
      'Location search is busy. Please try again shortly.',
    );
  }

  const operation = requestQueue.then(
    async (): Promise<GeocodedLocation[]> => {
      const result = await requestProvider(
        config,
        endpoint,
        parameters,
      );

      let locations: GeocodedLocation[];

      if (endpoint === 'search') {
        const parsed = z
          .array(providerLocationSchema)
          .max(5)
          .safeParse(result);

        if (!parsed.success) {
          throw new GeocodingError(
            502,
            'Invalid response from geocoding provider.',
          );
        }

        locations = parsed.data.map(
          normalizeLocation,
        );
      } else if (result === null) {
        locations = [];
      } else {
        const parsed =
          providerLocationSchema.safeParse(
            result,
          );

        if (!parsed.success) {
          throw new GeocodingError(
            502,
            'Unable to resolve the selected location.',
          );
        }

        locations = [
          normalizeLocation(parsed.data),
        ];
      }

      cacheLocations(cacheKey, locations);

      return locations;
    },
  );

  // Keep the queue operational after failures
  requestQueue = operation.then(
    () => undefined,
    () => undefined,
  );

  pendingRequests.set(cacheKey, operation);

  try {
    return await operation;
  } finally {
    pendingRequests.delete(cacheKey);
  }
}

// Forward geocoding: address to coordinates
export async function searchLocations(
  query: string,
): Promise<GeocodedLocation[]> {
  const normalizedQuery = query
    .trim()
    .replace(/\s+/g, ' ');

  if (
    normalizedQuery.length < 3 ||
    normalizedQuery.length > 200
  ) {
    throw new GeocodingError(
      400,
      'Search address must contain 3 to 200 characters.',
    );
  }

  const config = getProviderConfig();

  return getLocations(
    config,

    `search:${normalizedQuery.toLowerCase()}`,

    'search',

    {
      q: normalizedQuery,
      countrycodes: 'in',
      limit: '5',
      addressdetails: '0',
    },
  );
}

// Reverse geocoding: coordinates to address
export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<GeocodedLocation | null> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new GeocodingError(
      400,
      'Invalid geographic coordinates.',
    );
  }

  const config = getProviderConfig();

  const lat = latitude.toFixed(6);
  const lon = longitude.toFixed(6);

  const locations = await getLocations(
    config,

    `reverse:${lat}:${lon}`,

    'reverse',

    {
      lat,
      lon,
      zoom: '16',
      addressdetails: '0',
    },
  );

  return locations[0] ?? null;
}