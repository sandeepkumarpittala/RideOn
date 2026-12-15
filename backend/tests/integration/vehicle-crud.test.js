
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
let headers;

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

describe('Vehicle CRUD API', () => {

    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        owner = await createUserFixture();

        headers = authHeaders(owner.id);
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // CREATE VEHICLE
    // ========================================

    test('registers a valid vehicle', async () => {
        const payload = buildVehiclePayload();

        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(payload);

        assertSuccessResponse(response, 201);

        assertNoSensitiveFields(response.body);

        const vehicle =
            response.body.data.vehicle;

        assert.equal(vehicle.owner, owner.id);

        assert.equal(vehicle.brand, payload.brand);

        assert.equal(
            vehicle.registrationNumber,
            payload.registrationNumber,
        );

        assert.equal(vehicle.passengerCapacity, 1);

        assert.equal(vehicle.isActive, true);

        const stored = await vehicles().findOne({
            _id: new mongoose.Types.ObjectId(
                vehicle._id,
            ),
        });

        assert.ok(stored);

        assert.equal(
            String(stored.owner),
            owner.id,
        );

        assert.equal(stored.rideRevision, 0);
    });

    test('normalizes vehicle registration number', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(
                buildVehiclePayload({
                    registrationNumber:
                        'ts-00 zz 1234',
                }),
            );

        assertSuccessResponse(response, 201);

        assertNoSensitiveFields(response.body);

        assert.equal(
            response.body.data.vehicle
                .registrationNumber,

            'TS00ZZ1234',
        );
    });

    test('defaults passenger capacity to one', async () => {
        const payload = buildVehiclePayload();

        delete payload.passengerCapacity;

        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(payload);

        assertSuccessResponse(response, 201);

        assertNoSensitiveFields(response.body);

        assert.equal(
            response.body.data.vehicle
                .passengerCapacity,
            1,
        );
    });

    test('rejects duplicate registration number', async () => {
        const existing =
            await createVehicleFixture(owner.id);

        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(
                buildVehiclePayload({
                    registrationNumber:
                        existing.vehicle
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

    test('rejects invalid vehicle type', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(
                buildVehiclePayload({
                    vehicleType: 'car',
                }),
            );

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await vehicles().countDocuments(),
            0,
        );
    });

    test('rejects invalid registration number', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(
                buildVehiclePayload({
                    registrationNumber: 'INVALID',
                }),
            );

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await vehicles().countDocuments(),
            0,
        );
    });

    test('rejects passenger capacity greater than one', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send(
                buildVehiclePayload({
                    passengerCapacity: 2,
                }),
            );

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await vehicles().countDocuments(),
            0,
        );
    });

    test('rejects missing vehicle fields', async () => {
        const response = await request(app)
            .post('/api/vehicles')
            .set(headers)
            .send({});

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await vehicles().countDocuments(),
            0,
        );
    });

    // ========================================
    // RETRIEVE VEHICLES
    // ========================================

    test('returns empty vehicle list for a new user', async () => {
        const response = await request(app)
            .get('/api/vehicles')
            .set(headers);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        assert.equal(
            response.body.data.count,
            0,
        );

        assert.deepEqual(
            response.body.data.vehicles,
            [],
        );
    });

    test('returns active vehicles and excludes inactive vehicles', async () => {
        const first =
            await createVehicleFixture(owner.id);

        const second =
            await createVehicleFixture(owner.id);

        await createVehicleFixture(owner.id, {
            isActive: false,
        });

        const response = await request(app)
            .get('/api/vehicles')
            .set(headers);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        const data = response.body.data;

        assert.equal(data.count, 2);

        assert.equal(data.vehicles.length, 2);

        assert.deepEqual(
            data.vehicles
                .map(vehicle => vehicle._id)
                .sort(),

            [first.id, second.id].sort(),
        );

        assert.ok(
            data.vehicles.every(
                vehicle => vehicle.isActive,
            ),
        );
    });

    test('retrieves a specific owned vehicle', async () => {
        const fixture =
            await createVehicleFixture(owner.id);

        const response = await request(app)
            .get(`/api/vehicles/${fixture.id}`)
            .set(headers);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        assert.equal(
            response.body.data.vehicle._id,
            fixture.id,
        );

        assert.equal(
            response.body.data.vehicle.owner,
            owner.id,
        );
    });

    test('rejects malformed vehicle identifier', async () => {
        const response = await request(app)
            .get('/api/vehicles/invalid-id')
            .set(headers);

        assertErrorResponse(
            response,
            400,
            'Invalid vehicle ID',
        );

        assertNoSensitiveFields(response.body);
    });

    test('returns 404 for nonexistent vehicle', async () => {
        const id = new mongoose.Types.ObjectId();

        const response = await request(app)
            .get(`/api/vehicles/${id}`)
            .set(headers);

        assertErrorResponse(
            response,
            404,
            'Vehicle not found',
        );

        assertNoSensitiveFields(response.body);
    });

    // ========================================
    // UPDATE VEHICLE
    // ========================================

    test('updates an owned vehicle', async () => {
        const fixture =
            await createVehicleFixture(owner.id);

        const response = await request(app)
            .patch(`/api/vehicles/${fixture.id}`)
            .set(headers)
            .send({
                color: 'Blue',
                modelName: 'Shine 125',
            });

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        const vehicle =
            response.body.data.vehicle;

        assert.equal(vehicle.color, 'Blue');

        assert.equal(
            vehicle.modelName,
            'Shine 125',
        );

        assert.equal(vehicle.owner, owner.id);

        const stored = await vehicles().findOne({
            _id: fixture.vehicle._id,
        });

        assert.equal(stored.color, 'Blue');

        assert.equal(
            stored.modelName,
            'Shine 125',
        );

        assert.equal(
            stored.registrationNumber,
            fixture.vehicle.registrationNumber,
        );
    });

    test('rejects empty vehicle update', async () => {
        const fixture =
            await createVehicleFixture(owner.id);

        const beforeUpdate =
            await vehicles().findOne({
                _id: fixture.vehicle._id,
            });

        const response = await request(app)
            .patch(`/api/vehicles/${fixture.id}`)
            .set(headers)
            .send({});

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        const afterUpdate =
            await vehicles().findOne({
                _id: fixture.vehicle._id,
            });

        assert.deepEqual(
            afterUpdate,
            beforeUpdate,
        );
    });

    test('rejects duplicate registration during update', async () => {
        const first =
            await createVehicleFixture(owner.id);

        const second =
            await createVehicleFixture(owner.id);

        const beforeUpdate =
            await vehicles().findOne({
                _id: second.vehicle._id,
            });

        const response = await request(app)
            .patch(`/api/vehicles/${second.id}`)
            .set(headers)
            .send({
                registrationNumber:
                    first.vehicle.registrationNumber,
            });

        assertErrorResponse(
            response,
            409,
            'Vehicle registration number is already registered',
        );

        assertNoSensitiveFields(response.body);

        const afterUpdate =
            await vehicles().findOne({
                _id: second.vehicle._id,
            });

        assert.deepEqual(
            afterUpdate,
            beforeUpdate,
        );
    });

    // ========================================
    // SOFT DELETE VEHICLE
    // ========================================

    test('soft deletes an owned vehicle', async () => {
        const fixture =
            await createVehicleFixture(owner.id);

        const response = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(headers);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        assert.equal(
            response.body.message,
            'Vehicle removed successfully',
        );

        const stored = await vehicles().findOne({
            _id: fixture.vehicle._id,
        });

        assert.ok(stored);

        assert.equal(stored.isActive, false);

        assert.equal(stored.rideRevision, 1);

        assert.equal(
            await vehicles().countDocuments(),
            1,
        );

        const list = await request(app)
            .get('/api/vehicles')
            .set(headers);

        assertSuccessResponse(list, 200);

        assertNoSensitiveFields(list.body);

        assert.equal(list.body.data.count, 0);

        const detail = await request(app)
            .get(`/api/vehicles/${fixture.id}`)
            .set(headers);

        assertErrorResponse(detail, 404);

        assertNoSensitiveFields(detail.body);
    });

    test('rejects repeated vehicle deletion', async () => {
        const fixture =
            await createVehicleFixture(owner.id);

        const first = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(headers);

        assertSuccessResponse(first, 200);

        assertNoSensitiveFields(first.body);

        const beforeRetry =
            await vehicles().findOne({
                _id: fixture.vehicle._id,
            });

        const second = await request(app)
            .delete(`/api/vehicles/${fixture.id}`)
            .set(headers);

        assertErrorResponse(
            second,
            404,
            'Vehicle not found',
        );

        assertNoSensitiveFields(second.body);

        const afterRetry =
            await vehicles().findOne({
                _id: fixture.vehicle._id,
            });

        assert.deepEqual(
            afterRetry,
            beforeRetry,
        );
    });
});
