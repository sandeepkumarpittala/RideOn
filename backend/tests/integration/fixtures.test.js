
import {
    describe,
    test,
    before,
    after,
    beforeEach,
} from 'node:test';

import assert from 'node:assert/strict';

import bcrypt from 'bcrypt';

import mongoose from 'mongoose';

import {
    startTestDatabase,
    stopTestDatabase,
    clearTestDatabase,
} from '../setup/database.js';

import {
    TEST_PASSWORD,
    buildUserPayload,
    buildVehiclePayload,
    buildRidePayload,
    futureDeparture,
    createUserFixture,
    createVehicleFixture,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

describe('Ride On reusable test fixtures', () => {

    before(async () => {
        await startTestDatabase();
    });

    beforeEach(async () => {
        await clearTestDatabase();
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('generates unique user emails', () => {
        const first = buildUserPayload();

        const second = buildUserPayload();

        assert.notEqual(
            first.email,
            second.email,
        );

        assert.equal(
            first.password,
            TEST_PASSWORD,
        );
    });

    test('supports user payload overrides', () => {
        const payload = buildUserPayload({
            name: 'Custom Test User',
        });

        assert.equal(
            payload.name,
            'Custom Test User',
        );
    });

    test('generates unique vehicle registration numbers', () => {
        const first = buildVehiclePayload();

        const second = buildVehiclePayload();

        assert.notEqual(
            first.registrationNumber,
            second.registrationNumber,
        );

        assert.match(
            first.registrationNumber,
            /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/,
        );

        assert.equal(
            first.passengerCapacity,
            1,
        );
    });

    test('generates future departure timestamps', () => {
        const departure = futureDeparture(60);

        assert.ok(
            new Date(departure).getTime() >
            Date.now(),
        );
    });

    test('generates ride request payload', () => {
        const vehicleId =
            new mongoose.Types.ObjectId();

        const payload =
            buildRidePayload(vehicleId);

        assert.equal(
            payload.vehicle,
            String(vehicleId),
        );

        assert.notEqual(
            payload.origin.address,
            payload.destination.address,
        );

        assert.equal(payload.price, 40);

        assert.ok(
            new Date(payload.departureTime)
                .getTime() > Date.now(),
        );
    });

    test('creates user with bcrypt password hash', async () => {
        const fixture =
            await createUserFixture();

        const storedUser =
            await mongoose.connection.db
                .collection('users')
                .findOne({
                    _id: fixture.user._id,
                });

        assert.ok(storedUser);

        assert.notEqual(
            storedUser.password,
            fixture.password,
        );

        assert.equal(
            await bcrypt.compare(
                fixture.password,
                storedUser.password,
            ),
            true,
        );

        assert.equal(storedUser.role, 'user');

        assert.equal(storedUser.isActive, true);
    });

    test('creates independent user accounts', async () => {
        const first =
            await createUserFixture();

        const second =
            await createUserFixture();

        assert.notEqual(
            first.id,
            second.id,
        );

        assert.notEqual(
            first.email,
            second.email,
        );
    });

    test('creates inactive user fixture', async () => {
        const fixture =
            await createUserFixture({
                isActive: false,
            });

        assert.equal(
            fixture.user.isActive,
            false,
        );
    });

    test('creates vehicle with correct owner', async () => {
        const owner =
            await createUserFixture();

        const fixture =
            await createVehicleFixture(
                owner.id,
            );

        assert.equal(
            String(fixture.vehicle.owner),
            owner.id,
        );

        assert.equal(
            fixture.vehicle.passengerCapacity,
            1,
        );

        assert.equal(
            fixture.vehicle.isActive,
            true,
        );
    });

    test('creates separate vehicles for different owners', async () => {
        const firstUser =
            await createUserFixture();

        const secondUser =
            await createUserFixture();

        const firstVehicle =
            await createVehicleFixture(
                firstUser.id,
            );

        const secondVehicle =
            await createVehicleFixture(
                secondUser.id,
            );

        assert.notEqual(
            firstVehicle.id,
            secondVehicle.id,
        );

        assert.notEqual(
            String(firstVehicle.vehicle.owner),
            String(secondVehicle.vehicle.owner),
        );
    });

    test('clears previous fixtures before each test', async () => {
        for (const name of [
            'users',
            'vehicles',
            'rides',
        ]) {
            assert.equal(
                await mongoose.connection.db
                    .collection(name)
                    .countDocuments(),
                0,
            );
        }
    });

    test('validates successful API responses', () => {
        assertSuccessResponse({
            status: 201,

            body: {
                success: true,
            },
        }, 201);

        assert.throws(() => {
            assertSuccessResponse({
                status: 500,

                body: {
                    success: false,
                },
            });
        });
    });

    test('validates failed API responses', () => {
        assertErrorResponse({
            status: 401,

            body: {
                success: false,

                message: 'Unauthorized',
            },
        }, 401, 'Unauthorized');
    });

    test('detects nested sensitive fields', () => {
        assert.throws(() => {
            assertNoSensitiveFields({
                data: {
                    users: [
                        {
                            password: 'private-value',
                        },
                    ],
                },
            });
        }, /Sensitive field exposed/);
    });

    test('allows token only in expected authentication response', () => {
        assertNoSensitiveFields({
            success: true,

            data: {
                token: 'synthetic-test-token',

                user: {
                    name: 'Test User',
                },
            },
        }, {
            allowToken: true,
        });

        assert.throws(() => {
            assertNoSensitiveFields({
                data: {
                    token: 'unexpected-token',
                },
            });
        }, /Unexpected token/);

        assert.throws(() => {
            assertNoSensitiveFields({
                data: {
                    user: {
                        token: 'unexpected-token',
                    },
                },
            }, {
                allowToken: true,
            });
        }, /Unexpected token/);
    });

    test('accepts safe nested response data', () => {
        assertNoSensitiveFields({
            success: true,

            data: {
                rides: [
                    {
                        price: 40,

                        driver: {
                            name: 'Test Driver',
                        },

                        vehicle: {
                            brand: 'Honda',
                        },
                    },
                ],
            },
        });
    });
});
