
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
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let driver;
let vehicle;
let ride;

const ridesCollection = () =>
    mongoose.connection.collection('rides');

const vehiclesCollection = () =>
    mongoose.connection.collection('vehicles');

const getStoredRide = async () =>
    ridesCollection().findOne({
        _id: ride.ride._id,
    });

const getStoredVehicle = async (fixture = vehicle) =>
    vehiclesCollection().findOne({
        _id: fixture.vehicle._id,
    });

const updateRide = async (payload) =>
    request(app)
        .patch(`/api/rides/${ride.id}`)
        .set(authHeaders(driver.id))
        .send(payload);

const assertUpdatedResponse = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Ride updated successfully',
    );

    assertNoSensitiveFields(response.body);

    const updatedRide = response.body.data.ride;

    assert.equal(
        updatedRide._id,
        ride.id,
    );

    return updatedRide;
};

describe('Ride update functional API', () => {
    before(async () => {
        await startTestDatabase();

        const appModule = await import(
            '../../dist/app.js'
        );

        app = appModule.default;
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
        );
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    it('updates ride price successfully', async () => {
        const original = await getStoredRide();

        const response = await updateRide({
            price: 75,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        assert.equal(updated.price, 75);

        const stored = await getStoredRide();

        assert.equal(stored.price, 75);

        assert.deepEqual(stored.origin, original.origin);

        assert.deepEqual(
            stored.destination,
            original.destination,
        );

        assert.deepEqual(
            stored.departureTime,
            original.departureTime,
        );

        assert.equal(
            await ridesCollection().countDocuments(),
            1,
        );
    });

    it('updates pickup location successfully', async () => {
        const original = await getStoredRide();

        const origin = {
            address: 'Ameerpet, Hyderabad',
        };

        const response = await updateRide({
            origin,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        assert.deepEqual(updated.origin, origin);

        const stored = await getStoredRide();

        assert.deepEqual(stored.origin, origin);

        assert.deepEqual(
            stored.destination,
            original.destination,
        );
    });

    it('updates destination successfully', async () => {
        const original = await getStoredRide();

        const destination = {
            address: 'Gachibowli, Hyderabad',
        };

        const response = await updateRide({
            destination,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        assert.deepEqual(
            updated.destination,
            destination,
        );

        const stored = await getStoredRide();

        assert.deepEqual(
            stored.destination,
            destination,
        );

        assert.deepEqual(
            stored.origin,
            original.origin,
        );
    });

    it('updates ride departure time successfully', async () => {
        const departureTime = futureDeparture(240);

        const response = await updateRide({
            departureTime,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        assert.equal(
            updated.departureTime,
            departureTime,
        );

        const stored = await getStoredRide();

        assert.equal(
            stored.departureTime.toISOString(),
            departureTime,
        );

        assert.ok(
            stored.departureTime.getTime() > Date.now(),
        );
    });

    it('updates ride description successfully', async () => {
        const description =
            'Helmet required. Please arrive five minutes early.';

        const response = await updateRide({
            description,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        assert.equal(
            updated.description,
            description,
        );

        const stored = await getStoredRide();

        assert.equal(
            stored.description,
            description,
        );
    });

    it('updates geographical coordinates successfully', async () => {
        const origin = {
            address: 'Ameerpet, Hyderabad',
            latitude: 17.4375,
            longitude: 78.4483,
        };

        const destination = {
            address: 'Gachibowli, Hyderabad',
            latitude: 17.4401,
            longitude: 78.3489,
        };

        const expectedOrigin = {
            ...origin,
            point: {
                type: 'Point',
                coordinates: [78.4483, 17.4375],
            },
        };

        const expectedDestination = {
            ...destination,
            point: {
                type: 'Point',
                coordinates: [78.3489, 17.4401],
            },
        };

        const response = await updateRide({
            origin,
            destination,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        // Verify geographic data in the API response.
        assert.deepEqual(
            updated.origin,
            expectedOrigin,
        );

        assert.deepEqual(
            updated.destination,
            expectedDestination,
        );

        // Verify geographic data persisted in MongoDB.
        const stored = await getStoredRide();

        assert.deepEqual(
            stored.origin,
            expectedOrigin,
        );

        assert.deepEqual(
            stored.destination,
            expectedDestination,
        );
    });

    it('changes ride to another active owned vehicle', async () => {
        const secondVehicle =
            await createVehicleFixture(driver.id);

        const originalVehicleBefore =
            await getStoredVehicle();

        const targetVehicleBefore =
            await getStoredVehicle(secondVehicle);

        const response = await updateRide({
            vehicle: secondVehicle.id,
        });

        const updated = assertUpdatedResponse(
            response,
        );

        assert.equal(
            updated.vehicle,
            secondVehicle.id,
        );

        const stored = await getStoredRide();

        assert.equal(
            String(stored.vehicle),
            secondVehicle.id,
        );

        assert.equal(
            String(stored.driver),
            driver.id,
        );

        const originalVehicleAfter =
            await getStoredVehicle();

        const targetVehicleAfter =
            await getStoredVehicle(secondVehicle);

        assert.deepEqual(
            originalVehicleAfter,
            originalVehicleBefore,
        );

        assert.equal(
            targetVehicleAfter.rideRevision,
            targetVehicleBefore.rideRevision + 1,
        );
    });

    it('updates multiple ride fields together', async () => {
        const payload = {
            origin: {
                address: 'Secunderabad, Hyderabad',
            },
            destination: {
                address: 'Madhapur, Hyderabad',
            },
            departureTime: futureDeparture(300),
            price: 90,
            description: 'Updated evening ride',
        };

        const response = await updateRide(payload);

        const updated = assertUpdatedResponse(
            response,
        );

        const stored = await getStoredRide();

        for (const field of [
            'origin',
            'destination',
            'price',
            'description',
        ]) {
            assert.deepEqual(
                updated[field],
                payload[field],
            );

            assert.deepEqual(
                stored[field],
                payload[field],
            );
        }

        assert.equal(
            updated.departureTime,
            payload.departureTime,
        );

        assert.equal(
            stored.departureTime.toISOString(),
            payload.departureTime,
        );
    });

    it('preserves ownership and ride lifecycle fields', async () => {
        const original = await getStoredRide();

        const response = await updateRide({
            price: 60,
        });

        assertUpdatedResponse(response);

        const stored = await getStoredRide();

        assert.deepEqual(stored._id, original._id);

        assert.deepEqual(
            stored.driver,
            original.driver,
        );

        assert.deepEqual(
            stored.vehicle,
            original.vehicle,
        );

        assert.deepEqual(
            stored.createdAt,
            original.createdAt,
        );

        assert.equal(stored.status, 'published');

        assert.equal(stored.totalSeats, 1);

        assert.equal(stored.availableSeats, 1);

        assert.equal(stored.cancelledAt, undefined);

        assert.equal(stored.expiredAt, undefined);

        assert.equal(
            stored.cancellationReason,
            undefined,
        );

        assert.ok(
            stored.updatedAt.getTime() >=
                original.updatedAt.getTime(),
        );

        const {
            price: originalPrice,
            updatedAt: originalUpdatedAt,
            ...originalFields
        } = original;

        const {
            price: storedPrice,
            updatedAt: storedUpdatedAt,
            ...storedFields
        } = stored;

        assert.deepEqual(
            storedFields,
            originalFields,
        );
    });

    it('increments vehicle revision after successful update', async () => {
        const originalVehicle =
            await getStoredVehicle();

        const response = await updateRide({
            price: 85,
        });

        assertUpdatedResponse(response);

        const storedVehicle =
            await getStoredVehicle();

        assert.equal(
            storedVehicle.rideRevision,
            originalVehicle.rideRevision + 1,
        );

        const {
            rideRevision: originalRevision,
            ...originalFields
        } = originalVehicle;

        const {
            rideRevision: storedRevision,
            ...storedFields
        } = storedVehicle;

        assert.deepEqual(
            storedFields,
            originalFields,
        );

        const storedRide = await getStoredRide();

        assert.equal(storedRide.price, 85);
    });
});
