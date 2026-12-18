import {
    describe,
    test,
    before,
    beforeEach,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

import {
    startTestDatabase,
    stopTestDatabase,
    clearTestDatabase,
    assertTestDatabase,
} from '../setup/database.js';

import {
    createUserFixture,
    createVehicleFixture,
    buildRidePayload,
} from '../helpers/fixtures.js';

import {
    authHeaders,
} from '../helpers/auth.js';

import {
    assertSuccessResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let driver;
let vehicle;
let headers;
let providerRequests = 0;

const originalFetch = globalThis.fetch;

const origin = {
    address: 'Banjara Hills, Hyderabad',
    latitude: 17.416631,
    longitude: 78.440876,
};

const destination = {
    address: 'Secunderabad, Hyderabad',
    latitude: 17.432917,
    longitude: 78.498684,
};

const updatedOrigin = {
    address: 'Ameerpet, Hyderabad',
    latitude: 17.4375,
    longitude: 78.4483,
};

const originalGeometry = {
    type: 'LineString',
    coordinates: [
        [78.440876, 17.416631],
        [78.46, 17.42],
        [78.498684, 17.432917],
    ],
};

const updatedGeometry = {
    type: 'LineString',
    coordinates: [
        [78.4483, 17.4375],
        [78.47, 17.435],
        [78.498684, 17.432917],
    ],
};

// ========================================
// Mock routing provider
// ========================================

function mockRoute(
    geometry = originalGeometry,
    distance = 8500,
    duration = 1500,
) {
    globalThis.fetch = async (url) => {
        providerRequests++;

        assert.equal(
            new URL(String(url)).hostname,
            'routing.example.com',
        );

        return Response.json({
            code: 'Ok',
            routes: [
                {
                    geometry,
                    distance,
                    duration,
                },
            ],
        });
    };
}

function mockProviderFailure() {
    globalThis.fetch = async () => {
        providerRequests++;

        return new Response(null, {
            status: 500,
        });
    };
}

// ========================================
// API helpers
// ========================================

const createRide = (overrides = {}) =>
    request(app)
        .post('/api/rides')
        .set(headers)
        .send(
            buildRidePayload(vehicle.id, {
                origin,
                destination,
                ...overrides,
            }),
        );

const updateRide = (id, payload) =>
    request(app)
        .patch(`/api/rides/${id}`)
        .set(headers)
        .send(payload);

const getStoredRide = async (id) => {
    assertTestDatabase();

    return mongoose.connection.db
        .collection('rides')
        .findOne({
            _id: new mongoose.Types.ObjectId(id),
        });
};

const createGeographicRide = async () => {
    const response = await createRide();

    assertSuccessResponse(response, 201);
    assertNoSensitiveFields(response.body);

    const ride = response.body.data.ride;

    assert.ok(ride._id);

    return ride;
};

// ========================================
// Route assertion helpers
// ========================================

function assertRoute(
    ride,
    geometry = originalGeometry,
    distance = 8500,
    duration = 1500,
) {
    assert.ok(ride);

    assert.deepEqual(
        ride.routeGeometry,
        geometry,
    );

    assert.equal(
        ride.routeDistanceMeters,
        distance,
    );

    assert.equal(
        ride.routeDurationSeconds,
        duration,
    );
}

function assertNoRoute(ride) {
    assert.ok(ride);

    assert.equal(
        ride.routeGeometry,
        undefined,
    );

    assert.equal(
        ride.routeDistanceMeters,
        undefined,
    );

    assert.equal(
        ride.routeDurationSeconds,
        undefined,
    );
}

// ========================================
// Integration test suite
// ========================================

describe('Ride routing persistence API', () => {

    before(async () => {
        await startTestDatabase();

        process.env.ROUTING_ENABLED = 'true';

        process.env.ROUTING_BASE_URL =
            'https://routing.example.com';

        process.env.ROUTING_PROFILE = 'driving';

        app = (
            await import('../../dist/app.js')
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        driver = await createUserFixture();

        vehicle = await createVehicleFixture(
            driver.id,
        );

        headers = authHeaders(driver.id);

        providerRequests = 0;

        mockRoute();
    });

    after(async () => {
        globalThis.fetch = originalFetch;

        delete process.env.ROUTING_ENABLED;
        delete process.env.ROUTING_BASE_URL;
        delete process.env.ROUTING_PROFILE;

        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Test 1: Route persistence
    // ========================================

    test('creates ride and stores road route', async () => {
        const ride = await createGeographicRide();

        assertRoute(ride);

        const stored = await getStoredRide(
            ride._id,
        );

        assertRoute(stored);

        assert.equal(providerRequests, 1);

        assert.deepEqual(
            stored.origin.point.coordinates,
            [
                origin.longitude,
                origin.latitude,
            ],
        );

        assert.deepEqual(
            stored.destination.point.coordinates,
            [
                destination.longitude,
                destination.latitude,
            ],
        );
    });

    // ========================================
    // Test 2: Public route retrieval
    // ========================================

    test('returns stored route through public API', async () => {
        const ride = await createGeographicRide();

        const response = await request(app)
            .get(`/api/rides/${ride._id}`);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        assertRoute(response.body.data.ride);

        // Retrieval must not call routing provider.
        assert.equal(providerRequests, 1);
    });

    // ========================================
    // Test 3: Preserve route on price update
    // ========================================

    test('preserves route when price changes', async () => {
        const ride = await createGeographicRide();

        const response = await updateRide(
            ride._id,
            { price: 75 },
        );

        assertSuccessResponse(response, 200);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(stored.price, 75);

        assertRoute(stored);

        assert.equal(providerRequests, 1);
    });

    // ========================================
    // Test 4: Regenerate route
    // ========================================

    test('regenerates route when pickup changes', async () => {
        const ride = await createGeographicRide();

        mockRoute(
            updatedGeometry,
            6500,
            1200,
        );

        const response = await updateRide(
            ride._id,
            { origin: updatedOrigin },
        );

        assertSuccessResponse(response, 200);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(
            stored.origin.address,
            updatedOrigin.address,
        );

        assert.deepEqual(
            stored.origin.point.coordinates,
            [
                updatedOrigin.longitude,
                updatedOrigin.latitude,
            ],
        );

        assertRoute(
            stored,
            updatedGeometry,
            6500,
            1200,
        );

        assert.equal(providerRequests, 2);
    });

    // ========================================
    // Test 5: Stale route invalidation
    // ========================================

    test('removes stale route when provider fails', async () => {
        const ride = await createGeographicRide();

        mockProviderFailure();

        const response = await updateRide(
            ride._id,
            { origin: updatedOrigin },
        );

        assertSuccessResponse(response, 200);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(
            stored.origin.address,
            updatedOrigin.address,
        );

        assertNoRoute(stored);

        assertNoRoute(response.body.data.ride);

        assert.equal(providerRequests, 2);
    });

    // ========================================
    // Test 6: Address-only compatibility
    // ========================================

    test('creates address-only ride without route', async () => {
        const response = await createRide({
            origin: {
                address: 'Kukatpally, Hyderabad',
            },
            destination: {
                address: 'HITEC City, Hyderabad',
            },
        });

        assertSuccessResponse(response, 201);

        const ride = response.body.data.ride;

        assertNoRoute(ride);

        const stored = await getStoredRide(
            ride._id,
        );

        assertNoRoute(stored);

        assert.equal(providerRequests, 0);
    });

    // ========================================
    // Test 7: Reject client route injection
    // ========================================

    test('rejects client-supplied route geometry', async () => {
        const response = await createRide({
            routeGeometry: originalGeometry,
            routeDistanceMeters: 1,
            routeDurationSeconds: 1,
        });

        assert.equal(response.status, 400);

        assert.equal(response.body.success, false);

        assert.equal(providerRequests, 0);

        assertTestDatabase();

        const count = await mongoose.connection.db
            .collection('rides')
            .countDocuments();

        assert.equal(count, 0);
    });
});