import {
  describe,
  test,
  before,
  after,
} from 'node:test';

import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

import {
  startTestDatabase,
  stopTestDatabase,
  assertTestDatabase,
} from '../setup/database.js';

let app;
let db;

const rideIds = {};

const pickup = {
  latitude: 17.40,
  longitude: 78.42,
};

const destination = {
  latitude: 17.40,
  longitude: 78.48,
};

const travelDate = new Date(
  Date.now() + 330 * 60 * 1000 + 86400000,
).toISOString().slice(0, 10);

const departureTime = new Date(
  `${travelDate}T10:00:00+05:30`,
);

const searchPayload = {
  pickup,
  destination,
  date: travelDate,
  maxDistanceMeters: 1000,
  limit: 20,
};

// ========================================
// Geographic fixtures
// ========================================

function createRoute(
  latitude = 17.40,
  reverse = false,
) {
  const coordinates = [
    [78.40, latitude],
    [78.45, latitude],
    [78.50, latitude],
  ];

  return {
    type: 'LineString',

    coordinates: reverse
      ? coordinates.reverse()
      : coordinates,
  };
}

function createLocation(address, coordinates) {
  return {
    address,

    latitude: coordinates[1],

    longitude: coordinates[0],

    point: {
      type: 'Point',
      coordinates,
    },
  };
}

// ========================================
// Database fixtures
// ========================================

async function insertRide(name, options = {}) {
  assertTestDatabase();

  const driverId =
    new mongoose.Types.ObjectId();

  const vehicleId =
    new mongoose.Types.ObjectId();

  const rideId =
    new mongoose.Types.ObjectId();

  const now = new Date();

  await db.collection('users').insertOne({
    _id: driverId,

    name: `${name} Driver`,

    email: `${name}@example.com`,

    password: 'test-placeholder-not-a-real-password',

    phone: '9876543210',

    role: 'user',

    isActive: options.driverActive ?? true,

    createdAt: now,
    updatedAt: now,
  });

  await db.collection('vehicles').insertOne({
    _id: vehicleId,

    owner: driverId,

    vehicleType: 'motorcycle',

    brand: 'Honda',

    modelName: 'Shine',

    color: 'Black',

    registrationNumber:
      `TEST-${rideId.toString().slice(-8)}`,

    passengerCapacity: 1,

    isActive: options.vehicleActive ?? true,

    createdAt: now,
    updatedAt: now,
  });

  const geometry = createRoute(
    options.latitude ?? 17.40,
    options.reverse ?? false,
  );

  const coordinates = geometry.coordinates;

  const ride = {
    _id: rideId,

    driver: driverId,
    vehicle: vehicleId,

    origin: createLocation(
      'Driver pickup location',
      coordinates[0],
    ),

    destination: createLocation(
      'Driver destination location',
      coordinates.at(-1),
    ),

    departureTime:
      options.departureTime ?? departureTime,

    price: 60,

    totalSeats: 1,

    availableSeats:
      options.availableSeats ?? 1,

    status:
      options.status ?? 'published',

    description: `Smart search fixture: ${name}`,

    createdAt: now,
    updatedAt: now,
  };

  if (!options.addressOnly) {
    ride.routeGeometry = geometry;
    ride.routeDistanceMeters = 10600;
    ride.routeDurationSeconds = 1800;
  } else {
    ride.origin = {
      address: 'Address-only pickup',
    };

    ride.destination = {
      address: 'Address-only destination',
    };
  }

  await db.collection('rides').insertOne(ride);

  rideIds[name] = rideId.toString();
}

// ========================================
// API helper
// ========================================

function smartSearch(overrides = {}) {
  return request(app)
    .post('/api/rides/smart-search')
    .send({
      ...searchPayload,
      ...overrides,
    });
}

// ========================================
// Integration test suite
// ========================================

