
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
    createRideFixture,
    buildRidePayload,
    futureDeparture,
} from '../helpers/fixtures.js';

import {
    authHeaders,
} from '../helpers/auth.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let driver;
let otherDriver;
let vehicle;
let otherVehicle;
let headers;
let departureTime;

const CONFLICT_MESSAGE =
    'A ride is already scheduled at this departure time';

const rides = () =>
    mongoose.connection.db.collection('rides');

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

const users = () =>
    mongoose.connection.db.collection('users');

const buildPayload = (overrides = {}) =>
    buildRidePayload(vehicle.id, {
        departureTime,
        ...overrides,
    });

const sendRide = (
    payload = buildPayload(),
    requestHeaders = headers,
) =>
    request(app)
        .post('/api/rides')
        .set(requestHeaders)
        .send(payload);

// Capture actual database documents.
const captureDatabaseState = async () => {
    assertTestDatabase();

    return {
        rides: await rides()
            .find({})
            .sort({ _id: 1 })
            .toArray(),

        vehicles: await vehicles()
            .find({})
            .sort({ _id: 1 })
            .toArray(),

        users: await users()
            .find({})
            .sort({ _id: 1 })
            .toArray(),
    };
};

// Verify rejected requests do not change data.
const assertRejectedRide = async (
    payload,
    expectedStatus,
    expectedMessage,
    requestHeaders = headers,
) => {
    const before = await captureDatabaseState();

    const response = await sendRide(
        payload,
        requestHeaders,
    );

    assertErrorResponse(
        response,
        expectedStatus,
        expectedMessage,
    );

    assertNoSensitiveFields(response.body);

    const after = await captureDatabaseState();

    assert.deepEqual(after, before);

    return response;
};

const assertCreatedRide = (response) => {
    assertSuccessResponse(response, 201);

    assertNoSensitiveFields(response.body);

    const ride = response.body.data.ride;

    assert.ok(ride);
    assert.ok(ride._id);

    return ride;
};

const createExistingRide = (
    status = 'published',
) =>
    createRideFixture(
        driver.id,
        vehicle.id,
        {
            status,
            departureTime,
        },
    );

