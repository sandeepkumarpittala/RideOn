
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

const rides = () =>
    mongoose.connection.collection('rides');

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const users = () =>
    mongoose.connection.collection('users');

const CONFLICT_MESSAGE =
    'A ride is already scheduled at this departure time';

const createRide = (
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

const getVehicle = async (fixture) => {
    assertTestDatabase();

    return vehicles().findOne({
        _id: fixture.vehicle._id,
    });
};

const getStoredRides = async () => {
    assertTestDatabase();

    return rides()
        .find({})
        .sort({ _id: 1 })
        .toArray();
};

const getStoredUsers = async () => {
    assertTestDatabase();

    return users()
        .find({})
        .sort({ _id: 1 })
        .toArray();
};

const assertConcurrentResults = (
    responses,
    expectedSuccesses,
    expectedConflicts,
) => {
    assert.equal(
        responses.length,
        expectedSuccesses + expectedConflicts,
    );

    const successful = responses.filter(
        (response) => response.status === 201,
    );

    const conflicts = responses.filter(
        (response) => response.status === 409,
    );

    assert.equal(
        successful.length,
        expectedSuccesses,
        `Unexpected statuses: ${
            responses.map((r) => r.status).join(', ')
        }`,
    );

    assert.equal(
        conflicts.length,
        expectedConflicts,
    );

    for (const response of successful) {
        assertSuccessResponse(response, 201);

        assert.equal(
            response.body.message,
            'Ride published successfully',
        );

        assertNoSensitiveFields(response.body);

        const ride = response.body.data.ride;

        assert.ok(ride._id);
        assert.equal(ride.status, 'published');
        assert.equal(ride.totalSeats, 1);
        assert.equal(ride.availableSeats, 1);
    }

    for (const response of conflicts) {
        assertErrorResponse(
            response,
            409,
            CONFLICT_MESSAGE,
        );

        assertNoSensitiveFields(response.body);
    }

    return successful.map(
        (response) => response.body.data.ride,
    );
};

const assertPersistedRides = async (
    successfulRides,
) => {
    const stored = await getStoredRides();

    assert.equal(
        stored.length,
        successfulRides.length,
    );

    const storedIds = stored
        .map((ride) => String(ride._id))
        .sort();

    const responseIds = successfulRides
        .map((ride) => ride._id)
        .sort();

    assert.deepEqual(
        storedIds,
        responseIds,
    );

    for (const ride of stored) {
        assert.equal(ride.status, 'published');
        assert.equal(ride.totalSeats, 1);
        assert.equal(ride.availableSeats, 1);
    }

    return stored;
};

describe('Concurrent ride creation API', () => {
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
    // Test 1: Two identical requests
    // ========================================

    it('allows only one of two concurrent duplicate ride requests', async () => {
        const responses = await Promise.all([
            createRide(driver.id, vehicle.id),
            createRide(driver.id, vehicle.id),
        ]);

        const successful =
            assertConcurrentResults(
                responses,
                1,
                1,
            );

        const stored =
            await assertPersistedRides(successful);

        assert.equal(
            String(stored[0].driver),
            driver.id,
        );

        assert.equal(
            String(stored[0].vehicle),
            vehicle.id,
        );

        assert.equal(
            stored[0].departureTime.toISOString(),
            departureTime,
        );

        const updatedVehicle =
            await getVehicle(vehicle);

        assert.equal(
            updatedVehicle.rideRevision,
            1,
        );
    });

    // ========================================
    // Test 2: Five identical requests
    // ========================================

    it('allows only one of five concurrent duplicate ride requests', async () => {
        const responses = await Promise.all(
            Array.from(
                { length: 5 },
                () => createRide(
                    driver.id,
                    vehicle.id,
                ),
            ),
        );

        const successful =
            assertConcurrentResults(
                responses,
                1,
                4,
            );

        await assertPersistedRides(successful);

        const updatedVehicle =
            await getVehicle(vehicle);

        assert.equal(
            updatedVehicle.rideRevision,
            1,
        );
    });

    // ========================================
    // Test 3: Same driver, different vehicles
    // ========================================

    it('prevents concurrent scheduling conflicts across different owned vehicles', async () => {
        const secondVehicle =
            await createVehicleFixture(driver.id);

        const responses = await Promise.all([
            createRide(driver.id, vehicle.id),

            createRide(
                driver.id,
                secondVehicle.id,
            ),
        ]);

        const successful =
            assertConcurrentResults(
                responses,
                1,
                1,
            );

        const stored =
            await assertPersistedRides(successful);

        const winningVehicleId =
            String(stored[0].vehicle);

        const firstStoredVehicle =
            await getVehicle(vehicle);

        const secondStoredVehicle =
            await getVehicle(secondVehicle);

        assert.equal(
            firstStoredVehicle.rideRevision,
            winningVehicleId === vehicle.id
                ? 1
                : 0,
        );

        assert.equal(
            secondStoredVehicle.rideRevision,
            winningVehicleId === secondVehicle.id
                ? 1
                : 0,
        );

        assert.equal(
            firstStoredVehicle.rideRevision +
                secondStoredVehicle.rideRevision,
            1,
        );
    });

    // ========================================
    // Test 4: Different departure times
    // ========================================

    it('allows concurrent rides at different departure times', async () => {
        const secondDeparture =
            futureDeparture(240);

        const responses = await Promise.all([
            createRide(driver.id, vehicle.id),

            createRide(
                driver.id,
                vehicle.id,
                {
                    departureTime: secondDeparture,
                },
            ),
        ]);

        const successful =
            assertConcurrentResults(
                responses,
                2,
                0,
            );

        const stored =
            await assertPersistedRides(successful);

        assert.deepEqual(
            stored
                .map((ride) =>
                    ride.departureTime.toISOString(),
                )
                .sort(),

            [
                departureTime,
                secondDeparture,
            ].sort(),
        );

        const updatedVehicle =
            await getVehicle(vehicle);

        assert.equal(
            updatedVehicle.rideRevision,
            2,
        );
    });

    // ========================================
    // Test 5: Independent drivers
    // ========================================

    it('allows independent drivers to publish concurrently at the same departure time', async () => {
        const secondDriver =
            await createUserFixture();

        const secondVehicle =
            await createVehicleFixture(
                secondDriver.id,
            );

        const responses = await Promise.all([
            createRide(driver.id, vehicle.id),

            createRide(
                secondDriver.id,
                secondVehicle.id,
            ),
        ]);

        const successful =
            assertConcurrentResults(
                responses,
                2,
                0,
            );

        const stored =
            await assertPersistedRides(successful);

        assert.deepEqual(
            stored
                .map((ride) => String(ride.driver))
                .sort(),

            [
                driver.id,
                secondDriver.id,
            ].sort(),
        );

        for (const ride of stored) {
            assert.equal(
                ride.departureTime.toISOString(),
                departureTime,
            );

            const expectedVehicle =
                String(ride.driver) === driver.id
                    ? vehicle.id
                    : secondVehicle.id;

            assert.equal(
                String(ride.vehicle),
                expectedVehicle,
            );
        }

        assert.equal(
            (await getVehicle(vehicle)).rideRevision,
            1,
        );

        assert.equal(
            (await getVehicle(secondVehicle)).rideRevision,
            1,
        );
    });

    // ========================================
    // Test 6: Transaction integrity
    // ========================================

    it('preserves database integrity after concurrent duplicate requests', async () => {
        const originalVehicle =
            await getVehicle(vehicle);

        const originalUsers =
            await getStoredUsers();

        assert.equal(
            originalVehicle.rideRevision,
            0,
        );

        const responses = await Promise.all(
            Array.from(
                { length: 4 },
                () => createRide(
                    driver.id,
                    vehicle.id,
                ),
            ),
        );

        const successful =
            assertConcurrentResults(
                responses,
                1,
                3,
            );

        await assertPersistedRides(successful);

        const updatedVehicle =
            await getVehicle(vehicle);

        assert.deepEqual(
            updatedVehicle,
            {
                ...originalVehicle,
                rideRevision:
                    originalVehicle.rideRevision + 1,
            },
        );

        const expectedUsers = originalUsers.map(
            (user) =>
                String(user._id) === driver.id
                    ? {
                        ...user,
                        activityRevision:
                            (user.activityRevision ?? 0) + 1,
                    }
                    : user,
        );

        assert.deepEqual(
            await getStoredUsers(),
            expectedUsers,
        );

        assert.equal(
            await rides().countDocuments(),
            1,
        );

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );

        assert.equal(
            await users().countDocuments(),
            1,
        );
    });
});
