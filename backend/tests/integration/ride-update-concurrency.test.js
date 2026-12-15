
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
let targetDeparture;

const CONFLICT_MESSAGE =
    'A ride is already scheduled at this departure time';

const rides = () =>
    mongoose.connection.collection('rides');

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const users = () =>
    mongoose.connection.collection('users');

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

const assertUpdated = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride updated successfully',
    );

    assertNoSensitiveFields(response.body);

    const updated = response.body.data.ride;

    assert.ok(updated._id);

    assert.equal(updated.status, 'published');
    assert.equal(updated.totalSeats, 1);
    assert.equal(updated.availableSeats, 1);

    return updated;
};

const assertSchedulingConflict = (response) => {
    assertErrorResponse(
        response,
        409,
        CONFLICT_MESSAGE,
    );

    assertNoSensitiveFields(response.body);
};

const assertOneUpdateConflict = (responses) => {
    assert.deepEqual(
        responses
            .map((response) => response.status)
            .sort((a, b) => a - b),
        [200, 409],
    );

    const successful = responses.find(
        (response) => response.status === 200,
    );

    const rejected = responses.find(
        (response) => response.status === 409,
    );

    assertSchedulingConflict(rejected);

    return assertUpdated(successful);
};

const assertVehicleRevision = async (
    fixture,
    expectedRevision,
) => {
    const stored = await getVehicle(fixture);

    assert.equal(
        stored.rideRevision,
        expectedRevision,
    );

    assert.equal(stored.isActive, true);
};

