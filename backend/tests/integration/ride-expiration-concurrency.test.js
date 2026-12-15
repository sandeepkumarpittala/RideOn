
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
    assertTestDatabase,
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
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let expireOverdueRides;
let driver;
let vehicle;
let ride;

const rides = () =>
    mongoose.connection.collection('rides');

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const users = () =>
    mongoose.connection.collection('users');

const getRide = async (fixture) => {
    assertTestDatabase();

    return rides().findOne({
        _id: fixture.ride._id,
    });
};

const getVehicle = async () => {
    assertTestDatabase();

    return vehicles().findOne({
        _id: vehicle.vehicle._id,
    });
};

const getUsers = async () => {
    assertTestDatabase();

    return users()
        .find({})
        .sort({ _id: 1 })
        .toArray();
};

const createRide = async (overrides = {}) => {
    return createRideFixture(
        driver.id,
        vehicle.id,
        overrides,
    );
};

const expire = async () => {
    assertTestDatabase();

    const result = await expireOverdueRides();

    assert.ok(
        result.checkedAt instanceof Date,
    );

    assert.ok(
        Number.isSafeInteger(result.matchedCount),
    );

    assert.ok(
        Number.isSafeInteger(result.modifiedCount),
    );

    assert.ok(result.matchedCount >= 0);
    assert.ok(result.modifiedCount >= 0);

    assert.ok(
        result.modifiedCount <=
        result.matchedCount,
    );

    return result;
};

const runConcurrentExpiration = async (
    workerCount,
    expectedModifications,
) => {
    const results = await Promise.all(
        Array.from(
            { length: workerCount },
            () => expire(),
        ),
    );

    const totalModified = results.reduce(
        (total, result) =>
            total + result.modifiedCount,
        0,
    );

    assert.equal(
        totalModified,
        expectedModifications,
    );

    return results;
};

const assertExpired = async (
    fixture,
    original,
    results,
) => {
    const stored = await getRide(fixture);

    assert.ok(stored);

    assert.equal(
        stored.status,
        'expired',
    );

    assert.equal(
        stored.availableSeats,
        0,
    );

    assert.equal(
        stored.totalSeats,
        1,
    );

    assert.ok(
        stored.expiredAt instanceof Date,
    );

    assert.ok(
        stored.expiredAt.getTime() >=
        original.departureTime.getTime(),
    );

    assert.ok(
        results.some(
            (result) =>
                result.modifiedCount > 0 &&
                result.checkedAt.getTime() ===
                stored.expiredAt.getTime(),
        ),
        'Expiration timestamp must belong to a successful worker',
    );

    assert.deepEqual(stored, {
        ...original,

        status: 'expired',

        availableSeats: 0,

        expiredAt: stored.expiredAt,

        updatedAt: stored.updatedAt,
    });

    return stored;
};

const assertRejected = (
    response,
    expectedMessages,
) => {
    assertErrorResponse(response, 409);

    assert.ok(
        expectedMessages.includes(
            response.body.message,
        ),

        `Unexpected message: ${
            response.body.message
        }`,
    );

    assertNoSensitiveFields(response.body);
};

