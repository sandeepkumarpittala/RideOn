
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
let driver;
let vehicle;
let ride;

const rides = () =>
    mongoose.connection.collection('rides');

const vehicles = () =>
    mongoose.connection.collection('vehicles');

const users = () =>
    mongoose.connection.collection('users');

const missingId = () =>
    new mongoose.Types.ObjectId().toString();

const LIFECYCLE_MESSAGE =
    'Only published and unbooked rides can be cancelled';

const snapshotDatabase = async () => {
    assertTestDatabase();

    return {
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
    };
};

const cancelRide = (
    payload = {},
    options = {},
) => {
    const {
        rideId = ride.id,
        headers = authHeaders(driver.id),
    } = options;

    return request(app)
        .patch(`/api/rides/${rideId}/cancel`)
        .set(headers)
        .send(payload);
};

const assertRejectedCancellation = async (
    payload,
    expectedStatus,
    expectedMessage,
    options = {},
) => {
    const original = await snapshotDatabase();

    const response = await cancelRide(
        payload,
        options,
    );

    assertErrorResponse(
        response,
        expectedStatus,
        expectedMessage,
    );

    assertNoSensitiveFields(response.body);

    if (expectedMessage === 'Validation failed') {
        assert.ok(
            Array.isArray(response.body.errors),
        );

        assert.ok(
            response.body.errors.length > 0,
        );
    }

    const current = await snapshotDatabase();

    assert.deepEqual(
        current.rides,
        original.rides,
        'Rejected cancellation must not modify rides',
    );

    assert.deepEqual(
        current.vehicles,
        original.vehicles,
        'Rejected cancellation must not modify vehicles',
    );

    assert.deepEqual(
        current.users,
        original.users,
        'Rejected cancellation must not modify users',
    );

    return response;
};

const assertSuccessfulCancellation = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride cancelled successfully',
    );

    assertNoSensitiveFields(response.body);

    const cancelled = response.body.data.ride;

    assert.equal(cancelled._id, ride.id);

    assert.equal(cancelled.status, 'cancelled');

    assert.equal(cancelled.availableSeats, 0);

    assert.equal(cancelled.totalSeats, 1);

    assert.ok(cancelled.cancelledAt);

    return cancelled;
};

