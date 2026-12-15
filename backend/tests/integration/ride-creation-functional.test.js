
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
} from '../setup/database.js';

import {
    createUserFixture,
    createVehicleFixture,
    buildRidePayload,
    futureDeparture,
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

const rides = () =>
    mongoose.connection.db.collection('rides');

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

const createRide = (overrides = {}) =>
    request(app)
        .post('/api/rides')
        .set(headers)
        .send(
            buildRidePayload(
                vehicle.id,
                overrides,
            ),
        );

const getStoredRide = (id) =>
    rides().findOne({
        _id: new mongoose.Types.ObjectId(id),
    });

const getStoredVehicle = () =>
    vehicles().findOne({
        _id: vehicle.vehicle._id,
    });

const assertCreatedRide = (response) => {
    assertSuccessResponse(response, 201);

    assertNoSensitiveFields(response.body);

    const ride = response.body.data.ride;

    assert.ok(ride);
    assert.ok(ride._id);

    return ride;
};

describe('Ride creation functional API', () => {

    before(async () => {
        await startTestDatabase();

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
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('creates a valid ride successfully', async () => {
        const departureTime = futureDeparture(120);

        const response = await createRide({
            departureTime,
        });

        const ride = assertCreatedRide(response);

        assert.equal(
            ride.origin.address,
            'Kukatpally, Hyderabad',
        );

        assert.equal(
            ride.destination.address,
            'HITEC City, Hyderabad',
        );

        assert.equal(ride.price, 40);

        assert.equal(
            ride.departureTime,
            departureTime,
        );

        const stored = await getStoredRide(
            ride._id,
        );

        assert.ok(stored);

        assert.equal(stored.price, 40);

        assert.equal(
            stored.departureTime.toISOString(),
            departureTime,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    test('stores correct driver and vehicle references', async () => {
        const response = await createRide();

        const ride = assertCreatedRide(response);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(
            String(stored.driver),
            driver.id,
        );

        assert.equal(
            String(stored.vehicle),
            vehicle.id,
        );

        assert.equal(
            String(ride.driver),
            driver.id,
        );

        assert.equal(
            String(ride.vehicle),
            vehicle.id,
        );
    });

    test('initializes published status and one available seat', async () => {
        const response = await createRide();

        const ride = assertCreatedRide(response);

        assert.equal(ride.status, 'published');
        assert.equal(ride.totalSeats, 1);
        assert.equal(ride.availableSeats, 1);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(stored.status, 'published');
        assert.equal(stored.totalSeats, 1);
        assert.equal(stored.availableSeats, 1);

        assert.equal(stored.cancelledAt, undefined);
        assert.equal(stored.expiredAt, undefined);

        assert.ok(stored.createdAt instanceof Date);
        assert.ok(stored.updatedAt instanceof Date);
    });

    test('creates a free ride with zero price', async () => {
        const response = await createRide({
            price: 0,
        });

        const ride = assertCreatedRide(response);

        assert.equal(ride.price, 0);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(stored.price, 0);
    });

    test('accepts maximum allowed ride price', async () => {
        const response = await createRide({
            price: 1000,
        });

        const ride = assertCreatedRide(response);

        assert.equal(ride.price, 1000);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(stored.price, 1000);
    });

    test('creates a ride without optional description', async () => {
        const payload = buildRidePayload(
            vehicle.id,
        );

        delete payload.description;

        const response = await request(app)
            .post('/api/rides')
            .set(headers)
            .send(payload);

        const ride = assertCreatedRide(response);

        const stored = await getStoredRide(
            ride._id,
        );

        assert.ok(stored);

        assert.ok(
            stored.description === undefined ||
            stored.description === '',
        );
    });

    test('creates a ride with geographical coordinates', async () => {
        const origin = {
            address: 'Kukatpally, Hyderabad',
            latitude: 17.4849,
            longitude: 78.4138,
        };

        const destination = {
            address: 'HITEC City, Hyderabad',
            latitude: 17.4435,
            longitude: 78.3772,
        };

        const response = await createRide({
            origin,
            destination,
        });

        const ride = assertCreatedRide(response);

        const stored = await getStoredRide(
            ride._id,
        );

        for (const key of Object.keys(origin)) {
            assert.equal(
                ride.origin[key],
                origin[key],
            );

            assert.equal(
                stored.origin[key],
                origin[key],
            );
        }

        for (const key of Object.keys(destination)) {
            assert.equal(
                ride.destination[key],
                destination[key],
            );

            assert.equal(
                stored.destination[key],
                destination[key],
            );
        }
    });

    test('trims pickup and destination addresses', async () => {
        const response = await createRide({
            origin: {
                address: '  Kukatpally, Hyderabad  ',
            },

            destination: {
                address: '  HITEC City, Hyderabad  ',
            },
        });

        const ride = assertCreatedRide(response);

        assert.equal(
            ride.origin.address,
            'Kukatpally, Hyderabad',
        );

        assert.equal(
            ride.destination.address,
            'HITEC City, Hyderabad',
        );

        const stored = await getStoredRide(
            ride._id,
        );

        assert.equal(
            stored.origin.address,
            ride.origin.address,
        );

        assert.equal(
            stored.destination.address,
            ride.destination.address,
        );
    });

    test('allows multiple rides at different departure times', async () => {
        const firstDeparture = futureDeparture(120);
        const secondDeparture = futureDeparture(180);

        const firstResponse = await createRide({
            departureTime: firstDeparture,
        });

        const secondResponse = await createRide({
            departureTime: secondDeparture,
        });

        const first = assertCreatedRide(
            firstResponse,
        );

        const second = assertCreatedRide(
            secondResponse,
        );

        assert.notEqual(first._id, second._id);

        assert.equal(
            first.departureTime,
            firstDeparture,
        );

        assert.equal(
            second.departureTime,
            secondDeparture,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        const storedVehicle =
            await getStoredVehicle();

        assert.equal(
            storedVehicle.rideRevision,
            2,
        );
    });

    test('increments vehicle revision after successful transaction', async () => {
        const before = await getStoredVehicle();

        assert.equal(before.rideRevision, 0);

        const response = await createRide();

        const ride = assertCreatedRide(response);

        const after = await getStoredVehicle();

        assert.equal(
            after.rideRevision,
            before.rideRevision + 1,
        );

        // All unrelated vehicle fields remain unchanged.
        assert.deepEqual(after, {
            ...before,

            rideRevision:
                before.rideRevision + 1,
        });

        assert.ok(
            await getStoredRide(ride._id),
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });
});