describe('Concurrent ride expiration service', () => {
    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;

        ({
            expireOverdueRides,
        } = await import(
            '../../dist/services/ride-expiration.service.js'
        ));

        assert.equal(
            typeof expireOverdueRides,
            'function',
        );
    });

    beforeEach(async () => {
        await clearTestDatabase();

        driver = await createUserFixture();

        vehicle = await createVehicleFixture(
            driver.id,
        );

        ride = await createRide({
            departureTime: futureDeparture(-60),
            price: 40,
        });
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Test 1: Two concurrent workers
    // ========================================

    it('expires an overdue ride only once during two concurrent executions', async () => {
        const original = await getRide(ride);

        const originalVehicle =
            await getVehicle();

        const results =
            await runConcurrentExpiration(2, 1);

        assert.deepEqual(
            results
                .map((result) => result.modifiedCount)
                .sort((a, b) => a - b),

            [0, 1],
        );

        await assertExpired(
            ride,
            original,
            results,
        );

        assert.deepEqual(
            await getVehicle(),
            originalVehicle,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    // ========================================
    // Test 2: Five concurrent workers
    // ========================================

    it('prevents duplicate expiration during five concurrent executions', async () => {
        const original = await getRide(ride);

        const originalVehicle =
            await getVehicle();

        const originalUsers =
            await getUsers();

        const results =
            await runConcurrentExpiration(5, 1);

        assert.deepEqual(
            results
                .map((result) => result.modifiedCount)
                .sort((a, b) => a - b),

            [0, 0, 0, 0, 1],
        );

        await assertExpired(
            ride,
            original,
            results,
        );

        assert.deepEqual(
            await getVehicle(),
            originalVehicle,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    // ========================================
    // Test 3: Multiple overdue rides
    // ========================================

    it('expires all eligible rides exactly once across concurrent workers', async () => {
        const fixtures = [ride];

        for (let index = 1; index <= 9; index++) {
            fixtures.push(
                await createRide({
                    departureTime:
                        futureDeparture(
                            -60 - index * 10,
                        ),
                }),
            );
        }

        const originals = await Promise.all(
            fixtures.map(getRide),
        );

        const originalVehicle =
            await getVehicle();

        const results =
            await runConcurrentExpiration(
                5,
                fixtures.length,
            );

        for (
            let index = 0;
            index < fixtures.length;
            index++
        ) {
            await assertExpired(
                fixtures[index],
                originals[index],
                results,
            );
        }

        assert.equal(
            await rides().countDocuments({
                status: 'expired',
                availableSeats: 0,
            }),
            10,
        );

        assert.equal(
            await rides().countDocuments(),
            10,
        );

        assert.deepEqual(
            await getVehicle(),
            originalVehicle,
        );
    });

    // ========================================
    // Test 4: Repeated expiration
    // ========================================

    it('preserves expiration history during repeated concurrent executions', async () => {
        const original = await getRide(ride);

        const first = await expire();

        assert.equal(first.matchedCount, 1);
        assert.equal(first.modifiedCount, 1);

        const expired = await assertExpired(
            ride,
            original,
            [first],
        );

        const repeated =
            await runConcurrentExpiration(5, 0);

        for (const result of repeated) {
            assert.equal(result.matchedCount, 0);
            assert.equal(result.modifiedCount, 0);
        }

        assert.deepEqual(
            await getRide(ride),
            expired,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    // ========================================
    // Test 5: Mixed lifecycle states
    // ========================================

    it('preserves ineligible rides during concurrent expiration', async () => {
        const original = await getRide(ride);

        const protectedRides = [];

        const statuses = [
            'booked',
            'in_progress',
            'completed',
            'cancelled',
            'expired',
        ];

        for (
            let index = 0;
            index < statuses.length;
            index++
        ) {
            protectedRides.push(
                await createRide({
                    status: statuses[index],

                    departureTime:
                        futureDeparture(
                            -180 - index * 10,
                        ),
                }),
            );
        }

        // Future published ride.

        protectedRides.push(
            await createRide({
                departureTime:
                    futureDeparture(180),
            }),
        );

        // Published ride without an available seat.

        protectedRides.push(
            await createRide({
                departureTime:
                    futureDeparture(-300),

                availableSeats: 0,
            }),
        );

        const protectedOriginals =
            await Promise.all(
                protectedRides.map(getRide),
            );

        const originalVehicle =
            await getVehicle();

        const originalUsers =
            await getUsers();

        const results =
            await runConcurrentExpiration(5, 1);

        await assertExpired(
            ride,
            original,
            results,
        );

        for (
            let index = 0;
            index < protectedRides.length;
            index++
        ) {
            assert.deepEqual(
                await getRide(
                    protectedRides[index],
                ),

                protectedOriginals[index],
            );
        }

        assert.deepEqual(
            await getVehicle(),
            originalVehicle,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await rides().countDocuments(),
            8,
        );
    });

    // ========================================
    // Test 6: Expiration versus retrieval
    // ========================================

    it('keeps overdue rides hidden during concurrent expiration and public retrieval', async () => {
        const original = await getRide(ride);

        const futureRide = await createRide({
            departureTime:
                futureDeparture(240),
        });

        const originalFuture =
            await getRide(futureRide);

        const beforeExpiration =
            await request(app)
                .get(`/api/rides/${ride.id}`);

        assertErrorResponse(
            beforeExpiration,
            404,
            'Available ride not found',
        );

        assertNoSensitiveFields(
            beforeExpiration.body,
        );

        const [
            results,
            searchResponse,
            detailsResponse,
        ] = await Promise.all([
            runConcurrentExpiration(3, 1),

            request(app)
                .get('/api/rides'),

            request(app)
                .get(`/api/rides/${ride.id}`),
        ]);

        assertSuccessResponse(
            searchResponse,
            200,
        );

        assert.equal(
            searchResponse.body.message,
            'Rides retrieved successfully',
        );

        assertNoSensitiveFields(
            searchResponse.body,
        );

        const visibleRides =
            searchResponse.body.data.rides;

        assert.deepEqual(
            visibleRides.map(
                (document) => document._id,
            ),

            [futureRide.id],
        );

        assert.equal(
            searchResponse.body.data.pagination
                .totalRides,
            1,
        );

        assertErrorResponse(
            detailsResponse,
            404,
            'Available ride not found',
        );

        assertNoSensitiveFields(
            detailsResponse.body,
        );

        const expired = await assertExpired(
            ride,
            original,
            results,
        );

        const historyResponse =
            await request(app)
                .get('/api/rides/my')
                .set(authHeaders(driver.id));

        assertSuccessResponse(
            historyResponse,
            200,
        );

        assertNoSensitiveFields(
            historyResponse.body,
        );

        assert.equal(
            historyResponse.body.data.count,
            2,
        );

        const historicalRide =
            historyResponse.body.data.rides.find(
                (document) =>
                    document._id === ride.id,
            );

        assert.ok(historicalRide);

        assert.equal(
            historicalRide.status,
            'expired',
        );

        assert.equal(
            historicalRide.expiredAt,
            expired.expiredAt.toISOString(),
        );

        assert.deepEqual(
            await getRide(futureRide),
            originalFuture,
        );
    });

    // ========================================
    // Test 7: Expiration versus update
    // ========================================

    it('rejects updates to overdue rides during concurrent expiration', async () => {
        const original = await getRide(ride);

        const originalVehicle =
            await getVehicle();

        const originalUsers =
            await getUsers();

        const [
            results,
            updateResponse,
        ] = await Promise.all([
            runConcurrentExpiration(3, 1),

            request(app)
                .patch(`/api/rides/${ride.id}`)
                .set(authHeaders(driver.id))
                .send({
                    price: 95,

                    departureTime:
                        futureDeparture(360),
                }),
        ]);

        assertRejected(
            updateResponse,
            [
                'Past rides cannot be updated',

                'Only published and unbooked rides can be updated',

                'Ride has changed or is no longer available for updates. Please refresh and try again.',
            ],
        );

        await assertExpired(
            ride,
            original,
            results,
        );

        assert.deepEqual(
            await getVehicle(),
            originalVehicle,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    // ========================================
    // Test 8: Expiration versus cancellation
    // ========================================

    it('rejects cancellation of overdue rides during concurrent expiration', async () => {
        const original = await getRide(ride);

        const originalVehicle =
            await getVehicle();

        const originalUsers =
            await getUsers();

        const [
            results,
            cancellationResponse,
        ] = await Promise.all([
            runConcurrentExpiration(3, 1),

            request(app)
                .patch(
                    `/api/rides/${ride.id}/cancel`,
                )
                .set(authHeaders(driver.id))
                .send({
                    reason:
                        'Attempt to cancel overdue ride',
                }),
        ]);

        assertRejected(
            cancellationResponse,
            [
                'Past rides cannot be cancelled',

                'Only published and unbooked rides can be cancelled',

                'Ride has changed or is no longer available for cancellation. Please refresh and try again.',
            ],
        );

        const expired = await assertExpired(
            ride,
            original,
            results,
        );

        assert.equal(
            expired.cancelledAt,
            undefined,
        );

        assert.equal(
            expired.cancellationReason,
            undefined,
        );

        assert.deepEqual(
            await getVehicle(),
            originalVehicle,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });
});
