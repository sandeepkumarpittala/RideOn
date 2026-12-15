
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
let departureTime;

const VEHICLE_NOT_FOUND =
    'Vehicle not found';

const ACTIVE_VEHICLE_NOT_FOUND =
    'Active vehicle not found';

const REMOVAL_CONFLICT =
    'Vehicle cannot be removed while it has upcoming or active rides. Resolve those rides first.';

const SCHEDULING_CONFLICT =
    'A ride is already scheduled at this departure time';

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const rides = () =>
    mongoose.connection.collection('rides');

const users = () =>
    mongoose.connection.collection('users');

const removeVehicle = (
    driverId,
    vehicleId,
) => {
    return request(app)
        .delete(`/api/vehicles/${vehicleId}`)
        .set(authHeaders(driverId));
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
            buildRidePayload(vehicleId, {
                departureTime,
                ...overrides,
            }),
        );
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

const cancelRide = (
    driverId,
    rideId,
    reason,
) => {
    return request(app)
        .patch(`/api/rides/${rideId}/cancel`)
        .set(authHeaders(driverId))
        .send({ reason });
};

const getVehicle = async (fixture) => {
    assertTestDatabase();

    return vehicles().findOne({
        _id: fixture.vehicle._id,
    });
};

const getRide = async (fixture) => {
    assertTestDatabase();

    return rides().findOne({
        _id: fixture.ride._id,
    });
};

const getUsers = async () => {
    assertTestDatabase();

    return users()
        .find({})
        .sort({ _id: 1 })
        .toArray();
};

const assertRemoved = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Vehicle removed successfully',
    );

    assertNoSensitiveFields(response.body);
};

const assertRejected = (
    response,
    status,
    message,
) => {
    assertErrorResponse(
        response,
        status,
        message,
    );

    assertNoSensitiveFields(response.body);
};

const assertPublished = (response) => {
    assertSuccessResponse(response, 201);

    assert.equal(
        response.body.message,
        'Ride published successfully',
    );

    assertNoSensitiveFields(response.body);

    const ride = response.body.data.ride;

    assert.ok(ride._id);
    assert.equal(ride.status, 'published');
    assert.equal(ride.availableSeats, 1);
    assert.equal(ride.totalSeats, 1);

    return ride;
};

const assertInactiveVehicle = async (
    fixture,
    original,
) => {
    const stored = await getVehicle(fixture);

    assert.ok(stored);

    assert.deepEqual(stored, {
        ...original,

        isActive: false,

        rideRevision:
            original.rideRevision + 1,

        updatedAt: stored.updatedAt,
    });

    return stored;
};

const assertActiveVehicle = async (
    fixture,
    original,
    successfulWrites,
) => {
    const stored = await getVehicle(fixture);

    assert.deepEqual(stored, {
        ...original,

        rideRevision:
            original.rideRevision +
            successfulWrites,
    });

    assert.equal(stored.isActive, true);
};

const assertNoActiveRideOnInactiveVehicle =
    async () => {
        assertTestDatabase();

        const invalidRides = await rides()
            .aggregate([
                {
                    $match: {
                        $or: [
                            {
                                status: 'published',

                                departureTime: {
                                    $gt: new Date(),
                                },
                            },
                            {
                                status: {
                                    $in: [
                                        'booked',
                                        'in_progress',
                                    ],
                                },
                            },
                        ],
                    },
                },
                {
                    $lookup: {
                        from: 'vehicles',
                        localField: 'vehicle',
                        foreignField: '_id',
                        as: 'vehicleDocument',
                    },
                },
                {
                    $unwind: {
                        path: '$vehicleDocument',

                        preserveNullAndEmptyArrays:
                            true,
                    },
                },
                {
                    $match: {
                        'vehicleDocument.isActive': {
                            $ne: true,
                        },
                    },
                },
            ])
            .toArray();

        assert.equal(
            invalidRides.length,
            0,
            'An active ride references an inactive or missing vehicle',
        );
    };

