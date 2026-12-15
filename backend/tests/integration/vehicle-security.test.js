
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
    buildVehiclePayload,
    buildRidePayload,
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
let owner;
let otherUser;
let ownerHeaders;
let otherHeaders;
let fixture;

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

const rides = () =>
    mongoose.connection.db.collection('rides');

const getStoredVehicle = () =>
    vehicles().findOne({
        _id: fixture.vehicle._id,
    });

// Verify that a rejected request did not
// modify the original vehicle.
const assertVehicleUnchanged = async (before) => {
    const after = await getStoredVehicle();

    assert.deepEqual(after, before);
};

// Create an isolated ride fixture.
// Booking endpoints are not required.
const createRideFixture = async (status) => {
    const { default: Ride } =
        await import('../../dist/models/ride.model.js');

    const payload = buildRidePayload(fixture.id);

    return Ride.create({
        ...payload,

        driver: owner.id,

        totalSeats: 1,

        availableSeats:
            status === 'published' ? 1 : 0,

        status,

        ...(status === 'cancelled'
            ? {
                cancelledAt: new Date(),
                cancellationReason:
                    'Automated security test',
            }
            : {}),
    });
};

describe('Vehicle ownership and security API', () => {

    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        owner = await createUserFixture();

        otherUser = await createUserFixture();

        ownerHeaders = authHeaders(owner.id);

        otherHeaders = authHeaders(otherUser.id);

        fixture = await createVehicleFixture(
            owner.id,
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
    // AUTHENTICATION SECURITY
    // ========================================

    test('rejects unauthenticated vehicle requests', async () => {
        const before = await getStoredVehicle();

        const responses = [
            await request(app)
                .get('/api/vehicles'),

            await request(app)
                .get(`/api/vehicles/${fixture.id}`),

            await request(app)
                .post('/api/vehicles')
                .send(buildVehiclePayload()),

            await request(app)
                .patch(`/api/vehicles/${fixture.id}`)
                .send({ color: 'Red' }),

            await request(app)
                .delete(`/api/vehicles/${fixture.id}`),
        ];

        for (const response of responses) {
            assertErrorResponse(response, 401);

            assertNoSensitiveFields(response.body);
        }

        await assertVehicleUnchanged(before);

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );
    });

    test('rejects inactive user access', async () => {
        const inactive =
            await createUserFixture({
                isActive: false,
            });

        const response = await request(app)
            .get('/api/vehicles')
            .set(authHeaders(inactive.id));

        assertErrorResponse(response, 403);

        assertNoSensitiveFields(response.body);
    });

    // ========================================
    // OWNERSHIP SECURITY
    // ========================================

    test('returns independent vehicle lists for different owners', async () => {
        const otherVehicle =
            await createVehicleFixture(
                otherUser.id,
            );

        const first = await request(app)
            .get('/api/vehicles')
            .set(ownerHeaders);

        const second = await request(app)
            .get('/api/vehicles')
            .set(otherHeaders);

        assertSuccessResponse(first, 200);
        assertSuccessResponse(second, 200);

        assertNoSensitiveFields(first.body);
        assertNoSensitiveFields(second.body);

        assert.equal(first.body.data.count, 1);

        assert.equal(second.body.data.count, 1);

        assert.equal(
            first.body.data.vehicles[0]._id,
            fixture.id,
        );

        assert.equal(
            second.body.data.vehicles[0]._id,
            otherVehicle.id,
        );
    });

    test('prevents reading another users vehicle', async () => {
        const response = await request(app)
            .get(`/api/vehicles/${fixture.id}`)
            .set(otherHeaders);

        assertErrorResponse(
            response,
            404,
            'Vehicle not found',
        );

        assertNoSensitiveFields(response.body);
    });

    test('prevents updating another users vehicle', async () => {
        const before = await getStoredVehicle();

        const response = await request(app)
            .patch(`/api/vehicles/${fixture.id}`)
            .set(otherHeaders)
            .send({
                color: 'Red',
            });

        assertErrorResponse(
            response,
            404,
            'Vehicle not found',
        );

        assertNoSensitiveFields(response.body);

        await assertVehicleUnchanged(before);
    });

    test('prevents deleting another users vehicle', async () => {
        const before = await getStoredVehicle();

        const response = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(otherHeaders);

        assertErrorResponse(
            response,
            404,
            'Vehicle not found',
        );

        assertNoSensitiveFields(response.body);

        await assertVehicleUnchanged(before);
    });

    // ========================================
    // MASS ASSIGNMENT PROTECTION
    // ========================================

    test('rejects injected ownership during creation', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(ownerHeaders)
            .send(
                buildVehiclePayload({
                    owner: otherUser.id,
                }),
            );

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );
    });

    test('prevents vehicle ownership reassignment', async () => {
        const before = await getStoredVehicle();

        const response = await request(app)
            .patch(`/api/vehicles/${fixture.id}`)
            .set(ownerHeaders)
            .send({
                owner: otherUser.id,
            });

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        await assertVehicleUnchanged(before);
    });

    test('rejects direct modification of protected fields', async () => {
        const before = await getStoredVehicle();

        const forbiddenUpdates = [
            { isActive: false },
            { rideRevision: 100 },
            { _id: otherUser.id },
            { createdAt: new Date().toISOString() },
            { updatedAt: new Date().toISOString() },
        ];

        for (const payload of forbiddenUpdates) {
            const response = await request(app)
                .patch(`/api/vehicles/${fixture.id}`)
                .set(ownerHeaders)
                .send(payload);

            assertErrorResponse(response, 400);

            assertNoSensitiveFields(response.body);

            await assertVehicleUnchanged(before);
        }
    });

    // ========================================
    // REGISTRATION SECURITY
    // ========================================

    test('prevents duplicate registration across different owners', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(otherHeaders)
            .send(
                buildVehiclePayload({
                    registrationNumber:
                        fixture.vehicle
                            .registrationNumber,
                }),
            );

        assertErrorResponse(
            response,
            409,
            'Vehicle registration number is already registered',
        );

        assertNoSensitiveFields(response.body);

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );
    });

    test('prevents reuse of inactive vehicle registration', async () => {
        const removed = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(ownerHeaders);

        assertSuccessResponse(removed, 200);

        const response = await request(app)
            .post('/api/vehicles')
            .set(otherHeaders)
            .send(
                buildVehiclePayload({
                    registrationNumber:
                        fixture.vehicle
                            .registrationNumber,
                }),
            );

        assertErrorResponse(response, 409);

        assertNoSensitiveFields(response.body);

        const stored = await getStoredVehicle();

        assert.equal(stored.isActive, false);

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );
    });

    // ========================================
    // INACTIVE VEHICLE SECURITY
    // ========================================

    test('prevents updating a removed vehicle', async () => {
        const removed = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(ownerHeaders);

        assertSuccessResponse(removed, 200);

        const before = await getStoredVehicle();

        const response = await request(app)
            .patch(`/api/vehicles/${fixture.id}`)
            .set(ownerHeaders)
            .send({
                color: 'Red',
            });

        assertErrorResponse(
            response,
            404,
            'Vehicle not found',
        );

        assertNoSensitiveFields(response.body);

        await assertVehicleUnchanged(before);
    });

    // ========================================
    // RIDE BUSINESS RULE SECURITY
    // ========================================

    for (const status of [
        'published',
        'booked',
        'in_progress',
    ]) {
        test(`prevents vehicle removal with ${status} ride`, async () => {
            const ride =
                await createRideFixture(status);

            const beforeVehicle =
                await getStoredVehicle();

            const beforeRide =
                await rides().findOne({
                    _id: ride._id,
                });

            const response = await request(app)
                .delete(`/api/vehicles/${fixture.id}`)
                .set(ownerHeaders);

            assertErrorResponse(
                response,
                409,
                'Vehicle cannot be removed while it has upcoming or active rides. Resolve those rides first.',
            );

            assertNoSensitiveFields(response.body);

            await assertVehicleUnchanged(
                beforeVehicle,
            );

            const afterRide =
                await rides().findOne({
                    _id: ride._id,
                });

            assert.deepEqual(
                afterRide,
                beforeRide,
            );
        });
    }

    test('allows vehicle removal while preserving cancelled ride history', async () => {
        const ride =
            await createRideFixture('cancelled');

        const beforeRide =
            await rides().findOne({
                _id: ride._id,
            });

        const response = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(ownerHeaders);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        const stored = await getStoredVehicle();

        assert.ok(stored);

        assert.equal(stored.isActive, false);

        assert.equal(stored.rideRevision, 1);

        const afterRide =
            await rides().findOne({
                _id: ride._id,
            });

        assert.deepEqual(
            afterRide,
            beforeRide,
        );

        assert.equal(
            String(afterRide.vehicle),
            fixture.id,
        );
    });
});
