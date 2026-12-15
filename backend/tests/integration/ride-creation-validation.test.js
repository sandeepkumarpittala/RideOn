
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
} from '../helpers/fixtures.js';

import {
    authHeaders,
} from '../helpers/auth.js';

import {
    assertErrorResponse,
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

const getStoredVehicle = () =>
    vehicles().findOne({
        _id: vehicle.vehicle._id,
    });

const buildPayload = (overrides = {}) =>
    buildRidePayload(
        vehicle.id,
        overrides,
    );

const assertRejectedRide = async (payload) => {
    const before = await getStoredVehicle();

    assert.ok(before);

    assert.equal(
        await rides().countDocuments(),
        0,
    );

    const response = await request(app)
        .post('/api/rides')
        .set(headers)
        .send(payload);

    assertErrorResponse(
        response,
        400,
        'Validation failed',
    );

    assertNoSensitiveFields(response.body);

    assert.ok(
        Array.isArray(response.body.errors),
    );

    assert.ok(
        response.body.errors.length > 0,
    );

    for (const error of response.body.errors) {
        assert.equal(
            typeof error.field,
            'string',
        );

        assert.equal(
            typeof error.message,
            'string',
        );

        assert.ok(error.message.length > 0);
    }

    // No ride should be created.
    assert.equal(
        await rides().countDocuments(),
        0,
    );

    // No vehicle fields should be modified.
    assert.deepEqual(
        await getStoredVehicle(),
        before,
    );

    return response;
};

describe('Ride creation validation API', () => {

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

    test('rejects empty ride request body', async () => {
        await assertRejectedRide({});
    });

    test('rejects missing vehicle', async () => {
        const payload = buildPayload();

        delete payload.vehicle;

        await assertRejectedRide(payload);
    });

    test('rejects invalid vehicle ID', async () => {
        await assertRejectedRide(
            buildPayload({
                vehicle: 'invalid-vehicle-id',
            }),
        );
    });

    test('rejects missing pickup location', async () => {
        const payload = buildPayload();

        delete payload.origin;

        await assertRejectedRide(payload);
    });

    test('rejects missing destination', async () => {
        const payload = buildPayload();

        delete payload.destination;

        await assertRejectedRide(payload);
    });

    test('rejects empty pickup address', async () => {
        await assertRejectedRide(
            buildPayload({
                origin: {
                    address: '   ',
                },
            }),
        );
    });

    test('rejects address exceeding maximum length', async () => {
        await assertRejectedRide(
            buildPayload({
                origin: {
                    address: 'A'.repeat(201),
                },
            }),
        );
    });

    test('rejects identical pickup and destination', async () => {
        await assertRejectedRide(
            buildPayload({
                origin: {
                    address: 'Kukatpally, Hyderabad',
                },

                destination: {
                    address: 'Kukatpally, Hyderabad',
                },
            }),
        );
    });

    test('rejects identical locations with different capitalization', async () => {
        await assertRejectedRide(
            buildPayload({
                origin: {
                    address: '  KUKATPALLY, Hyderabad  ',
                },

                destination: {
                    address: 'kukatpally, hyderabad',
                },
            }),
        );
    });

    test('rejects missing departure time', async () => {
        const payload = buildPayload();

        delete payload.departureTime;

        await assertRejectedRide(payload);
    });

    test('rejects invalid departure timestamp', async () => {
        await assertRejectedRide(
            buildPayload({
                departureTime: 'not-a-valid-date',
            }),
        );
    });

    test('rejects departure time in the past', async () => {
        const pastDeparture = new Date(
            Date.now() - 60 * 60 * 1000,
        ).toISOString();

        await assertRejectedRide(
            buildPayload({
                departureTime: pastDeparture,
            }),
        );
    });

    test('rejects missing ride price', async () => {
        const payload = buildPayload();

        delete payload.price;

        await assertRejectedRide(payload);
    });

    test('rejects negative ride price', async () => {
        await assertRejectedRide(
            buildPayload({
                price: -1,
            }),
        );
    });

    test('rejects price exceeding maximum allowed amount', async () => {
        await assertRejectedRide(
            buildPayload({
                price: 1001,
            }),
        );
    });

    test('rejects decimal ride price', async () => {
        await assertRejectedRide(
            buildPayload({
                price: 40.50,
            }),
        );
    });

    test('rejects out-of-range geographical coordinates', async () => {
        const invalidCoordinates = [
            {
                latitude: 91,
                longitude: 78.4,
            },
            {
                latitude: -91,
                longitude: 78.4,
            },
            {
                latitude: 17.4,
                longitude: 181,
            },
            {
                latitude: 17.4,
                longitude: -181,
            },
        ];

        for (const coordinates of invalidCoordinates) {
            await assertRejectedRide(
                buildPayload({
                    origin: {
                        address: 'Kukatpally, Hyderabad',

                        ...coordinates,
                    },
                }),
            );
        }
    });

    test('rejects incomplete geographical coordinates', async () => {
        const incompleteLocations = [
            {
                address: 'Kukatpally, Hyderabad',
                latitude: 17.4849,
            },
            {
                address: 'Kukatpally, Hyderabad',
                longitude: 78.4138,
            },
        ];

        for (const origin of incompleteLocations) {
            await assertRejectedRide(
                buildPayload({
                    origin,
                }),
            );
        }
    });

    test('rejects description exceeding maximum length', async () => {
        await assertRejectedRide(
            buildPayload({
                description: 'A'.repeat(501),
            }),
        );
    });

    test('rejects protected field injection', async () => {
        const protectedFields = {
            driver: new mongoose.Types.ObjectId()
                .toString(),

            status: 'completed',

            totalSeats: 5,

            availableSeats: 5,

            _id: new mongoose.Types.ObjectId()
                .toString(),

            createdAt: new Date().toISOString(),

            updatedAt: new Date().toISOString(),

            cancelledAt: new Date().toISOString(),

            expiredAt: new Date().toISOString(),

            cancellationReason: 'Injected reason',
        };

        for (
            const [field, value]
            of Object.entries(protectedFields)
        ) {
            await assertRejectedRide(
                buildPayload({
                    [field]: value,
                }),
            );
        }
    });
});
