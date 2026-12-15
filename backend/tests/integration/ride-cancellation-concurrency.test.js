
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

const ALREADY_CANCELLED =
    'Ride is already cancelled';

const CANCELLATION_CONFLICT =
    'Ride has changed or is no longer available for cancellation. Please refresh and try again.';

const UPDATE_CONFLICT =
    'Ride has changed or is no longer available for updates. Please refresh and try again.';

const LIFECYCLE_CONFLICT =
    'Only published and unbooked rides can be updated';

const SCHEDULING_CONFLICT =
    'A ride is already scheduled at this departure time';

const rides = () =>
    mongoose.connection.collection('rides');

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const users = () =>
    mongoose.connection.collection('users');

const cancelRide = (
    driverId,
    rideId,
    payload = {},
) => {
    return request(app)
        .patch(`/api/rides/${rideId}/cancel`)
        .set(authHeaders(driverId))
        .send(payload);
};

const updateRide = (
    driverId,
    rideId,
    payload,
) => {
    return request(app)
        .patch(`/api/rides/${rideId}`)
        .set(authHeaders(driverId))
        .send(payload);
};

const publishRide = (
    driverId,
    vehicleId,
    overrides = {},
) => {
    return request(app)
        .post('/api/rides')
        .set(authHeaders(driverId))
        .send(
            buildRidePayload(
                vehicleId,
                overrides,
            ),
        );
};

const getRide = async (fixture) => {
    assertTestDatabase();

    return rides().findOne({
        _id: fixture.ride._id,
    });
};

const getVehicle = async (fixture) => {
    assertTestDatabase();

    return vehicles().findOne({
        _id: fixture.vehicle._id,
    });
};

const getUsers = async () => {
    assertTestDatabase();

    return users()
        .find({})
        .sort({ _id: 1 })
        .toArray();
};

const assertCancelled = (
    response,
    expectedRideId,
) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride cancelled successfully',
    );

    assertNoSensitiveFields(response.body);

    const cancelled =
        response.body.data.ride;

    assert.equal(
        cancelled._id,
        expectedRideId,
    );

    assert.equal(
        cancelled.status,
        'cancelled',
    );

    assert.equal(
        cancelled.availableSeats,
        0,
    );

    assert.equal(
        cancelled.totalSeats,
        1,
    );

    assert.ok(cancelled.cancelledAt);

    return cancelled;
};

const assertCancellationConflict = (
    response,
) => {
    assertErrorResponse(response, 409);

    assert.ok(
        [
            ALREADY_CANCELLED,
            CANCELLATION_CONFLICT,
        ].includes(response.body.message),

        `Unexpected conflict message: ${
            response.body.message
        }`,
    );

    assertNoSensitiveFields(response.body);
};

const assertSingleCancellation = (
    responses,
    expectedRideId,
) => {
    const successful = responses.filter(
        (response) => response.status === 200,
    );

    const rejected = responses.filter(
        (response) => response.status === 409,
    );

    assert.equal(
        successful.length,
        1,
        `Unexpected statuses: ${
            responses.map((r) => r.status).join(', ')
        }`,
    );

    assert.equal(
        rejected.length,
        responses.length - 1,
    );

    for (const response of rejected) {
        assertCancellationConflict(response);
    }

    return assertCancelled(
        successful[0],
        expectedRideId,
    );
};

const assertStoredCancellation = async (
    fixture,
    cancelled,
    original,
    expectedChanges = {},
) => {
    const stored = await getRide(fixture);

    assert.ok(stored);

    assert.ok(
        stored.cancelledAt instanceof Date,
    );

    assert.equal(
        stored.cancelledAt.toISOString(),
        cancelled.cancelledAt,
    );

    const expected = {
        ...original,
        ...expectedChanges,

        status: 'cancelled',

        availableSeats: 0,

        cancelledAt:
            new Date(cancelled.cancelledAt),

        updatedAt: stored.updatedAt,
    };

    if (
        cancelled.cancellationReason !==
        undefined
    ) {
        expected.cancellationReason =
            cancelled.cancellationReason;
    }

    assert.deepEqual(
        stored,
        expected,
    );

    return stored;
};

