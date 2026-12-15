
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
    createRideFixture,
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
let vehicle;
let baseTime;

const rides = () =>
    mongoose.connection.db.collection('rides');

const users = () =>
    mongoose.connection.db.collection('users');

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

const departure = (minutes) =>
    new Date(
        baseTime + minutes * 60 * 1000,
    ).toISOString();

const createRide = (overrides = {}) =>
    createRideFixture(
        driver.id,
        vehicle.id,
        overrides,
    );

const getRide = (id) =>
    request(app).get(`/api/rides/${id}`);

const getMyRides = (userId) =>
    request(app)
        .get('/api/rides/my')
        .set(authHeaders(userId));

const assertRideDetails = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride retrieved successfully',
    );

    assertNoSensitiveFields(response.body);

    assert.ok(response.body.data.ride);

    return response.body.data.ride;
};

const assertMyRides = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Your rides retrieved successfully',
    );

    assertNoSensitiveFields(response.body);

    const data = response.body.data;

    assert.ok(Array.isArray(data.rides));

    assert.equal(
        data.count,
        data.rides.length,
    );

    return data;
};

const assertUnavailable = (response) => {
    assertErrorResponse(
        response,
        404,
        'Available ride not found',
    );

    assertNoSensitiveFields(response.body);
};

describe('Ride details and My Rides API', () => {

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

        baseTime = Date.now();
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Public ride details functionality
    // ========================================

    test('retrieves an available ride without authentication', async () => {
        const fixture = await createRide({
            departureTime: departure(120),
            price: 45,
        });

        const before = await rides().findOne({
            _id: fixture.ride._id,
        });

        const ride = assertRideDetails(
            await getRide(fixture.id),
        );

        assert.equal(ride._id, fixture.id);

        assert.equal(
            ride.status,
            'published',
        );

        assert.equal(ride.price, 45);
        assert.equal(ride.totalSeats, 1);
        assert.equal(ride.availableSeats, 1);

        assert.equal(
            ride.departureTime,
            departure(120),
        );

        assert.equal(
            ride.origin.address,
            fixture.ride.origin.address,
        );

        assert.equal(
            ride.destination.address,
            fixture.ride.destination.address,
        );

        const after = await rides().findOne({
            _id: fixture.ride._id,
        });

        assert.deepEqual(after, before);
    });

    test('rejects invalid ride ID', async () => {
        const response = await getRide(
            'invalid-ride-id',
        );

        assertErrorResponse(
            response,
            400,
            'Invalid ride ID',
        );

        assertNoSensitiveFields(response.body);
    });

    test('returns not found for nonexistent ride', async () => {
        const missingId =
            new mongoose.Types.ObjectId()
                .toString();

        assertUnavailable(
            await getRide(missingId),
        );
    });

    // ========================================
    // Public ride visibility
    // ========================================

    test('hides rides with non-published statuses', async () => {
        const statuses = [
            'booked',
            'in_progress',
            'completed',
            'cancelled',
            'expired',
        ];

        for (
            const [index, status]
            of statuses.entries()
        ) {
            const fixture = await createRide({
                status,
                departureTime:
                    departure(120 + index * 60),
            });

            assertUnavailable(
                await getRide(fixture.id),
            );
        }

        assert.equal(
            await rides().countDocuments(),
            5,
        );
    });

    test('hides published rides with no available seats', async () => {
        const fixture = await createRide({
            status: 'published',
            availableSeats: 0,
        });

        assertUnavailable(
            await getRide(fixture.id),
        );
    });

    test('hides past published rides', async () => {
        const fixture = await createRide({
            status: 'published',
            departureTime: departure(-60),
        });

        assertUnavailable(
            await getRide(fixture.id),
        );
    });

    test('hides rides belonging to inactive drivers', async () => {
        const fixture = await createRide();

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

        assertUnavailable(
            await getRide(fixture.id),
        );
    });

    test('hides rides using inactive vehicles', async () => {
        const fixture = await createRide();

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

        assertUnavailable(
            await getRide(fixture.id),
        );
    });

    test('hides rides with inconsistent vehicle ownership', async () => {
        const otherDriver =
            await createUserFixture();

        const otherVehicle =
            await createVehicleFixture(
                otherDriver.id,
            );

        const fixture =
            await createRideFixture(
                driver.id,
                otherVehicle.id,
            );

        assertUnavailable(
            await getRide(fixture.id),
        );
    });

    // ========================================
    // Public ride privacy
    // ========================================

    test('returns only permitted public driver and vehicle information', async () => {
        const fixture = await createRide();

        const ride = assertRideDetails(
            await getRide(fixture.id),
        );

        assert.deepEqual(
            Object.keys(ride.driver).sort(),
            [
                '_id',
                'name',
            ].sort(),
        );

        assert.deepEqual(
            Object.keys(ride.vehicle).sort(),
            [
                '_id',
                'vehicleType',
                'brand',
                'modelName',
                'color',
            ].sort(),
        );

        assert.equal(
            ride.driver._id,
            driver.id,
        );

        assert.equal(
            ride.driver.name,
            driver.user.name,
        );

        assert.equal(
            ride.vehicle._id,
            vehicle.id,
        );

        assert.equal(
            ride.driver.email,
            undefined,
        );

        assert.equal(
            ride.driver.phone,
            undefined,
        );

        assert.equal(
            ride.vehicle.registrationNumber,
            undefined,
        );

        assert.equal(
            ride.vehicle.owner,
            undefined,
        );

        assert.equal(
            ride.vehicle.rideRevision,
            undefined,
        );
    });

    // ========================================
    // My Rides functionality
    // ========================================

    test('returns empty ride history for a new driver', async () => {
        const data = assertMyRides(
            await getMyRides(driver.id),
        );

        assert.equal(data.count, 0);
        assert.deepEqual(data.rides, []);
    });

    test('retrieves authenticated driver published ride', async () => {
        const fixture = await createRide();

        const data = assertMyRides(
            await getMyRides(driver.id),
        );

        assert.equal(data.count, 1);

        assert.equal(
            data.rides[0]._id,
            fixture.id,
        );

        assert.equal(
            data.rides[0].driver,
            driver.id,
        );

        assert.equal(
            data.rides[0].status,
            'published',
        );
    });

    test('includes rides across all lifecycle statuses', async () => {
        const statuses = [
            'published',
            'booked',
            'in_progress',
            'completed',
            'cancelled',
            'expired',
        ];

        const fixtures = [];

        for (
            const [index, status]
            of statuses.entries()
        ) {
            fixtures.push(
                await createRide({
                    status,
                    departureTime:
                        departure(120 + index * 60),
                }),
            );
        }

        const data = assertMyRides(
            await getMyRides(driver.id),
        );

        assert.equal(data.count, 6);

        assert.deepEqual(
            data.rides
                .map((ride) => ride.status)
                .sort(),
            [...statuses].sort(),
        );

        assert.deepEqual(
            data.rides
                .map((ride) => ride._id)
                .sort(),
            fixtures
                .map((fixture) => fixture.id)
                .sort(),
        );
    });

    test('sorts ride history by latest departure first', async () => {
        const first = await createRide({
            departureTime: departure(120),
        });

        const second = await createRide({
            departureTime: departure(360),
        });

        const third = await createRide({
            departureTime: departure(240),
        });

        const data = assertMyRides(
            await getMyRides(driver.id),
        );

        assert.deepEqual(
            data.rides.map((ride) => ride._id),
            [
                second.id,
                third.id,
                first.id,
            ],
        );
    });

    test('preserves historical rides and inactive vehicle information', async () => {
        const fixture = await createRide({
            status: 'cancelled',
            departureTime: departure(-120),
            cancellationReason:
                'Personal emergency',
        });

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

        const data = assertMyRides(
            await getMyRides(driver.id),
        );

        assert.equal(data.count, 1);

        const ride = data.rides[0];

        assert.equal(ride._id, fixture.id);
        assert.equal(ride.status, 'cancelled');

        assert.equal(
            ride.cancellationReason,
            'Personal emergency',
        );

        assert.ok(ride.cancelledAt);

        assert.equal(
            ride.vehicle.isActive,
            false,
        );

        assert.equal(
            ride.vehicle._id,
            vehicle.id,
        );
    });

    // ========================================
    // My Rides authentication
    // ========================================

    test('rejects My Rides request without authentication', async () => {
        const response = await request(app)
            .get('/api/rides/my');

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects My Rides request with invalid token', async () => {
        const response = await request(app)
            .get('/api/rides/my')
            .set(
                'Authorization',
                'Bearer invalid-token',
            );

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects My Rides request by inactive user', async () => {
        await createRide();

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

        const response = await getMyRides(
            driver.id,
        );

        assertErrorResponse(response, 403);

        assertNoSensitiveFields(response.body);
    });

    // ========================================
    // My Rides ownership and privacy
    // ========================================

    test('isolates ride history between independent drivers', async () => {
        const ownRide = await createRide();

        const otherDriver =
            await createUserFixture();

        const otherVehicle =
            await createVehicleFixture(
                otherDriver.id,
            );

        const otherRide =
            await createRideFixture(
                otherDriver.id,
                otherVehicle.id,
            );

        const firstData = assertMyRides(
            await getMyRides(driver.id),
        );

        const secondData = assertMyRides(
            await getMyRides(otherDriver.id),
        );

        assert.equal(firstData.count, 1);
        assert.equal(secondData.count, 1);

        assert.equal(
            firstData.rides[0]._id,
            ownRide.id,
        );

        assert.equal(
            secondData.rides[0]._id,
            otherRide.id,
        );

        assert.equal(
            firstData.rides[0].driver,
            driver.id,
        );

        assert.equal(
            secondData.rides[0].driver,
            otherDriver.id,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    test('returns permitted private vehicle fields without sensitive internals', async () => {
        await createRide();

        const before = await rides()
            .find({})
            .toArray();

        const data = assertMyRides(
            await getMyRides(driver.id),
        );

        assert.equal(data.count, 1);

        const ride = data.rides[0];

        assert.deepEqual(
            Object.keys(ride.vehicle).sort(),
            [
                '_id',
                'vehicleType',
                'brand',
                'modelName',
                'color',
                'registrationNumber',
                'isActive',
            ].sort(),
        );

        assert.equal(
            ride.vehicle.registrationNumber,
            vehicle.vehicle.registrationNumber,
        );

        assert.equal(
            ride.vehicle.owner,
            undefined,
        );

        assert.equal(
            ride.vehicle.rideRevision,
            undefined,
        );

        const after = await rides()
            .find({})
            .toArray();

        assert.deepEqual(after, before);
    });
});