describe('Ride cancellation validation and security', () => {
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
    // Request validation
    // ========================================

    it('rejects invalid ride ID', async () => {
        await assertRejectedCancellation(
            {},
            400,
            'Invalid ride ID',
            {
                rideId: 'invalid-ride-id',
            },
        );
    });

    it('rejects empty and whitespace-only reasons', async () => {
        for (const reason of ['', '   ']) {
            await assertRejectedCancellation(
                { reason },
                400,
                'Validation failed',
            );
        }
    });

    it('rejects reason shorter than three characters', async () => {
        for (const reason of ['A', 'AB', '  AB  ']) {
            await assertRejectedCancellation(
                { reason },
                400,
                'Validation failed',
            );
        }
    });

    it('rejects reason exceeding 300 characters', async () => {
        await assertRejectedCancellation(
            {
                reason: 'A'.repeat(301),
            },
            400,
            'Validation failed',
        );
    });

    it('rejects incorrect reason data types', async () => {
        const invalidReasons = [
            123,
            true,
            null,
            [],
            {},
        ];

        for (const reason of invalidReasons) {
            await assertRejectedCancellation(
                { reason },
                400,
                'Validation failed',
            );
        }
    });

    it('rejects protected field injection', async () => {
        const protectedFields = {
            _id: missingId(),
            driver: missingId(),
            vehicle: missingId(),
            status: 'completed',
            availableSeats: 1,
            totalSeats: 5,
            price: 999,
            departureTime: futureDeparture(360),
            cancelledAt: new Date().toISOString(),
            expiredAt: new Date().toISOString(),
            cancellationReason: 'Injected reason',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            __v: 99,
            rideRevision: 100,
        };

        for (const [field, value] of Object.entries(
            protectedFields,
        )) {
            await assertRejectedCancellation(
                {
                    reason: 'Change in plans',
                    [field]: value,
                },
                400,
                'Validation failed',
            );
        }
    });

    // ========================================
    // Valid boundary values
    // ========================================

    it('accepts minimum valid reason length', async () => {
        const reason = 'ABC';

        const response = await cancelRide({
            reason,
        });

        const cancelled =
            assertSuccessfulCancellation(response);

        assert.equal(
            cancelled.cancellationReason,
            reason,
        );

        const stored = await rides().findOne({
            _id: ride.ride._id,
        });

        assert.equal(
            stored.cancellationReason,
            reason,
        );

        assert.equal(stored.status, 'cancelled');
    });

    it('accepts maximum valid reason length', async () => {
        const reason = 'A'.repeat(300);

        const response = await cancelRide({
            reason,
        });

        const cancelled =
            assertSuccessfulCancellation(response);

        assert.equal(
            cancelled.cancellationReason,
            reason,
        );

        const stored = await rides().findOne({
            _id: ride.ride._id,
        });

        assert.equal(
            stored.cancellationReason.length,
            300,
        );

        assert.equal(
            stored.cancellationReason,
            reason,
        );
    });

    // ========================================
    // Authentication
    // ========================================

    it('rejects cancellation without authentication', async () => {
        await assertRejectedCancellation(
            {},
            401,
            undefined,
            {
                headers: {},
            },
        );
    });

    it('rejects cancellation with invalid JWT', async () => {
        await assertRejectedCancellation(
            {},
            401,
            undefined,
            {
                headers: {
                    Authorization: 'Bearer invalid-token',
                },
            },
        );
    });

    it('rejects cancellation by inactive driver', async () => {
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

        await assertRejectedCancellation(
            {},
            403,
        );
    });

    // ========================================
    // Ride ownership
    // ========================================

    it('rejects cancellation of nonexistent ride', async () => {
        await assertRejectedCancellation(
            {},
            404,
            'Ride not found',
            {
                rideId: missingId(),
            },
        );
    });

    it('rejects cancellation of another driver ride', async () => {
        const otherDriver =
            await createUserFixture();

        await assertRejectedCancellation(
            {
                reason: 'Unauthorized cancellation',
            },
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

        await assertRejectedCancellation(
            {
                reason: 'Admin cancellation attempt',
            },
            404,
            'Ride not found',
            {
                headers: authHeaders(admin.id),
            },
        );
    });

    // ========================================
    // Lifecycle restrictions
    // ========================================

    for (const status of [
        'booked',
        'in_progress',
        'completed',
        'expired',
    ]) {
        it(`rejects cancellation of ${status} ride`, async () => {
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

            await assertRejectedCancellation(
                {
                    reason: 'Change in travel plans',
                },
                409,
                LIFECYCLE_MESSAGE,
                {
                    rideId: unavailableRide.id,
                },
            );
        });
    }

    it('rejects cancellation of already cancelled ride', async () => {
        const cancelledRide =
            await createRideFixture(
                driver.id,
                vehicle.id,
                {
                    status: 'cancelled',
                    departureTime:
                        futureDeparture(240),
                },
            );

        await assertRejectedCancellation(
            {
                reason: 'Attempt to replace original reason',
            },
            409,
            'Ride is already cancelled',
            {
                rideId: cancelledRide.id,
            },
        );
    });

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

        await assertRejectedCancellation(
            {},
            409,
            LIFECYCLE_MESSAGE,
        );
    });

    it('rejects cancellation of past published ride', async () => {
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

        await assertRejectedCancellation(
            {},
            409,
            'Past rides cannot be cancelled',
        );
    });

    // ========================================
    // Repeated cancellation protection
    // ========================================

    it('rejects repeated cancellation without modifying original history', async () => {
        const originalReason =
            'Original cancellation reason';

        const firstResponse = await cancelRide({
            reason: originalReason,
        });

        const cancelled =
            assertSuccessfulCancellation(firstResponse);

        const originalCancelledAt =
            cancelled.cancelledAt;

        await assertRejectedCancellation(
            {
                reason: 'Attempt to overwrite reason',
            },
            409,
            'Ride is already cancelled',
        );

        const stored = await rides().findOne({
            _id: ride.ride._id,
        });

        assert.equal(
            stored.cancellationReason,
            originalReason,
        );

        assert.equal(
            stored.cancelledAt.toISOString(),
            originalCancelledAt,
        );

        assert.equal(stored.status, 'cancelled');

        assert.equal(stored.availableSeats, 0);

        assert.equal(
            await rides().countDocuments(),
            1,
        );
    });
});
