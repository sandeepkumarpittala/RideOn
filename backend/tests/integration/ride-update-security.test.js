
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
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let driver;
let vehicle;
let ride;

const rides = () =>
    mongoose.connection.db.collection('rides');

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

const users = () =>
    mongoose.connection.db.collection('users');

const missingId = () =>
    new mongoose.Types.ObjectId().toString();

const CONFLICT_MESSAGE =
    'A ride is already scheduled at this departure time';

const LIFECYCLE_MESSAGE =
    'Only published and unbooked rides can be updated';

const snapshotDatabase = async () => ({
    rides: await rides()
        .find({})
        .sort({ _id: 1 })
        .toArray(),

    vehicles: await vehicles()
        .find({})
        .sort({ _id: 1 })
        .toArray(),

    users: await users()
        .find({})
        .sort({ _id: 1 })
        .toArray(),
});

const updateRide = (
    payload,
    options = {},
) => {
    const {
        rideId = ride.id,
        headers = authHeaders(driver.id),
    } = options;

    return request(app)
        .patch(`/api/rides/${rideId}`)
        .set(headers)
        .send(payload);
};

const assertRejectedUpdate = async (
    payload,
    expectedStatus,
    expectedMessage,
    options = {},
) => {
    const original = await snapshotDatabase();

    const response = await updateRide(
        payload,
        options,
    );

    assertErrorResponse(
        response,
        expectedStatus,
        expectedMessage,
    );

    assertNoSensitiveFields(response.body);

    const current = await snapshotDatabase();

    assert.deepEqual(
        current.rides,
        original.rides,
        'Rejected update must not modify ride documents',
    );

    assert.deepEqual(
        current.vehicles,
        original.vehicles,
        'Rejected update must not modify vehicle documents',
    );

    assert.deepEqual(
        current.users,
        original.users,
        'Rejected update must not modify user documents',
    );

    return response;
};

const assertSuccessfulUpdate = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride updated successfully',
    );

    assertNoSensitiveFields(response.body);

    const updated = response.body.data.ride;

    assert.equal(updated._id, ride.id);

    return updated;
};

const createConflictingRide = async (
    overrides = {},
    vehicleId = vehicle.id,
) => {
    const departureTime = futureDeparture(360);

    const fixture = await createRideFixture(
        driver.id,
        vehicleId,
        {
            departureTime,
            ...overrides,
        },
    );

    return {
        fixture,
        departureTime:
            fixture.ride.departureTime.toISOString(),
    };
};