describe('Concurrent ride cancellation API', () => {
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
                departureTime:
                    futureDeparture(120),

                price: 40,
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

    // ========================================
    // Test 1: Two concurrent cancellations
    // ========================================

    it('allows only one of two concurrent cancellation requests', async () => {
        const original =
            await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const responses = await Promise.all([
            cancelRide(
                driver.id,
                ride.id,
                {
                    reason: 'Change in plans',
                },
            ),

            cancelRide(
                driver.id,
                ride.id,
                {
                    reason: 'Change in plans',
                },
            ),
        ]);

        const cancelled =
            assertSingleCancellation(
                responses,
                ride.id,
            );

        await assertStoredCancellation(
            ride,
            cancelled,
            original,
        );

        assert.deepEqual(
            await getVehicle(vehicle),
            originalVehicle,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    // ========================================
    // Test 2: Five concurrent cancellations
    // ========================================

    it('allows only one of five concurrent cancellation requests', async () => {
        const original =
            await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const originalUsers =
            await getUsers();

        const responses = await Promise.all(
            Array.from(
                { length: 5 },

                () => cancelRide(
                    driver.id,
                    ride.id,
                    {
                        reason:
                            'Unable to travel',
                    },
                ),
            ),
        );

        const cancelled =
            assertSingleCancellation(
                responses,
                ride.id,
            );

        await assertStoredCancellation(
            ride,
            cancelled,
            original,
        );

        assert.deepEqual(
            await getVehicle(vehicle),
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
    // Test 3: Different cancellation reasons
    // ========================================

    it('preserves the winning cancellation reason during concurrent requests', async () => {
        const original =
            await getRide(ride);

        const reasons = [
            'Personal emergency',
            'Change in travel plans',
            'Unable to attend',
        ];

        const responses = await Promise.all(
            reasons.map(
                (reason) => cancelRide(
                    driver.id,
                    ride.id,
                    { reason },
                ),
            ),
        );

        const cancelled =
            assertSingleCancellation(
                responses,
                ride.id,
            );

        const winningIndex =
            responses.findIndex(
                (response) =>
                    response.status === 200,
            );

        assert.equal(
            cancelled.cancellationReason,
            reasons[winningIndex],
        );

        const stored =
            await assertStoredCancellation(
                ride,
                cancelled,
                original,
            );

        assert.equal(
            stored.cancellationReason,
            reasons[winningIndex],
        );

        const repeated = await cancelRide(
            driver.id,
            ride.id,
            {
                reason:
                    'Attempt to overwrite history',
            },
        );

        assertErrorResponse(
            repeated,
            409,
            ALREADY_CANCELLED,
        );

        assertNoSensitiveFields(
            repeated.body,
        );

        assert.deepEqual(
            await getRide(ride),
            stored,
        );
    });

    // ========================================
    // Test 4: Update versus cancellation
    // ========================================

    it('maintains a consistent ride state during concurrent update and cancellation', async () => {
        const original =
            await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const originalUsers =
            await getUsers();

        const [
            updateResponse,
            cancellationResponse,
        ] = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                {
                    price: 85,
                },
            ),

            cancelRide(
                driver.id,
                ride.id,
                {
                    reason:
                        'Concurrent cancellation',
                },
            ),
        ]);

        let expectedPrice = original.price;

        let expectedRevision =
            originalVehicle.rideRevision;

        if (updateResponse.status === 200) {
            assertSuccessResponse(
                updateResponse,
                200,
            );

            assert.equal(
                updateResponse.body.message,
                'Ride updated successfully',
            );

            assertNoSensitiveFields(
                updateResponse.body,
            );

            assert.equal(
                updateResponse.body.data.ride.price,
                85,
            );

            expectedPrice = 85;

            expectedRevision += 1;
        } else {
            assertErrorResponse(
                updateResponse,
                409,
            );

            assert.ok(
                [
                    UPDATE_CONFLICT,
                    LIFECYCLE_CONFLICT,
                ].includes(
                    updateResponse.body.message,
                ),
            );

            assertNoSensitiveFields(
                updateResponse.body,
            );
        }

        let cancelled;

        if (
            cancellationResponse.status === 200
        ) {
            cancelled = assertCancelled(
                cancellationResponse,
                ride.id,
            );
        } else {
            assertCancellationConflict(
                cancellationResponse,
            );

            assert.equal(
                updateResponse.status,
                200,
            );

            const intermediate =
                await getRide(ride);

            assert.equal(
                intermediate.status,
                'published',
            );

            assert.equal(
                intermediate.price,
                85,
            );

            // A conflicting cancellation can
            // be retried against the new state.

            const retry = await cancelRide(
                driver.id,
                ride.id,
                {
                    reason:
                        'Concurrent cancellation',
                },
            );

            cancelled = assertCancelled(
                retry,
                ride.id,
            );
        }

        await assertStoredCancellation(
            ride,
            cancelled,
            original,
            {
                price: expectedPrice,
            },
        );

        assert.deepEqual(
            await getVehicle(vehicle),
            {
                ...originalVehicle,

                rideRevision:
                    expectedRevision,
            },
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
    // Test 5: Different rides, same driver
    // ========================================

    it('allows concurrent cancellation of different rides owned by the same driver', async () => {
        const secondRide =
            await createRideFixture(
                driver.id,
                vehicle.id,
                {
                    departureTime:
                        futureDeparture(240),
                },
            );

        const originalFirst =
            await getRide(ride);

        const originalSecond =
            await getRide(secondRide);

        const originalVehicle =
            await getVehicle(vehicle);

        const [
            firstResponse,
            secondResponse,
        ] = await Promise.all([
            cancelRide(
                driver.id,
                ride.id,
                {
                    reason: 'First ride cancelled',
                },
            ),

            cancelRide(
                driver.id,
                secondRide.id,
                {
                    reason: 'Second ride cancelled',
                },
            ),
        ]);

        const firstCancelled =
            assertCancelled(
                firstResponse,
                ride.id,
            );

        const secondCancelled =
            assertCancelled(
                secondResponse,
                secondRide.id,
            );

        await assertStoredCancellation(
            ride,
            firstCancelled,
            originalFirst,
        );

        await assertStoredCancellation(
            secondRide,
            secondCancelled,
            originalSecond,
        );

        assert.deepEqual(
            await getVehicle(vehicle),
            originalVehicle,
        );

        assert.equal(
            await rides().countDocuments({
                status: 'cancelled',
            }),
            2,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    // ========================================
    // Test 6: Independent drivers
    // ========================================

    it('allows independent drivers to cancel their rides concurrently', async () => {
        const secondDriver =
            await createUserFixture();

        const secondVehicle =
            await createVehicleFixture(
                secondDriver.id,
            );

        const secondRide =
            await createRideFixture(
                secondDriver.id,
                secondVehicle.id,
                {
                    departureTime:
                        futureDeparture(240),
                },
            );

        const originalFirst =
            await getRide(ride);

        const originalSecond =
            await getRide(secondRide);

        const originalFirstVehicle =
            await getVehicle(vehicle);

        const originalSecondVehicle =
            await getVehicle(secondVehicle);

        const originalUsers =
            await getUsers();

        const [
            firstResponse,
            secondResponse,
        ] = await Promise.all([
            cancelRide(
                driver.id,
                ride.id,
                {
                    reason: 'First driver cancellation',
                },
            ),

            cancelRide(
                secondDriver.id,
                secondRide.id,
                {
                    reason: 'Second driver cancellation',
                },
            ),
        ]);

        const firstCancelled =
            assertCancelled(
                firstResponse,
                ride.id,
            );

        const secondCancelled =
            assertCancelled(
                secondResponse,
                secondRide.id,
            );

        await assertStoredCancellation(
            ride,
            firstCancelled,
            originalFirst,
        );

        await assertStoredCancellation(
            secondRide,
            secondCancelled,
            originalSecond,
        );

        assert.deepEqual(
            await getVehicle(vehicle),
            originalFirstVehicle,
        );

        assert.deepEqual(
            await getVehicle(secondVehicle),
            originalSecondVehicle,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await rides().countDocuments({
                status: 'cancelled',
            }),
            2,
        );
    });

    // ========================================
    // Test 7: Authorized versus unauthorized
    // ========================================

    it('prevents unauthorized cancellation during concurrent owner cancellation', async () => {
        const otherDriver =
            await createUserFixture();

        const original =
            await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const originalUsers =
            await getUsers();

        const [
            authorized,
            unauthorized,
        ] = await Promise.all([
            cancelRide(
                driver.id,
                ride.id,
                {
                    reason: 'Owner cancellation',
                },
            ),

            cancelRide(
                otherDriver.id,
                ride.id,
                {
                    reason:
                        'Unauthorized cancellation',
                },
            ),
        ]);

        const cancelled =
            assertCancelled(
                authorized,
                ride.id,
            );

        assertErrorResponse(
            unauthorized,
            404,
            'Ride not found',
        );

        assertNoSensitiveFields(
            unauthorized.body,
        );

        assert.equal(
            cancelled.cancellationReason,
            'Owner cancellation',
        );

        await assertStoredCancellation(
            ride,
            cancelled,
            original,
        );

        assert.deepEqual(
            await getVehicle(vehicle),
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
    // Test 8: Cancellation versus creation
    // ========================================

    it('maintains scheduling integrity during concurrent cancellation and replacement creation', async () => {
        const original =
            await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const departureTime =
            original.departureTime.toISOString();

        const [
            cancellationResponse,
            creationResponse,
        ] = await Promise.all([
            cancelRide(
                driver.id,
                ride.id,
                {
                    reason:
                        'Replacing original ride',
                },
            ),

            publishRide(
                driver.id,
                vehicle.id,
                {
                    departureTime,
                    price: 75,
                },
            ),
        ]);

        const cancelled =
            assertCancelled(
                cancellationResponse,
                ride.id,
            );

        const cancelledDocument =
            await assertStoredCancellation(
                ride,
                cancelled,
                original,
            );

        let replacementResponse =
            creationResponse;

        if (
            creationResponse.status === 409
        ) {
            assertErrorResponse(
                creationResponse,
                409,
                SCHEDULING_CONFLICT,
            );

            assertNoSensitiveFields(
                creationResponse.body,
            );

            assert.deepEqual(
                await getVehicle(vehicle),
                originalVehicle,
            );

            assert.equal(
                await rides().countDocuments(),
                1,
            );

            // The creation request may have
            // checked before cancellation.

            replacementResponse =
                await publishRide(
                    driver.id,
                    vehicle.id,
                    {
                        departureTime,
                        price: 75,
                    },
                );
        }

        assertSuccessResponse(
            replacementResponse,
            201,
        );

        assert.equal(
            replacementResponse.body.message,
            'Ride published successfully',
        );

        assertNoSensitiveFields(
            replacementResponse.body,
        );

        const replacement =
            replacementResponse.body.data.ride;

        assert.notEqual(
            replacement._id,
            ride.id,
        );

        assert.equal(
            replacement.departureTime,
            departureTime,
        );

        assert.equal(
            replacement.status,
            'published',
        );

        assert.equal(
            replacement.availableSeats,
            1,
        );

        assert.equal(
            replacement.price,
            75,
        );

        const storedReplacement =
            await rides().findOne({
                _id: new mongoose.Types
                    .ObjectId(replacement._id),
            });

        assert.ok(storedReplacement);

        assert.equal(
            String(storedReplacement.driver),
            driver.id,
        );

        assert.equal(
            String(storedReplacement.vehicle),
            vehicle.id,
        );

        assert.equal(
            storedReplacement.status,
            'published',
        );

        assert.deepEqual(
            await getRide(ride),
            cancelledDocument,
        );

        assert.equal(
            await rides().countDocuments({
                driver: driver.user._id,

                departureTime:
                    new Date(departureTime),

                status: {
                    $in: [
                        'published',
                        'booked',
                        'in_progress',
                    ],
                },
            }),
            1,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );

        assert.deepEqual(
            await getVehicle(vehicle),
            {
                ...originalVehicle,

                rideRevision:
                    originalVehicle.rideRevision + 1,
            },
        );
    });
});
