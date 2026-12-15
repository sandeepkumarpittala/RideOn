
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
let vehicle;
let ride;

const rides = () =>
    mongoose.connection.collection('rides');

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const users = () =>
    mongoose.connection.collection('users');

const getStoredRide = async () =>
    rides().findOne({
        _id: ride.ride._id,
    });

const getStoredVehicle = async () =>
    vehicles().findOne({
        _id: vehicle.vehicle._id,
    });

const cancelRide = async (payload = {}) =>
    request(app)
        .patch(`/api/rides/${ride.id}/cancel`)
        .set(authHeaders(driver.id))
        .send(payload);

const assertCancelledResponse = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride cancelled successfully',
    );

    assertNoSensitiveFields(response.body);

    const cancelledRide = response.body.data.ride;

    assert.equal(cancelledRide._id, ride.id);

    assert.equal(
        cancelledRide.status,
        'cancelled',
    );

    assert.equal(
        cancelledRide.availableSeats,
        0,
    );

    assert.equal(
        cancelledRide.totalSeats,
        1,
    );

    assert.ok(cancelledRide.cancelledAt);

    return cancelledRide;
};

describe('Ride cancellation functional API', () => {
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

        ride = await createRideFixture(
            driver.id,
            vehicle.id,
            {
                departureTime: futureDeparture(120),
            },
        );
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    it('cancels published ride with reason', async () => {
        const reason =
            'Unable to travel due to personal reasons';

        const response = await cancelRide({
            reason,
        });

        const cancelled =
            assertCancelledResponse(response);

        assert.equal(
            cancelled.cancellationReason,
            reason,
        );

        const stored = await getStoredRide();

        assert.equal(stored.status, 'cancelled');

        assert.equal(
            stored.cancellationReason,
            reason,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    it('cancels ride without optional reason', async () => {
        const response = await cancelRide({});

        const cancelled =
            assertCancelledResponse(response);

        assert.ok(
            cancelled.cancellationReason === undefined ||
            cancelled.cancellationReason === '',
        );

        const stored = await getStoredRide();

        assert.equal(stored.status, 'cancelled');

        assert.ok(
            stored.cancellationReason === undefined ||
            stored.cancellationReason === '',
        );
    });

    it('trims cancellation reason before storing', async () => {
        const response = await cancelRide({
            reason: '   Change in travel plans   ',
        });

        const cancelled =
            assertCancelledResponse(response);

        assert.equal(
            cancelled.cancellationReason,
            'Change in travel plans',
        );

        const stored = await getStoredRide();

        assert.equal(
            stored.cancellationReason,
            'Change in travel plans',
        );
    });

    it('sets available seats to zero after cancellation', async () => {
        const original = await getStoredRide();

        assert.equal(original.availableSeats, 1);

        assert.equal(original.totalSeats, 1);

        const response = await cancelRide();

        assertCancelledResponse(response);

        const stored = await getStoredRide();

        assert.equal(stored.availableSeats, 0);

        assert.equal(stored.totalSeats, 1);

        assert.equal(stored.status, 'cancelled');
    });

    it('records accurate cancellation timestamp', async () => {
        const beforeCancellation = Date.now();

        const response = await cancelRide();

        const afterCancellation = Date.now();

        const cancelled =
            assertCancelledResponse(response);

        const stored = await getStoredRide();

        assert.ok(
            stored.cancelledAt instanceof Date,
        );

        const cancellationTime =
            stored.cancelledAt.getTime();

        assert.ok(
            cancellationTime >= beforeCancellation,
        );

        assert.ok(
            cancellationTime <= afterCancellation,
        );

        assert.equal(
            cancelled.cancelledAt,
            stored.cancelledAt.toISOString(),
        );

        assert.equal(
            stored.expiredAt,
            undefined,
        );
    });

    it('preserves original ride information', async () => {
        const original = await getStoredRide();

        const response = await cancelRide({
            reason: 'Travel plan changed',
        });

        assertCancelledResponse(response);

        const stored = await getStoredRide();

        const {
            status: originalStatus,
            availableSeats: originalSeats,
            updatedAt: originalUpdatedAt,
            cancelledAt: originalCancelledAt,
            cancellationReason: originalReason,
            ...originalFields
        } = original;

        const {
            status: storedStatus,
            availableSeats: storedSeats,
            updatedAt: storedUpdatedAt,
            cancelledAt: storedCancelledAt,
            cancellationReason: storedReason,
            ...storedFields
        } = stored;

        assert.deepEqual(
            storedFields,
            originalFields,
        );

        assert.equal(storedStatus, 'cancelled');

        assert.equal(storedSeats, 0);

        assert.ok(
            storedUpdatedAt.getTime() >=
                originalUpdatedAt.getTime(),
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    it('preserves vehicle and driver information', async () => {
        const originalVehicle =
            await getStoredVehicle();

        const originalDriver =
            await users().findOne({
                _id: driver.user._id,
            });

        const response = await cancelRide();

        assertCancelledResponse(response);

        const storedVehicle =
            await getStoredVehicle();

        const storedDriver =
            await users().findOne({
                _id: driver.user._id,
            });

        assert.deepEqual(
            storedVehicle,
            originalVehicle,
        );

        assert.deepEqual(
            storedDriver,
            originalDriver,
        );
    });

    it('excludes cancelled ride from public search', async () => {
        const before = await request(app)
            .get('/api/rides');

        assertSuccessResponse(before, 200);

        assert.ok(
            before.body.data.rides.some(
                (item) => item._id === ride.id,
            ),
        );

        const cancellation = await cancelRide();

        assertCancelledResponse(cancellation);

        const after = await request(app)
            .get('/api/rides');

        assertSuccessResponse(after, 200);

        assertNoSensitiveFields(after.body);

        assert.equal(
            after.body.data.rides.some(
                (item) => item._id === ride.id,
            ),
            false,
        );

        assert.equal(
            after.body.data.pagination.totalRides,
            0,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    it('hides cancelled ride from public details', async () => {
        const before = await request(app)
            .get(`/api/rides/${ride.id}`);

        assertSuccessResponse(before, 200);

        const cancellation = await cancelRide();

        assertCancelledResponse(cancellation);

        const after = await request(app)
            .get(`/api/rides/${ride.id}`);

        assertErrorResponse(
            after,
            404,
            'Available ride not found',
        );

        assertNoSensitiveFields(after.body);

        const stored = await getStoredRide();

        assert.equal(stored.status, 'cancelled');
    });

    it('preserves cancelled ride in driver ride history', async () => {
        const reason = 'Personal emergency';

        const cancellation = await cancelRide({
            reason,
        });

        assertCancelledResponse(cancellation);

        const response = await request(app)
            .get('/api/rides/my')
            .set(authHeaders(driver.id));

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        assert.equal(response.body.data.count, 1);

        const historicalRide =
            response.body.data.rides.find(
                (item) => item._id === ride.id,
            );

        assert.ok(historicalRide);

        assert.equal(
            historicalRide.status,
            'cancelled',
        );

        assert.equal(
            historicalRide.availableSeats,
            0,
        );

        assert.equal(
            historicalRide.cancellationReason,
            reason,
        );

        assert.ok(historicalRide.cancelledAt);

        assert.equal(
            historicalRide.vehicle._id,
            vehicle.id,
        );
    });

    it('allows new ride at cancelled ride departure time', async () => {
        const original = await getStoredRide();

        const departureTime =
            original.departureTime.toISOString();

        const cancellation = await cancelRide();

        assertCancelledResponse(cancellation);

        const cancelledBefore =
            await getStoredRide();

        const payload = buildRidePayload(
            vehicle.id,
            {
                departureTime,
                price: 55,
                description: 'Replacement ride',
            },
        );

        const response = await request(app)
            .post('/api/rides')
            .set(authHeaders(driver.id))
            .send(payload);

        assertSuccessResponse(response, 201);

        assert.equal(
            response.body.message,
            'Ride published successfully',
        );

        assertNoSensitiveFields(response.body);

        const replacement = response.body.data.ride;

        assert.notEqual(replacement._id, ride.id);

        assert.equal(
            replacement.status,
            'published',
        );

        assert.equal(
            replacement.departureTime,
            departureTime,
        );

        assert.equal(
            replacement.availableSeats,
            1,
        );

        const cancelledAfter =
            await getStoredRide();

        assert.deepEqual(
            cancelledAfter,
            cancelledBefore,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        assert.equal(
            await rides().countDocuments({
                status: 'published',
            }),
            1,
        );

        assert.equal(
            await rides().countDocuments({
                status: 'cancelled',
            }),
            1,
        );
    });

    it('cancels one ride without affecting another ride', async () => {
        const secondRide =
            await createRideFixture(
                driver.id,
                vehicle.id,
                {
                    departureTime: futureDeparture(360),
                },
            );

        const originalSecondRide =
            await rides().findOne({
                _id: secondRide.ride._id,
            });

        const response = await cancelRide();

        assertCancelledResponse(response);

        const storedFirstRide =
            await getStoredRide();

        const storedSecondRide =
            await rides().findOne({
                _id: secondRide.ride._id,
            });

        assert.equal(
            storedFirstRide.status,
            'cancelled',
        );

        assert.equal(
            storedSecondRide.status,
            'published',
        );

        assert.deepEqual(
            storedSecondRide,
            originalSecondRide,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        const searchResponse = await request(app)
            .get('/api/rides');

        assertSuccessResponse(searchResponse, 200);

        assert.deepEqual(
            searchResponse.body.data.rides.map(
                (item) => item._id,
            ),
            [secondRide.id],
        );
    });
});