describe('Ride update security and conflicts', () => {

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

    // ========================================
    // Authentication
    // ========================================

    it('rejects ride update without authentication', async () => {
        await assertRejectedUpdate(
            { price: 75 },
            401,
            undefined,
            {
                headers: {},
            },
        );
    });

    it('rejects ride update with invalid JWT', async () => {
        await assertRejectedUpdate(
            { price: 75 },
            401,
            undefined,
            {
                headers: {
                    Authorization: 'Bearer invalid-token',
                },
            },
        );
    });

    it('rejects ride update by inactive driver', async () => {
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

        await assertRejectedUpdate(
            { price: 75 },
            403,
        );
    });

    // ========================================
    // Ride ownership
    // ========================================

    it('rejects update of nonexistent ride', async () => {
        await assertRejectedUpdate(
            { price: 75 },
            404,
            'Ride not found',
            {
                rideId: missingId(),
            },
        );
    });

    it('rejects update of another driver ride', async () => {
        const otherDriver =
            await createUserFixture();

        await assertRejectedUpdate(
            { price: 75 },
            404,
            'Ride not found',
            {
                headers: authHeaders(otherDriver.id),
            },
        );
    });

    it('does not allow admin to bypass ride ownership', async () => {
        const admin = await createUserFixture({
            role: 'admin',
        });

        await assertRejectedUpdate(
            { price: 75 },
            404,
            'Ride not found',
            {
                headers: authHeaders(admin.id),
            },
        );
    });

    // ========================================
    // Vehicle ownership and availability
    // ========================================

    it('rejects assignment of another driver vehicle', async () => {
        const otherDriver =
            await createUserFixture();

        const otherVehicle =
            await createVehicleFixture(
                otherDriver.id,
            );

        await assertRejectedUpdate(
            {
                vehicle: otherVehicle.id,
            },
            404,
            'Active vehicle not found',
        );
    });

    it('rejects assignment of nonexistent vehicle', async () => {
        await assertRejectedUpdate(
            {
                vehicle: missingId(),
            },
            404,
            'Active vehicle not found',
        );
    });

    it('rejects assignment of inactive owned vehicle', async () => {
        const inactiveVehicle =
            await createVehicleFixture(
                driver.id,
                {
                    isActive: false,
                },
            );

        await assertRejectedUpdate(
            {
                vehicle: inactiveVehicle.id,
            },
            404,
            'Active vehicle not found',
        );
    });

    it('rejects vehicle with invalid passenger capacity', async () => {
        const invalidVehicle =
            await createVehicleFixture(
                driver.id,
            );

        // Deliberately bypass model validation.
        // This affects only the isolated test database.

        await vehicles().updateOne(
            {
                _id: invalidVehicle.vehicle._id,
            },
            {
                $set: {
                    passengerCapacity: 2,
                },
            },
        );

        await assertRejectedUpdate(
            {
                vehicle: invalidVehicle.id,
            },
            400,
            'Vehicle must support one passenger',
        );
    });

    // ========================================
    // Ride lifecycle restrictions
    // ========================================

    for (const status of [
        'booked',
        'in_progress',
        'completed',
        'cancelled',
        'expired',
    ]) {
        it(`rejects update of ${status} ride`, async () => {
            const unavailableRide =
                await createRideFixture(
                    driver.id,
                    vehicle.id,
                    {
                        status,
                        departureTime:
                            futureDeparture(240),
                    },
                );

            await assertRejectedUpdate(
                { price: 75 },
                409,
                LIFECYCLE_MESSAGE,
                {
                    rideId: unavailableRide.id,
                },
            );
        });
    }

    it('rejects published ride without available seats', async () => {
        await rides().updateOne(
            {
                _id: ride.ride._id,
            },
            {
                $set: {
                    availableSeats: 0,
                },
            },
        );

        await assertRejectedUpdate(
            { price: 75 },
            409,
            LIFECYCLE_MESSAGE,
        );
    });

    it('rejects update of past published ride', async () => {
        await rides().updateOne(
            {
                _id: ride.ride._id,
            },
            {
                $set: {
                    departureTime: new Date(
                        Date.now() - 60 * 60 * 1000,
                    ),
                },
            },
        );

        await assertRejectedUpdate(
            { price: 75 },
            409,
            'Past rides cannot be updated',
        );
    });

    // ========================================
    // Scheduling conflicts
    // ========================================

    it('rejects conflict with another published ride', async () => {
        const conflict =
            await createConflictingRide();

        await assertRejectedUpdate(
            {
                departureTime: conflict.departureTime,
            },
            409,
            CONFLICT_MESSAGE,
        );
    });

    it('rejects same driver departure across different vehicles', async () => {
        const secondVehicle =
            await createVehicleFixture(driver.id);

        const conflict =
            await createConflictingRide(
                {},
                secondVehicle.id,
            );

        await assertRejectedUpdate(
            {
                departureTime: conflict.departureTime,
            },
            409,
            CONFLICT_MESSAGE,
        );
    });

    it('rejects departure conflict with booked ride', async () => {
        const conflict =
            await createConflictingRide({
                status: 'booked',
            });

        await assertRejectedUpdate(
            {
                departureTime: conflict.departureTime,
            },
            409,
            CONFLICT_MESSAGE,
        );
    });

    it('rejects departure conflict with in-progress ride', async () => {
        const conflict =
            await createConflictingRide({
                status: 'in_progress',
            });

        await assertRejectedUpdate(
            {
                departureTime: conflict.departureTime,
            },
            409,
            CONFLICT_MESSAGE,
        );
    });

    // ========================================
    // Valid scheduling exceptions
    // ========================================

    it('allows reuse of cancelled ride departure', async () => {
        const cancelled =
            await createConflictingRide({
                status: 'cancelled',
            });

        const originalCancelled =
            await rides().findOne({
                _id: cancelled.fixture.ride._id,
            });

        const response = await updateRide({
            departureTime: cancelled.departureTime,
        });

        const updated =
            assertSuccessfulUpdate(response);

        assert.equal(
            updated.departureTime,
            cancelled.departureTime,
        );

        const stored = await rides().findOne({
            _id: ride.ride._id,
        });

        assert.equal(
            stored.departureTime.toISOString(),
            cancelled.departureTime,
        );

        const storedCancelled =
            await rides().findOne({
                _id: cancelled.fixture.ride._id,
            });

        assert.deepEqual(
            storedCancelled,
            originalCancelled,
        );

        assert.equal(
            await rides().countDocuments(),
            2,
        );
    });

    it('allows independent drivers at same departure time', async () => {
        const otherDriver =
            await createUserFixture();

        const otherVehicle =
            await createVehicleFixture(
                otherDriver.id,
            );

        const departureTime = futureDeparture(360);

        const otherRide =
            await createRideFixture(
                otherDriver.id,
                otherVehicle.id,
                {
                    departureTime,
                },
            );

        const originalOtherRide =
            await rides().findOne({
                _id: otherRide.ride._id,
            });

        const originalOtherVehicle =
            await vehicles().findOne({
                _id: otherVehicle.vehicle._id,
            });

        const response = await updateRide({
            departureTime,
        });

        const updated =
            assertSuccessfulUpdate(response);

        assert.equal(
            updated.departureTime,
            departureTime,
        );

        const storedOtherRide =
            await rides().findOne({
                _id: otherRide.ride._id,
            });

        const storedOtherVehicle =
            await vehicles().findOne({
                _id: otherVehicle.vehicle._id,
            });

        assert.deepEqual(
            storedOtherRide,
            originalOtherRide,
        );

        assert.deepEqual(
            storedOtherVehicle,
            originalOtherVehicle,
        );

        assert.equal(
            await rides().countDocuments({
                departureTime: new Date(departureTime),
            }),
            2,
        );
    });

    // ========================================
    // Transaction rollback
    // ========================================

    it('rolls back target vehicle revision after scheduling conflict', async () => {
        const targetVehicle =
            await createVehicleFixture(driver.id);

        const conflict =
            await createConflictingRide(
                {},
                targetVehicle.id,
            );

        const originalVehicle =
            await vehicles().findOne({
                _id: vehicle.vehicle._id,
            });

        const originalTarget =
            await vehicles().findOne({
                _id: targetVehicle.vehicle._id,
            });

        await assertRejectedUpdate(
            {
                vehicle: targetVehicle.id,
                departureTime: conflict.departureTime,
                price: 99,
                description: 'Must not be persisted',
            },
            409,
            CONFLICT_MESSAGE,
        );

        const storedVehicle =
            await vehicles().findOne({
                _id: vehicle.vehicle._id,
            });

        const storedTarget =
            await vehicles().findOne({
                _id: targetVehicle.vehicle._id,
            });

        assert.equal(
            storedVehicle.rideRevision,
            originalVehicle.rideRevision,
        );

        assert.equal(
            storedTarget.rideRevision,
            originalTarget.rideRevision,
        );

        const storedRide = await rides().findOne({
            _id: ride.ride._id,
        });

        assert.equal(
            String(storedRide.vehicle),
            vehicle.id,
        );

        assert.equal(
            storedRide.price,
            ride.ride.price,
        );
    });
});