describe('Smart ride search API', () => {
  before(async () => {
    db = await startTestDatabase();

    assertTestDatabase();

    process.env.ROUTING_ENABLED = 'false';
    process.env.GEOCODING_ENABLED = 'false';

    const appModule = await import(
      '../../dist/app.js'
    );

    app = appModule.default;

    const indexes = await db
      .collection('rides')
      .indexes();

    assert.ok(
      indexes.some(
        index =>
          index.key.routeGeometry === '2dsphere',
      ),
      'Route geographic index must exist',
    );

    // Suitable rides
    await insertRide('weak', {
      latitude: 17.406,
    });

    await insertRide('perfect');

    await insertRide('nearby', {
      latitude: 17.402,
    });

    // Unsuitable rides
    await insertRide('reverse', {
      reverse: true,
    });

    await insertRide('distant', {
      latitude: 17.45,
    });

    await insertRide('address-only', {
      addressOnly: true,
    });

    await insertRide('cancelled', {
      status: 'cancelled',
    });

    await insertRide('booked', {
      status: 'booked',
      availableSeats: 0,
    });

    await insertRide('unavailable', {
      availableSeats: 0,
    });

    await insertRide('inactive-driver', {
      driverActive: false,
    });

    await insertRide('inactive-vehicle', {
      vehicleActive: false,
    });

    await insertRide('wrong-date', {
      departureTime: new Date(
        departureTime.getTime() + 86400000,
      ),
    });

    await insertRide('past-departure', {
      departureTime: new Date(
        Date.now() - 3600000,
      ),
    });
  });

  after(async () => {
    await stopTestDatabase();
  });

  // ======================================
  // Actual geographic matching
  // ======================================

  test('Returns only suitable rides in ranked order', async () => {
    const response = await smartSearch();

    assert.equal(
      response.status,
      200,
      JSON.stringify(response.body),
    );

    assert.equal(response.body.success, true);

    const { rides, summary } =
      response.body.data;

    assert.deepEqual(
      rides.map(ride => ride._id),
      [
        rideIds.perfect,
        rideIds.nearby,
        rideIds.weak,
      ],
    );

    assert.equal(summary.totalMatches, 3);
    assert.equal(summary.returnedMatches, 3);

    assert.equal(
      summary.candidateLimitReached,
      false,
    );

    assert.ok(
      Math.abs(rides[0].match.score - 100) < 0.001,
    );

    assert.ok(
      rides[0].match.score > rides[1].match.score,
    );

    assert.ok(
      rides[1].match.score > rides[2].match.score,
    );

    for (const ride of rides) {
      assert.equal(
        ride.match.sameDirection,
        true,
      );

      assert.ok(
        ride.match.pickupDistanceMeters <= 1000,
      );

      assert.ok(
        ride.match.destinationDistanceMeters <= 1000,
      );

      assert.ok(
        ride.match.destinationAlongRouteMeters >
        ride.match.pickupAlongRouteMeters,
      );
    }
  });

  // ======================================
  // Custom search radius
  // ======================================

  test('Respects a smaller matching radius', async () => {
    const response = await smartSearch({
      maxDistanceMeters: 300,
    });

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.body.data.rides.map(
        ride => ride._id,
      ),
      [
        rideIds.perfect,
        rideIds.nearby,
      ],
    );
  });

  // ======================================
  // Result limit
  // ======================================

  test('Applies result limit after ranking', async () => {
    const response = await smartSearch({
      limit: 1,
    });

    assert.equal(response.status, 200);

    const { rides, summary } =
      response.body.data;

    assert.equal(rides.length, 1);

    assert.equal(
      rides[0]._id,
      rideIds.perfect,
    );

    assert.equal(summary.totalMatches, 3);
    assert.equal(summary.returnedMatches, 1);
  });

  // ======================================
  // Privacy
  // ======================================

  test('Does not expose private or internal fields', async () => {
    const response = await smartSearch();

    assert.equal(response.status, 200);

    assert.ok(
      response.body.data.rides.length > 0,
    );

    for (const ride of response.body.data.rides) {
      assert.deepEqual(
        Object.keys(ride.driver).sort(),
        ['_id', 'name'],
      );

      assert.deepEqual(
        Object.keys(ride.vehicle).sort(),
        [
          '_id',
          'brand',
          'color',
          'modelName',
          'vehicleType',
        ],
      );

      assert.equal(
        ride.routeGeometry,
        undefined,
      );

      assert.equal(
        ride.candidateDistanceMeters,
        undefined,
      );

      assert.equal(ride.rideId, undefined);
    }

    assert.match(
      response.headers['cache-control'],
      /no-store/,
    );
  });

  // ======================================
  // Empty results
  // ======================================

  test('Returns HTTP 200 when no rides match', async () => {
    const response = await smartSearch({
      pickup: {
        latitude: 19.07,
        longitude: 72.87,
      },

      destination: {
        latitude: 19.10,
        longitude: 72.90,
      },
    });

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.body.data.rides,
      [],
    );

    assert.equal(
      response.body.data.summary.totalMatches,
      0,
    );
  });

  // ======================================
  // Invalid requests
  // ======================================

  test('Rejects invalid passenger coordinates', async () => {
    const response = await smartSearch({
      pickup: {
        latitude: 100,
        longitude: 78.42,
      },
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  test('Rejects identical pickup and destination', async () => {
    const response = await smartSearch({
      destination: pickup,
    });

    assert.equal(response.status, 400);
  });

  test('Rejects past travel dates', async () => {
    const response = await smartSearch({
      date: '2000-01-01',
    });

    assert.equal(response.status, 400);
  });

  test('Rejects unexpected request fields', async () => {
    const response = await smartSearch({
      role: 'admin',
    });

    assert.equal(response.status, 400);
  });

  // ======================================
  // Rate limiting
  // Keep this test last.
  // ======================================

  test('Enforces the dedicated smart search rate limit', async () => {
    // Previous tests used nine requests.
    // The tenth request should be accepted.

    const accepted = await smartSearch();

    assert.equal(accepted.status, 200);

    // The eleventh request should be rejected.

    const blocked = await smartSearch();

    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.success, false);

    assert.match(
      blocked.body.message,
      /Too many smart search requests/i,
    );
  });
});