describe('Ride creation security and conflicts', () => {

    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        driver = await createUserFixture();

        otherDriver = await createUserFixture();

        vehicle = await createVehicleFixture(
            driver.id,
        );

        otherVehicle = await createVehicleFixture(
            otherDriver.id,
        );

        headers = authHeaders(driver.id);

        departureTime = futureDeparture(120);
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('rejects ride creation without authentication', async () => {
        await assertRejectedRide(
            buildPayload(),
            401,
            undefined,
            {},
        );
    });

    test('rejects invalid authentication token', async () => {
        await assertRejectedRide(
            buildPayload(),
            401,
            undefined,
            {
                Authorization:
                    'Bearer invalid-token',
            },
        );
    });

    test('rejects ride creation by inactive driver', async () => {
        await users().updateOne(
            {
                _id: driver.user._id,
            },
            {
                $set: {
                    isActive: false,
                },
            },
        );

        await assertRejectedRide(
            buildPayload(),
            403,
        );
    });

    test('rejects nonexistent vehicle', async () => {
        const nonexistentId =
            new mongoose.Types.ObjectId()
                .toString();

        await assertRejectedRide(
            buildPayload({
                vehicle: nonexistentId,
            }),
            404,
            'Active vehicle not found',
        );
    });

    test('rejects vehicle owned by another driver', async () => {
        await assertRejectedRide(
            buildPayload({
                vehicle: otherVehicle.id,
            }),
            404,
            'Active vehicle not found',
        );
    });

    test('rejects inactive vehicle', async () => {
        await vehicles().updateOne(
            {
                _id: vehicle.vehicle._id,
            },
            {
                $set: {
                    isActive: false,
                },
            },
        );

        await assertRejectedRide(
            buildPayload(),
            404,
            'Active vehicle not found',
        );
    });

    test('rejects vehicle with invalid passenger capacity', async () => {
        assertTestDatabase();

        // Simulate an inconsistent legacy database record.
        await vehicles().updateOne(
            {
                _id: vehicle.vehicle._id,
            },
            {
                $set: {
                    passengerCapacity: 2,
                },
            },
        );

        await assertRejectedRide(
            buildPayload(),
            400,
            'Vehicle must support one passenger',
        );
    });

    test('rejects duplicate published ride departure', async () => {
        const firstResponse = await sendRide();

        assertCreatedRide(firstResponse);

        await assertRejectedRide(
            buildPayload(),
            409,
            CONFLICT_MESSAGE,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    test('rejects same driver departure using different vehicle', async () => {
        const secondVehicle =
            await createVehicleFixture(driver.id);

        const firstResponse = await sendRide();

        assertCreatedRide(firstResponse);

        await assertRejectedRide(
            buildPayload({
                vehicle: secondVehicle.id,
            }),
            409,
            CONFLICT_MESSAGE,
        );

        const storedSecondVehicle =
            await vehicles().findOne({
                _id: secondVehicle.vehicle._id,
            });

        assert.equal(
            storedSecondVehicle.rideRevision,
            0,
        );
    });

    test('rejects conflict with booked ride', async () => {
        await createExistingRide('booked');

        await assertRejectedRide(
            buildPayload(),
            409,
            CONFLICT_MESSAGE,
        );
    });

    test('rejects conflict with in-progress ride', async () => {
        await createExistingRide('in_progress');

        await assertRejectedRide(
            buildPayload(),
            409,
            CONFLICT_MESSAGE,
        );
    });

    test('allows departure reuse after cancellation', async () => {
        const existing =
            await createExistingRide('cancelled');

        const original = await rides().findOne({
            _id: existing.ride._id,
        });

        const response = await sendRide();

        const created = assertCreatedRide(response);

        assert.notEqual(created._id, existing.id);

        assert.equal(created.status, 'published');

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        assert.deepEqual(
            await rides().findOne({
                _id: existing.ride._id,
            }),
            original,
        );
    });

    test('expired status does not block departure reuse', async () => {
        // Synthetic fixture to isolate the status-based
        // conflict rule independently of expiration timing.
        const existing =
            await createExistingRide('expired');

        const original = await rides().findOne({
            _id: existing.ride._id,
        });

        const response = await sendRide();

        const created = assertCreatedRide(response);

        assert.notEqual(created._id, existing.id);

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        assert.deepEqual(
            await rides().findOne({
                _id: existing.ride._id,
            }),
            original,
        );
    });

    test('completed status does not block departure reuse', async () => {
        // Synthetic fixture to isolate the status-based
        // conflict rule independently of journey timing.
        const existing =
            await createExistingRide('completed');

        const original = await rides().findOne({
            _id: existing.ride._id,
        });

        const response = await sendRide();

        const created = assertCreatedRide(response);

        assert.notEqual(created._id, existing.id);

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        assert.deepEqual(
            await rides().findOne({
                _id: existing.ride._id,
            }),
            original,
        );
    });

    test('allows independent drivers at the same departure time', async () => {
        const firstResponse = await sendRide();

        const secondResponse = await sendRide(
            buildPayload({
                vehicle: otherVehicle.id,
            }),
            authHeaders(otherDriver.id),
        );

        const first = assertCreatedRide(
            firstResponse,
        );

        const second = assertCreatedRide(
            secondResponse,
        );

        assert.notEqual(first._id, second._id);

        assert.equal(first.driver, driver.id);

        assert.equal(
            second.driver,
            otherDriver.id,
        );

        assert.equal(
            first.departureTime,
            second.departureTime,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        const storedVehicles = await vehicles()
            .find({})
            .toArray();

        for (const stored of storedVehicles) {
            assert.equal(
                stored.rideRevision,
                1,
            );
        }
    });

    test('rolls back vehicle revision when ride insertion fails', async () => {
        assertTestDatabase();

        const { default: Ride } =
            await import(
                '../../dist/models/ride.model.js'
            );

        const originalCreate = Ride.create;

        let insertionAttempted = false;
        let revisionInsideTransaction;

        Ride.create = async function (
            documents,
            options,
        ) {
            insertionAttempted = true;

            assert.ok(
                options?.session?.inTransaction(),
            );

            const storedVehicle =
                await vehicles().findOne(
                    {
                        _id: vehicle.vehicle._id,
                    },
                    {
                        session: options.session,
                    },
                );

            revisionInsideTransaction =
                storedVehicle.rideRevision;

            throw new Error(
                'Simulated ride insertion failure',
            );
        };

        try {
            await assertRejectedRide(
                buildPayload(),
                500,
                'Internal server error',
            );

            assert.equal(
                insertionAttempted,
                true,
            );

            assert.equal(
                revisionInsideTransaction,
                1,
            );

            const storedVehicle =
                await vehicles().findOne({
                    _id: vehicle.vehicle._id,
                });

            assert.equal(
                storedVehicle.rideRevision,
                0,
            );

            assert.equal(
                await rides().countDocuments(),
                0,
            );
        } finally {
            // Always restore the original model method.
            Ride.create = originalCreate;
        }
    });
});
