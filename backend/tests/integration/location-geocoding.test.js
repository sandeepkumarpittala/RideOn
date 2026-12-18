import { test, after, mock } from 'node:test';
import assert from 'node:assert/strict';

import {
  searchLocations,
  reverseGeocode,
  GeocodingError,
} from '../../dist/services/geocoding.service.js';

process.env.GEOCODING_ENABLED = 'true';
process.env.GEOCODING_BASE_URL =
  'https://geocoding.example.test';
process.env.GEOCODING_USER_AGENT =
  'RideOn-Automated-Test';

let providerCalls = 0;

const mockLocation = {
  display_name: 'Hyderabad, Telangana, India',
  lat: '17.385000',
  lon: '78.486700',
};

mock.method(
  globalThis,
  'fetch',
  async (input, options) => {
    providerCalls++;

    const url = new URL(input.toString());

    assert.equal(
      url.hostname,
      'geocoding.example.test',
    );

    assert.equal(options.redirect, 'error');

    const query = url.searchParams.get('q');

    if (query === 'Provider failure test') {
      return Response.json(
        { error: 'Simulated failure' },
        { status: 500 },
      );
    }

    if (query === 'Invalid response test') {
      return Response.json([
        {
          display_name: 'Invalid location',
          lat: '999',
          lon: '78',
        },
      ]);
    }

    if (query === 'Empty results test') {
      return Response.json([]);
    }

    if (url.pathname.endsWith('/reverse')) {
      return Response.json(mockLocation);
    }

    assert.equal(
      url.searchParams.get('countrycodes'),
      'in',
    );

    assert.equal(
      url.searchParams.get('limit'),
      '5',
    );

    return Response.json([mockLocation]);
  },
);

after(() => {
  mock.restoreAll();
});

test('Forward geocoding returns normalized coordinates', async () => {
  const locations = await searchLocations('Hyderabad');

  assert.equal(locations.length, 1);

  assert.deepEqual(locations[0], {
    address: 'Hyderabad, Telangana, India',
    latitude: 17.385,
    longitude: 78.4867,
  });
});

test('Repeated search uses cached results', async () => {
  const before = providerCalls;

  const locations = await searchLocations(
    '  HYDERABAD  ',
  );

  assert.equal(locations.length, 1);
  assert.equal(providerCalls, before);
});

test('Reverse geocoding returns an address', async () => {
  const location = await reverseGeocode(
    17.385,
    78.4867,
  );

  assert.ok(location);

  assert.equal(
    location.address,
    'Hyderabad, Telangana, India',
  );

  assert.equal(location.latitude, 17.385);
  assert.equal(location.longitude, 78.4867);
});

test('Concurrent identical searches share one provider request', async () => {
  const before = providerCalls;

  const results = await Promise.all([
    searchLocations('Secunderabad'),
    searchLocations('Secunderabad'),
    searchLocations('Secunderabad'),
  ]);

  assert.equal(providerCalls - before, 1);
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[1], results[2]);
});

test('Empty provider results return an empty array', async () => {
  const locations = await searchLocations(
    'Empty results test',
  );

  assert.deepEqual(locations, []);
});

test('Provider failure returns a safe 502 error', async () => {
  await assert.rejects(
    () => searchLocations('Provider failure test'),
    (error) => {
      assert.ok(error instanceof GeocodingError);
      assert.equal(error.statusCode, 502);
      return true;
    },
  );
});

test('Invalid provider coordinates are rejected', async () => {
  await assert.rejects(
    () => searchLocations('Invalid response test'),
    (error) => {
      assert.ok(error instanceof GeocodingError);
      assert.equal(error.statusCode, 502);
      return true;
    },
  );
});

test('Request queue recovers after provider errors', async () => {
  const locations = await searchLocations(
    'Banjara Hills',
  );

  assert.equal(locations.length, 1);
});

test('Disabled provider prevents external requests', async () => {
  const before = providerCalls;

  process.env.GEOCODING_ENABLED = 'false';

  try {
    await assert.rejects(
      () => searchLocations('Hyderabad'),
      (error) => {
        assert.ok(error instanceof GeocodingError);
        assert.equal(error.statusCode, 503);
        return true;
      },
    );

    assert.equal(providerCalls, before);
  } finally {
    process.env.GEOCODING_ENABLED = 'true';
  }
});
test('Recognized reverse no-result response returns null', async () => {
  const previousFetch = globalThis.fetch;

  globalThis.fetch = async () => {
    return Response.json(
      { error: 'Unable to geocode' },
      { status: 404 },
    );
  };

  try {
    const location = await reverseGeocode(
      0,
      0,
    );

    assert.equal(location, null);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('Unexpected provider 404 remains a 502 error', async () => {
  const previousFetch = globalThis.fetch;

  globalThis.fetch = async () => {
    return Response.json(
      { error: 'Endpoint not found' },
      { status: 404 },
    );
  };

  try {
    await assert.rejects(
      () => reverseGeocode(1, 1),

      (error) => {
        assert.ok(error instanceof GeocodingError);
        assert.equal(error.statusCode, 502);
        return true;
      },
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});