describe('Concurrent vehicle removal API', () => {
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

        departureTime = futureDeparture(120);
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Test 1: Two concurrent removals
    // ========================================

    it('allows only one of two concurrent vehicle removal requests', async () => {
        const original =
            await getVehicle(vehicle);

        const responses = await Promise.all([
            removeVehicle(driver.id, vehicle.id),
            removeVehicle(driver.id, vehicle.id),
        ]);

        assert.deepEqual(
            responses
                .map((response) => response.status)
                .sort((a, b) => a - b),

            [200, 404],
        );

        for (const response of responses) {
            if (response.status === 200) {
                assertRemoved(response);
            } else {
                assertRejected(
                    response,
                    404,
                    VEHICLE_NOT_FOUND,
                );
            }
        }

        await assertInactiveVehicle(
            vehicle,
            original,
        );

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );

        assert.equal(
            await rides().countDocuments(),
            0,
        );
    });

    // ========================================
    // Test 2: Five concurrent removals
    // ========================================

    it('allows only one of five concurrent vehicle removal requests', async () => {
        const original =
            await getVehicle(vehicle);

        const originalUsers =
            await getUsers();

        const responses = await Promise.all(
            Array.from(
                { length: 5 },

                () => removeVehicle(
                    driver.id,
                    vehicle.id,
                ),
            ),
        );

        assert.deepEqual(
            responses
                .map((response) => response.status)
                .sort((a, b) => a - b),

            [200, 404, 404, 404, 404],
        );

        for (const response of responses) {
            if (response.status === 200) {
                assertRemoved(response);
            } else {
                assertRejected(
                    response,
                    404,
                    VEHICLE_NOT_FOUND,
                );
            }
        }

        await assertInactiveVehicle(
            vehicle,
            original,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );

        assert.equal(
            await rides().countDocuments(),
            0,
        );
    });

    // ========================================
    // Test 3: Creation versus removal
    // ========================================

    it('prevents ride creation and vehicle removal from producing inconsistent records', async () => {
        const original =
            await getVehicle(vehicle);

        const originalUsers =
            await getUsers();

        const [
            creationResponse,
            removalResponse,
        ] = await Promise.all([
            publishRide(driver.id, vehicle.id),

            removeVehicle(driver.id, vehicle.id),
        ]);

        if (creationResponse.status === 201) {
            const created =
                assertPublished(creationResponse);

            assertRejected(
                removalResponse,
                409,
                REMOVAL_CONFLICT,
            );

            await assertActiveVehicle(
                vehicle,
                original,
                1,
            );

            const stored = await rides()
                .findOne({
                    _id: new mongoose.Types
                        .ObjectId(created._id),
                });

            assert.ok(stored);

            assert.equal(
                String(stored.vehicle),
                vehicle.id,
            );

            assert.equal(
                String(stored.driver),
                driver.id,
            );

            assert.equal(
                await rides().countDocuments(),
                1,
            );
        } else {
            assertRejected(
                creationResponse,
                404,
                ACTIVE_VEHICLE_NOT_FOUND,
            );

            assertRemoved(removalResponse);

            await assertInactiveVehicle(
                vehicle,
                original,
            );

            assert.equal(
                await rides().countDocuments(),
                0,
            );
        }

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        await assertNoActiveRideOnInactiveVehicle();
    });

    // ========================================
    // Test 4: Multiple creations versus removal
    // ========================================

    it('maintains vehicle consistency during multiple concurrent ride creations and removal', async () => {
        const original =
            await getVehicle(vehicle);

        const [
            removalResponse,
            ...creationResponses
        ] = await Promise.all([
            removeVehicle(driver.id, vehicle.id),

            publishRide(driver.id, vehicle.id),

            publishRide(driver.id, vehicle.id),

            publishRide(driver.id, vehicle.id),
        ]);

        if (removalResponse.status === 200) {
            assertRemoved(removalResponse);

            for (const response of creationResponses) {
                assertRejected(
                    response,
                    404,
                    ACTIVE_VEHICLE_NOT_FOUND,
                );
            }

            await assertInactiveVehicle(
                vehicle,
                original,
            );

            assert.equal(
                await rides().countDocuments(),
                0,
            );
        } else {
            assertRejected(
                removalResponse,
                409,
                REMOVAL_CONFLICT,
            );

            assert.deepEqual(
                creationResponses
                    .map((response) => response.status)
                    .sort((a, b) => a - b),

                [201, 409, 409],
            );

            for (const response of creationResponses) {
                if (response.status === 201) {
                    assertPublished(response);
                } else {
                    assertRejected(
                        response,
                        409,
                        SCHEDULING_CONFLICT,
                    );
                }
            }

            await assertActiveVehicle(
                vehicle,
                original,
                1,
            );

            assert.equal(
                await rides().countDocuments(),
                1,
            );
        }

        await assertNoActiveRideOnInactiveVehicle();
    });

    // ========================================
    // Test 5: Reassignment versus removal
    // ========================================

    it('prevents assigning a ride to a concurrently removed vehicle', async () => {
        const targetVehicle =
            await createVehicleFixture(
                driver.id,
            );

        const ride =
            await createRideFixture(
                driver.id,
                vehicle.id,
                { departureTime },
            );

        const originalRide =
            await getRide(ride);

        const originalSource =
            await getVehicle(vehicle);

        const originalTarget =
            await getVehicle(targetVehicle);

        const [
            updateResponse,
            removalResponse,
        ] = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                {
                    vehicle: targetVehicle.id,
                },
            ),

            removeVehicle(
                driver.id,
                targetVehicle.id,
            ),
        ]);

        const stored = await getRide(ride);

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

            assertRejected(
                removalResponse,
                409,
                REMOVAL_CONFLICT,
            );

            assert.deepEqual(stored, {
                ...originalRide,

                vehicle:
                    targetVehicle.vehicle._id,

                updatedAt: stored.updatedAt,
            });

            await assertActiveVehicle(
                targetVehicle,
                originalTarget,
                1,
            );
        } else {
            assertRejected(
                updateResponse,
                404,
                ACTIVE_VEHICLE_NOT_FOUND,
            );

            assertRemoved(removalResponse);

            assert.deepEqual(
                stored,
                originalRide,
            );

            await assertInactiveVehicle(
                targetVehicle,
                originalTarget,
            );
        }

        assert.deepEqual(
            await getVehicle(vehicle),
            originalSource,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );

        await assertNoActiveRideOnInactiveVehicle();
    });

    // ========================================
    // Test 6: Cancellation versus removal
    // ========================================

    it('allows safe vehicle removal after concurrent ride cancellation', async () => {
        const ride =
            await createRideFixture(
                driver.id,
                vehicle.id,
                { departureTime },
            );

        const originalRide =
            await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const [
            cancellationResponse,
            removalResponse,
        ] = await Promise.all([
            cancelRide(
                driver.id,
                ride.id,
                'Vehicle no longer required',
            ),

            removeVehicle(
                driver.id,
                vehicle.id,
            ),
        ]);

        assertSuccessResponse(
            cancellationResponse,
            200,
        );

        assert.equal(
            cancellationResponse.body.message,
            'Ride cancelled successfully',
        );

        assertNoSensitiveFields(
            cancellationResponse.body,
        );

        const cancelled =
            cancellationResponse.body.data.ride;

        const stored = await getRide(ride);

        assert.deepEqual(stored, {
            ...originalRide,

            status: 'cancelled',

            availableSeats: 0,

            cancellationReason:
                'Vehicle no longer required',

            cancelledAt:
                new Date(cancelled.cancelledAt),

            updatedAt: stored.updatedAt,
        });

        if (removalResponse.status === 409) {
            assertRejected(
                removalResponse,
                409,
                REMOVAL_CONFLICT,
            );

            assert.deepEqual(
                await getVehicle(vehicle),
                originalVehicle,
            );

            const retry = await removeVehicle(
                driver.id,
                vehicle.id,
            );

            assertRemoved(retry);
        } else {
            assertRemoved(removalResponse);
        }

        await assertInactiveVehicle(
            vehicle,
            originalVehicle,
        );

        assert.deepEqual(
            await getRide(ride),
            stored,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );

        await assertNoActiveRideOnInactiveVehicle();
    });

    // ========================================
    // Test 7: Independent vehicle removals
    // ========================================

    it('allows independent drivers to remove their vehicles concurrently', async () => {
        const secondDriver =
            await createUserFixture();

        const secondVehicle =
            await createVehicleFixture(
                secondDriver.id,
            );

        const originalFirst =
            await getVehicle(vehicle);

        const originalSecond =
            await getVehicle(secondVehicle);

        const originalUsers =
            await getUsers();

        const responses = await Promise.all([
            removeVehicle(
                driver.id,
                vehicle.id,
            ),

            removeVehicle(
                secondDriver.id,
                secondVehicle.id,
            ),
        ]);

        for (const response of responses) {
            assertRemoved(response);
        }

        await assertInactiveVehicle(
            vehicle,
            originalFirst,
        );

        await assertInactiveVehicle(
            secondVehicle,
            originalSecond,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await vehicles().countDocuments({
                isActive: false,
            }),
            2,
        );

        assert.equal(
            await vehicles().countDocuments(),
            2,
        );
    });

    // ========================================
    // Test 8: Unauthorized removal
    // ========================================

    it('prevents unauthorized removal during concurrent owner removal', async () => {
        const otherDriver =
            await createUserFixture();

        const otherVehicle =
            await createVehicleFixture(
                otherDriver.id,
            );

        const original =
            await getVehicle(vehicle);

        const originalOther =
            await getVehicle(otherVehicle);

        const originalUsers =
            await getUsers();

        const [
            authorized,
            unauthorized,
        ] = await Promise.all([
            removeVehicle(
                driver.id,
                vehicle.id,
            ),

            removeVehicle(
                otherDriver.id,
                vehicle.id,
            ),
        ]);

        assertRemoved(authorized);

        assertRejected(
            unauthorized,
            404,
            VEHICLE_NOT_FOUND,
        );

        await assertInactiveVehicle(
            vehicle,
            original,
        );

        assert.deepEqual(
            await getVehicle(otherVehicle),
            originalOther,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await vehicles().countDocuments(),
            2,
        );

        assert.equal(
            await rides().countDocuments(),
            0,
        );
    });
});
