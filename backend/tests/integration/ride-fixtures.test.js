
import {
    describe,
    test,
    before,
    beforeEach,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import mongoose from 'mongoose';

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

let driver;
let vehicle;

const rides = () =>
    mongoose.connection.db.collection('rides');

const createRide = (overrides = {}) =>
    createRideFixture(
        driver.id,
        vehicle.id,
        overrides,
    );

describe('Ride On reusable ride fixtures', () => {

    before(async () => {
        await startTestDatabase();
    });

    beforeEach(async () => {
        await clearTestDatabase();

        driver = await createUserFixture();

        vehicle = await createVehicleFixture(
            driver.id,
        );
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('creates a valid published ride fixture', async () => {
        const fixture = await createRide();

        assert.ok(fixture.id);

        assert.equal(
            fixture.id,
            String(fixture.ride._id),
        );

        assert.equal(
            fixture.ride.status,
            'published',
        );

        assert.equal(
            fixture.ride.totalSeats,
            1,
        );

        assert.equal(
            fixture.ride.availableSeats,
            1,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    test('stores correct driver and vehicle references', async () => {
        const fixture = await createRide();

        const stored = await rides().findOne({
            _id: fixture.ride._id,
        });

        assert.ok(stored);

        assert.equal(
            String(stored.driver),
            driver.id,
        );

        assert.equal(
            String(stored.vehicle),
            vehicle.id,
        );
    });

    test('supports custom ride payload overrides', async () => {
        const departureTime = futureDeparture(180);

        const fixture = await createRide({
            origin: {
                address: 'Ameerpet, Hyderabad',
            },

            destination: {
                address: 'Gachibowli, Hyderabad',
            },

            price: 75,

            departureTime,

            description: 'Custom fixture ride',
        });

        assert.equal(
            fixture.ride.origin.address,
            'Ameerpet, Hyderabad',
        );

        assert.equal(
            fixture.ride.destination.address,
            'Gachibowli, Hyderabad',
        );

        assert.equal(
            fixture.ride.price,
            75,
        );

        assert.equal(
            fixture.ride.departureTime.toISOString(),
            departureTime,
        );

        assert.equal(
            fixture.ride.description,
            'Custom fixture ride',
        );
    });

    test('creates a future departure by default', async () => {
        const fixture = await createRide();

        assert.ok(
            fixture.ride.departureTime.getTime() >
                Date.now(),
        );
    });

    test('creates a past published ride for visibility testing', async () => {
        const fixture = await createRide({
            departureTime: new Date(
                Date.now() - 60 * 60 * 1000,
            ).toISOString(),
        });

        assert.equal(
            fixture.ride.status,
            'published',
        );

        assert.ok(
            fixture.ride.departureTime.getTime() <
                Date.now(),
        );
    });

    test('creates a booked ride with no available seats', async () => {
        const fixture = await createRide({
            status: 'booked',
        });

        assert.equal(
            fixture.ride.status,
            'booked',
        );

        assert.equal(
            fixture.ride.availableSeats,
            0,
        );
    });

    test('creates a cancelled ride with lifecycle information', async () => {
        const fixture = await createRide({
            status: 'cancelled',
        });

        assert.equal(
            fixture.ride.status,
            'cancelled',
        );

        assert.equal(
            fixture.ride.availableSeats,
            0,
        );

        assert.ok(
            fixture.ride.cancelledAt instanceof Date,
        );

        assert.equal(
            fixture.ride.cancellationReason,
            'Automated cancellation fixture',
        );
    });

    test('creates an expired ride with lifecycle information', async () => {
        const fixture = await createRide({
            status: 'expired',

            departureTime: new Date(
                Date.now() - 60 * 60 * 1000,
            ).toISOString(),
        });

        assert.equal(
            fixture.ride.status,
            'expired',
        );

        assert.equal(
            fixture.ride.availableSeats,
            0,
        );

        assert.ok(
            fixture.ride.expiredAt instanceof Date,
        );
    });

    test('creates independent rides at different departure times', async () => {
        const first = await createRide({
            departureTime: futureDeparture(120),
        });

        const second = await createRide({
            departureTime: futureDeparture(180),
        });

        assert.notEqual(
            first.id,
            second.id,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    test('clears previous ride fixtures before each test', async () => {
        assert.equal(
            await rides().countDocuments(),
            0,
        );
    });
});