describe('Concurrent ride update API', () => {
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

        targetDeparture =
            futureDeparture(360);
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Test 1: Concurrent updates to same field
    // ========================================

    it('maintains consistent price after concurrent updates to the same ride', async () => {
        const original = await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const responses = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                { price: 70 },
            ),

            updateRide(
                driver.id,
                ride.id,
                { price: 90 },
            ),
        ]);

        const successful = responses.filter(
            (response) => response.status === 200,
        );

        assert.ok(successful.length >= 1);

        for (const response of responses) {
            if (response.status === 200) {
                const updated =
                    assertUpdated(response);

                assert.equal(updated._id, ride.id);

                assert.ok(
                    [70, 90].includes(updated.price),
                );
            } else {
                assertErrorResponse(
                    response,
                    409,
                    'Ride has changed or is no longer available for updates. Please refresh and try again.',
                );

                assertNoSensitiveFields(
                    response.body,
                );
            }
        }

        const stored = await getRide(ride);

        assert.ok(
            successful.some(
                (response) =>
                    response.body.data.ride.price ===
                    stored.price,
            ),
        );

        assert.deepEqual(stored, {
            ...original,
            price: stored.price,
            updatedAt: stored.updatedAt,
        });

        assertVehicleRevision;

        assert.deepEqual(
            await getVehicle(vehicle),
            {
                ...originalVehicle,

                rideRevision:
                    originalVehicle.rideRevision +
                    successful.length,
            },
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });

    // ========================================
    // Test 2: Concurrent independent fields
    // ========================================

    it('preserves independent field changes during concurrent updates', async () => {
        const original = await getRide(ride);

        const responses = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                { price: 85 },
            ),

            updateRide(
                driver.id,
                ride.id,
                {
                    description:
                        'Updated travel information',
                },
            ),
        ]);

        for (const response of responses) {
            assertUpdated(response);
        }

        const stored = await getRide(ride);

        assert.equal(stored.price, 85);

        assert.equal(
            stored.description,
            'Updated travel information',
        );

        assert.deepEqual(stored, {
            ...original,
            price: 85,
            description:
                'Updated travel information',
            updatedAt: stored.updatedAt,
        });

        await assertVehicleRevision(
            vehicle,
            2,
        );
    });

    // ========================================
    // Test 3: Same vehicle scheduling conflict
    // ========================================

    it('prevents two rides from being updated to the same departure time', async () => {
        const secondRide =
            await createRideFixture(
                driver.id,
                vehicle.id,
                {
                    departureTime:
                        futureDeparture(240),
                },
            );

        const originals = new Map([
            [ride.id, await getRide(ride)],
            [
                secondRide.id,
                await getRide(secondRide),
            ],
        ]);

        const responses = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),

            updateRide(
                driver.id,
                secondRide.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),
        ]);

        const winner =
            assertOneUpdateConflict(responses);

        const stored = await rides()
            .find({})
            .toArray();

        assert.equal(stored.length, 2);

        for (const document of stored) {
            const id = String(document._id);

            const original =
                originals.get(id);

            if (id === winner._id) {
                assert.deepEqual(document, {
                    ...original,

                    departureTime:
                        new Date(targetDeparture),

                    updatedAt:
                        document.updatedAt,
                });
            } else {
                assert.deepEqual(
                    document,
                    original,
                );
            }
        }

        assert.equal(
            await rides().countDocuments({
                departureTime:
                    new Date(targetDeparture),
            }),
            1,
        );

        await assertVehicleRevision(
            vehicle,
            1,
        );
    });

    // ========================================
    // Test 4: Same driver, different vehicles
    // ========================================

    it('prevents concurrent departure conflicts across different owned vehicles', async () => {
        const secondVehicle =
            await createVehicleFixture(
                driver.id,
            );

        const secondRide =
            await createRideFixture(
                driver.id,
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

        const responses = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),

            updateRide(
                driver.id,
                secondRide.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),
        ]);

        const winner =
            assertOneUpdateConflict(responses);

        const firstWon =
            winner._id === ride.id;

        const winningRide = firstWon
            ? ride
            : secondRide;

        const losingRide = firstWon
            ? secondRide
            : ride;

        const originalLoser = firstWon
            ? originalSecond
            : originalFirst;

        const storedWinner =
            await getRide(winningRide);

        assert.equal(
            storedWinner.departureTime
                .toISOString(),

            targetDeparture,
        );

        assert.deepEqual(
            await getRide(losingRide),
            originalLoser,
        );

        await assertVehicleRevision(
            vehicle,
            firstWon ? 1 : 0,
        );

        await assertVehicleRevision(
            secondVehicle,
            firstWon ? 0 : 1,
        );

        assert.equal(
            await rides().countDocuments({
                driver: driver.user._id,

                departureTime:
                    new Date(targetDeparture),
            }),
            1,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    // ========================================
    // Test 5: Independent drivers
    // ========================================

    it('allows independent drivers to update rides to the same departure concurrently', async () => {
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

        const originalUsers =
            await getUsers();

        const responses = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),

            updateRide(
                secondDriver.id,
                secondRide.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),
        ]);

        for (const response of responses) {
            assertUpdated(response);
        }

        const firstStored =
            await getRide(ride);

        const secondStored =
            await getRide(secondRide);

        assert.equal(
            String(firstStored.driver),
            driver.id,
        );

        assert.equal(
            String(secondStored.driver),
            secondDriver.id,
        );

        assert.equal(
            String(firstStored.vehicle),
            vehicle.id,
        );

        assert.equal(
            String(secondStored.vehicle),
            secondVehicle.id,
        );

        for (const document of [
            firstStored,
            secondStored,
        ]) {
            assert.equal(
                document.departureTime
                    .toISOString(),

                targetDeparture,
            );
        }

        await assertVehicleRevision(
            vehicle,
            1,
        );

        await assertVehicleRevision(
            secondVehicle,
            1,
        );

        assert.deepEqual(
            await getUsers(),
            originalUsers,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    // ========================================
    // Test 6: Independent rides, same vehicle
    // ========================================

    it('allows concurrent non-conflicting updates to rides using the same vehicle', async () => {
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

        const responses = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                { price: 75 },
            ),

            updateRide(
                driver.id,
                secondRide.id,
                { price: 95 },
            ),
        ]);

        for (const response of responses) {
            assertUpdated(response);
        }

        const firstStored =
            await getRide(ride);

        const secondStored =
            await getRide(secondRide);

        assert.deepEqual(firstStored, {
            ...originalFirst,
            price: 75,
            updatedAt: firstStored.updatedAt,
        });

        assert.deepEqual(secondStored, {
            ...originalSecond,
            price: 95,
            updatedAt: secondStored.updatedAt,
        });

        await assertVehicleRevision(
            vehicle,
            2,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    // ========================================
    // Test 7: Ride creation versus update
    // ========================================

    it('prevents scheduling conflicts between concurrent ride creation and update', async () => {
        const original = await getRide(ride);

        const [
            creationResponse,
            updateResponse,
        ] = await Promise.all([
            publishRide(
                driver.id,
                vehicle.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),

            updateRide(
                driver.id,
                ride.id,
                {
                    departureTime:
                        targetDeparture,
                },
            ),
        ]);

        const stored = await getRide(ride);

        if (creationResponse.status === 201) {
            assertSuccessResponse(
                creationResponse,
                201,
            );

            assert.equal(
                creationResponse.body.message,
                'Ride published successfully',
            );

            assertNoSensitiveFields(
                creationResponse.body,
            );

            assertSchedulingConflict(
                updateResponse,
            );

            assert.deepEqual(
                stored,
                original,
            );

            const created =
                creationResponse.body.data.ride;

            const persisted = await rides()
                .findOne({
                    _id: new mongoose.Types
                        .ObjectId(created._id),
                });

            assert.ok(persisted);

            assert.equal(
                persisted.departureTime
                    .toISOString(),

                targetDeparture,
            );

            assert.equal(
                await rides().countDocuments(),
                2,
            );
        } else {
            assertSchedulingConflict(
                creationResponse,
            );

            assertUpdated(updateResponse);

            assert.deepEqual(stored, {
                ...original,

                departureTime:
                    new Date(targetDeparture),

                updatedAt: stored.updatedAt,
            });

            assert.equal(
                await rides().countDocuments(),
                1,
            );
        }

        assert.equal(
            await rides().countDocuments({
                departureTime:
                    new Date(targetDeparture),
            }),
            1,
        );

        await assertVehicleRevision(
            vehicle,
            1,
        );
    });

    // ========================================
    // Test 8: Valid versus invalid update
    // ========================================

    it('persists only valid changes during concurrent valid and invalid updates', async () => {
        const original = await getRide(ride);

        const originalVehicle =
            await getVehicle(vehicle);

        const originalUsers =
            await getUsers();

        const [
            validResponse,
            invalidResponse,
        ] = await Promise.all([
            updateRide(
                driver.id,
                ride.id,
                { price: 80 },
            ),

            updateRide(
                driver.id,
                ride.id,
                {
                    price: -500,
                    status: 'completed',
                    availableSeats: 0,
                },
            ),
        ]);

        assertUpdated(validResponse);

        assertErrorResponse(
            invalidResponse,
            400,
            'Validation failed',
        );

        assertNoSensitiveFields(
            invalidResponse.body,
        );

        const stored = await getRide(ride);

        assert.deepEqual(stored, {
            ...original,
            price: 80,
            updatedAt: stored.updatedAt,
        });

        assert.deepEqual(
            await getVehicle(vehicle),
            {
                ...originalVehicle,

                rideRevision:
                    originalVehicle.rideRevision + 1,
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
});
