
import {
    describe,
    it,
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
    createRideFixture,
    futureDeparture,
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
let ride;

const ridesCollection = () =>
    mongoose.connection.collection('rides');

const vehiclesCollection = () =>
    mongoose.connection.collection('vehicles');

const getStoredRide = async () =>
    ridesCollection().findOne({
        _id: ride.ride._id,
    });

const getStoredVehicle = async () =>
    vehiclesCollection().findOne({
        _id: vehicle.vehicle._id,
    });

const assertRejectedUpdate = async (
    payload,
    options = {},
) => {
    const {
        rideId = ride.id,
        message = 'Validation failed',
    } = options;

    const originalRide = await getStoredRide();

    const originalVehicle =
        await getStoredVehicle();

    const originalCount =
        await ridesCollection().countDocuments();

    const response = await request(app)
        .patch(`/api/rides/${rideId}`)
        .set(authHeaders(driver.id))
        .send(payload);

    assertErrorResponse(
        response,
        400,
        message,
    );

    assertNoSensitiveFields(response.body);

    if (message === 'Validation failed') {
        assert.ok(
            Array.isArray(response.body.errors),
        );

        assert.ok(
            response.body.errors.length > 0,
        );
    }

    const storedRide = await getStoredRide();

    const storedVehicle =
        await getStoredVehicle();

    assert.deepEqual(
        storedRide,
        originalRide,
        'Rejected update must not modify the ride',
    );

    assert.deepEqual(
        storedVehicle,
        originalVehicle,
        'Rejected update must not modify the vehicle',
    );

    assert.equal(
        await ridesCollection().countDocuments(),
        originalCount,
    );

    return response;
};

describe('Ride update validation API', () => {
    before(async () => {
        await startTestDatabase();

        const appModule = await import(
            '../../dist/app.js'
        );

        app = appModule.default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        driver = await createUserFixture();

        vehicle = await createVehicleFixture(
            driver.id,
        );

        ride = await createRideFixture(
            driver.id,
            vehicle.id,
        );
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    it('rejects invalid ride ID', async () => {
        await assertRejectedUpdate(
            { price: 75 },
            {
                rideId: 'invalid-ride-id',
                message: 'Invalid ride ID',
            },
        );
    });

    it('rejects empty ride update body', async () => {
        await assertRejectedUpdate({});
    });

    it('rejects invalid vehicle ID', async () => {
        await assertRejectedUpdate({
            vehicle: 'invalid-vehicle-id',
        });
    });

    it('rejects invalid pickup address', async () => {
        for (const address of ['', 'A', '   ']) {
            await assertRejectedUpdate({
                origin: { address },
            });
        }
    });

    it('rejects invalid destination address', async () => {
        for (const address of ['', 'A', '   ']) {
            await assertRejectedUpdate({
                destination: { address },
            });
        }
    });

    it('rejects address exceeding maximum length', async () => {
        const address = 'A'.repeat(201);

        await assertRejectedUpdate({
            origin: { address },
        });

        await assertRejectedUpdate({
            destination: { address },
        });
    });

    it('rejects identical pickup and destination', async () => {
        await assertRejectedUpdate({
            origin: {
                address: 'Ameerpet, Hyderabad',
            },
            destination: {
                address: 'Ameerpet, Hyderabad',
            },
        });
    });

    it('rejects pickup matching existing destination', async () => {
        const stored = await getStoredRide();

        await assertRejectedUpdate(
            {
                origin: {
                    address: stored.destination.address,
                },
            },
            {
                message:
                    'Pickup and destination must be different',
            },
        );
    });

    it('rejects destination matching existing pickup', async () => {
        const stored = await getStoredRide();

        await assertRejectedUpdate(
            {
                destination: {
                    address: stored.origin.address,
                },
            },
            {
                message:
                    'Pickup and destination must be different',
            },
        );
    });

    it('rejects identical normalized locations', async () => {
        await assertRejectedUpdate({
            origin: {
                address: '  Ameerpet Hyderabad  ',
            },
            destination: {
                address: 'ameerpet   hyderabad',
            },
        });
    });

    it('rejects invalid departure timestamp', async () => {
        for (const departureTime of [
            'invalid-date',
            '2026-13-45',
            'tomorrow',
        ]) {
            await assertRejectedUpdate({
                departureTime,
            });
        }
    });

    it('rejects departure time in the past', async () => {
        await assertRejectedUpdate({
            departureTime: futureDeparture(-60),
        });
    });

    it('rejects negative ride price', async () => {
        await assertRejectedUpdate({
            price: -1,
        });
    });

    it('rejects price exceeding maximum amount', async () => {
        await assertRejectedUpdate({
            price: 1001,
        });
    });

    it('rejects decimal ride price', async () => {
        await assertRejectedUpdate({
            price: 49.50,
        });
    });

    it('rejects invalid geographical coordinates', async () => {
        const invalidCoordinates = [
            { latitude: 91, longitude: 78 },
            { latitude: -91, longitude: 78 },
            { latitude: 17, longitude: 181 },
            { latitude: 17, longitude: -181 },
        ];

        for (const coordinates of invalidCoordinates) {
            await assertRejectedUpdate({
                origin: {
                    address: 'Ameerpet, Hyderabad',
                    ...coordinates,
                },
            });
        }
    });

    it('rejects incomplete geographical coordinates', async () => {
        await assertRejectedUpdate({
            origin: {
                address: 'Ameerpet, Hyderabad',
                latitude: 17.4375,
            },
        });

        await assertRejectedUpdate({
            destination: {
                address: 'Gachibowli, Hyderabad',
                longitude: 78.3489,
            },
        });
    });

    it('rejects description exceeding maximum length', async () => {
        await assertRejectedUpdate({
            description: 'A'.repeat(501),
        });
    });

    it('rejects incorrect field data types', async () => {
        const invalidPayloads = [
            { price: '75' },
            { price: null },
            { description: 123 },
            { departureTime: 123456789 },
            { vehicle: 123 },
            { origin: 'Ameerpet' },
            { destination: null },
            {
                origin: {
                    address: 123,
                },
            },
            {
                origin: {
                    address: 'Ameerpet',
                    latitude: '17.43',
                    longitude: 78.44,
                },
            },
        ];

        for (const payload of invalidPayloads) {
            await assertRejectedUpdate(payload);
        }
    });

    it('rejects protected field injection', async () => {
        const protectedFields = {
            _id: new mongoose.Types.ObjectId().toString(),
            driver: new mongoose.Types.ObjectId().toString(),
            status: 'completed',
            totalSeats: 5,
            availableSeats: 0,
            cancelledAt: new Date().toISOString(),
            expiredAt: new Date().toISOString(),
            cancellationReason: 'Injected cancellation',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            __v: 99,
            rideRevision: 100,
        };

        for (const [field, value] of Object.entries(
            protectedFields,
        )) {
            await assertRejectedUpdate({
                price: 75,
                [field]: value,
            });
        }
    });
});
