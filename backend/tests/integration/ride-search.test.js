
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
    createRideFixture,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let driver;
let vehicle;
let fixtures;
let baseTime;

const rides = () =>
    mongoose.connection.db.collection('rides');

const users = () =>
    mongoose.connection.db.collection('users');

const vehicles = () =>
    mongoose.connection.db.collection('vehicles');

const departure = (minutes) =>
    new Date(
        baseTime + minutes * 60 * 1000,
    ).toISOString();

const istDate = (timestamp) =>
    new Date(
        timestamp + 330 * 60 * 1000,
    ).toISOString().slice(0, 10);

const search = (query = {}) =>
    request(app)
        .get('/api/rides')
        .query(query);

const assertSearchSuccess = (response) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Rides retrieved successfully',
    );

    assertNoSensitiveFields(response.body);

    const data = response.body.data;

    assert.ok(Array.isArray(data.rides));
    assert.ok(data.pagination);

    return data;
};

const assertIds = (data, expected) => {
    assert.deepEqual(
        data.rides.map((ride) => ride._id),
        expected.map((fixture) => fixture.id),
    );
};

const createRide = (overrides = {}) =>
    createRideFixture(
        driver.id,
        vehicle.id,
        overrides,
    );

const seedSearchRides = async () => {
    const definitions = [
        {
            origin: {
                address: 'Kukatpally, Hyderabad',
            },
            destination: {
                address: 'HITEC City, Hyderabad',
            },
            price: 40,
            departureTime: departure(120),
        },
        {
            origin: {
                address: 'Kukatpally, Hyderabad',
            },
            destination: {
                address: 'Gachibowli, Hyderabad',
            },
            price: 60,
            departureTime: departure(180),
        },
        {
            origin: {
                address: 'Ameerpet, Hyderabad',
            },
            destination: {
                address: 'HITEC City, Hyderabad',
            },
            price: 50,
            departureTime: departure(240),
        },
        {
            origin: {
                address: 'Miyapur, Hyderabad',
            },
            destination: {
                address: 'Gachibowli, Hyderabad',
            },
            price: 30,
            departureTime: departure(300),
        },
        {
            origin: {
                address: 'Kukatpally, Hyderabad',
            },
            destination: {
                address: 'HITEC City, Hyderabad',
            },
            price: 25,
            departureTime: departure(360),
        },
    ];

    const result = [];

    for (const definition of definitions) {
        result.push(
            await createRide(definition),
        );
    }

    return result;
};

describe('Ride search API', () => {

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

        baseTime = Date.now();

        fixtures = await seedSearchRides();
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Search and location filtering
    // ========================================

    test('returns available rides without authentication', async () => {
        const data = assertSearchSuccess(
            await search(),
        );

        assertIds(data, fixtures);

        assert.equal(
            data.pagination.totalRides,
            5,
        );

        assert.equal(
            await rides().countDocuments(),
            5,
        );
    });

    test('filters rides by pickup location', async () => {
        const data = assertSearchSuccess(
            await search({
                pickup: 'Kukatpally',
            }),
        );

        assertIds(data, [
            fixtures[0],
            fixtures[1],
            fixtures[4],
        ]);

        assert.equal(
            data.pagination.totalRides,
            3,
        );
    });

    test('filters rides by destination', async () => {
        const data = assertSearchSuccess(
            await search({
                destination: 'Gachibowli',
            }),
        );

        assertIds(data, [
            fixtures[1],
            fixtures[3],
        ]);
    });

    test('combines pickup and destination filters', async () => {
        const data = assertSearchSuccess(
            await search({
                pickup: 'Kukatpally',
                destination: 'HITEC City',
            }),
        );

        assertIds(data, [
            fixtures[0],
            fixtures[4],
        ]);
    });

    test('supports case-insensitive partial location search', async () => {
        const data = assertSearchSuccess(
            await search({
                pickup: 'kUKat',
                destination: 'hitec',
            }),
        );

        assertIds(data, [
            fixtures[0],
            fixtures[4],
        ]);
    });

    test('returns empty results for unmatched locations', async () => {
        const data = assertSearchSuccess(
            await search({
                pickup: 'Nonexistent Location',
            }),
        );

        assert.deepEqual(data.rides, []);

        assert.equal(
            data.pagination.totalRides,
            0,
        );

        assert.equal(
            data.pagination.totalPages,
            0,
        );
    });

    test('treats regular expression characters as literal text', async () => {
        const data = assertSearchSuccess(
            await search({
                pickup: '.*',
            }),
        );

        assert.deepEqual(data.rides, []);

        assert.equal(
            data.pagination.totalRides,
            0,
        );

        const literalRide = await createRide({
            origin: {
                address: 'Stop (A), Hyderabad',
            },
            departureTime: departure(420),
        });

        const literalData = assertSearchSuccess(
            await search({
                pickup: '(A)',
            }),
        );

        assertIds(literalData, [
            literalRide,
        ]);
    });

    // ========================================
    // Sorting
    // ========================================

    test('sorts departure time in ascending order by default', async () => {
        const data = assertSearchSuccess(
            await search(),
        );

        assertIds(data, fixtures);
    });

    test('sorts departure time in descending order', async () => {
        const data = assertSearchSuccess(
            await search({
                sortBy: 'departureTime',
                sortOrder: 'desc',
            }),
        );

        assertIds(
            data,
            [...fixtures].reverse(),
        );
    });

    test('sorts ride price in ascending order', async () => {
        const data = assertSearchSuccess(
            await search({
                sortBy: 'price',
                sortOrder: 'asc',
            }),
        );

        assertIds(data, [
            fixtures[4],
            fixtures[3],
            fixtures[0],
            fixtures[2],
            fixtures[1],
        ]);

        assert.deepEqual(
            data.rides.map((ride) => ride.price),
            [25, 30, 40, 50, 60],
        );
    });

    test('sorts ride price in descending order', async () => {
        const data = assertSearchSuccess(
            await search({
                sortBy: 'price',
                sortOrder: 'desc',
            }),
        );

        assert.deepEqual(
            data.rides.map((ride) => ride.price),
            [60, 50, 40, 30, 25],
        );
    });

    test('uses ride ID as deterministic sorting tie-breaker', async () => {
        const extra = await createRide({
            price: 40,
            departureTime: departure(420),
        });

        const data = assertSearchSuccess(
            await search({
                sortBy: 'price',
                sortOrder: 'asc',
            }),
        );

        const equalPriceIds = data.rides
            .filter((ride) => ride.price === 40)
            .map((ride) => ride._id);

        assert.deepEqual(
            equalPriceIds,
            [fixtures[0].id, extra.id].sort(),
        );
    });

    // ========================================
    // Pagination
    // ========================================

    test('returns correct default pagination metadata', async () => {
        const data = assertSearchSuccess(
            await search(),
        );

        assert.deepEqual(data.pagination, {
            page: 1,
            limit: 10,
            totalRides: 5,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
        });
    });

    test('returns first page with correct pagination metadata', async () => {
        const data = assertSearchSuccess(
            await search({
                page: 1,
                limit: 2,
            }),
        );

        assertIds(data, [
            fixtures[0],
            fixtures[1],
        ]);

        assert.deepEqual(data.pagination, {
            page: 1,
            limit: 2,
            totalRides: 5,
            totalPages: 3,
            hasNextPage: true,
            hasPreviousPage: false,
        });
    });

    test('returns middle and final pages without duplicate rides', async () => {
        const middle = assertSearchSuccess(
            await search({
                page: 2,
                limit: 2,
            }),
        );

        const final = assertSearchSuccess(
            await search({
                page: 3,
                limit: 2,
            }),
        );

        assertIds(middle, [
            fixtures[2],
            fixtures[3],
        ]);

        assertIds(final, [
            fixtures[4],
        ]);

        assert.equal(
            middle.pagination.hasNextPage,
            true,
        );

        assert.equal(
            middle.pagination.hasPreviousPage,
            true,
        );

        assert.equal(
            final.pagination.hasNextPage,
            false,
        );

        assert.equal(
            final.pagination.hasPreviousPage,
            true,
        );

        const combinedIds = [
            ...middle.rides,
            ...final.rides,
        ].map((ride) => ride._id);

        assert.equal(
            new Set(combinedIds).size,
            combinedIds.length,
        );
    });

    test('returns empty results beyond final page', async () => {
        const data = assertSearchSuccess(
            await search({
                page: 4,
                limit: 2,
            }),
        );

        assert.deepEqual(data.rides, []);

        assert.equal(
            data.pagination.totalRides,
            5,
        );

        assert.equal(
            data.pagination.totalPages,
            3,
        );

        assert.equal(
            data.pagination.hasNextPage,
            false,
        );
    });

    // ========================================
    // IST date filtering
    // ========================================

    test('filters rides using exact IST calendar boundaries', async () => {
        const day = istDate(
            baseTime + 3 * 24 * 60 * 60 * 1000,
        );

        const start = new Date(
            `${day}T00:00:00+05:30`,
        ).getTime();

        const end =
            start + 24 * 60 * 60 * 1000;

        await createRide({
            departureTime:
                new Date(start - 1).toISOString(),
        });

        const first = await createRide({
            departureTime:
                new Date(start).toISOString(),
        });

        const last = await createRide({
            departureTime:
                new Date(end - 1).toISOString(),
        });

        await createRide({
            departureTime:
                new Date(end).toISOString(),
        });

        const data = assertSearchSuccess(
            await search({
                date: day,
            }),
        );

        assertIds(data, [first, last]);

        assert.equal(
            data.pagination.totalRides,
            2,
        );
    });

    test('rejects travel dates in the past', async () => {
        const yesterday = istDate(
            baseTime - 24 * 60 * 60 * 1000,
        );

        const response = await search({
            date: yesterday,
        });

        assertErrorResponse(
            response,
            400,
            'Travel date cannot be in the past',
        );

        assertNoSensitiveFields(response.body);
    });

    // ========================================
    // Public ride visibility
    // ========================================

    test('excludes unavailable and non-published rides', async () => {
        const statuses = [
            'booked',
            'in_progress',
            'completed',
            'cancelled',
            'expired',
        ];

        for (
            const [index, status]
            of statuses.entries()
        ) {
            await createRide({
                status,
                departureTime:
                    departure(480 + index * 60),
            });
        }

        await createRide({
            status: 'published',
            availableSeats: 0,
            departureTime: departure(900),
        });

        await createRide({
            status: 'published',
            departureTime: departure(-60),
        });

        const data = assertSearchSuccess(
            await search(),
        );

        assertIds(data, fixtures);

        assert.equal(
            data.pagination.totalRides,
            5,
        );

        assert.equal(
            await rides().countDocuments(),
            12,
        );
    });

    test('excludes rides belonging to inactive drivers', async () => {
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

        const data = assertSearchSuccess(
            await search(),
        );

        assert.deepEqual(data.rides, []);

        assert.equal(
            data.pagination.totalRides,
            0,
        );

        assert.equal(
            await rides().countDocuments(),
            5,
        );
    });

    test('excludes rides using inactive vehicles', async () => {
        await vehicles().updateOne(
            {
                _id: vehicle.vehicle._id,
            },
            {
                $set: {
                    isActive: false,
                },
            },
        );

        const data = assertSearchSuccess(
            await search(),
        );

        assert.deepEqual(data.rides, []);

        assert.equal(
            data.pagination.totalRides,
            0,
        );
    });

    test('excludes rides with inconsistent vehicle ownership', async () => {
        const otherDriver =
            await createUserFixture();

        const otherVehicle =
            await createVehicleFixture(
                otherDriver.id,
            );

        // Deliberately inconsistent synthetic fixture.
        await createRideFixture(
            driver.id,
            otherVehicle.id,
            {
                departureTime: departure(420),
            },
        );

        const data = assertSearchSuccess(
            await search(),
        );

        assertIds(data, fixtures);

        assert.equal(
            data.pagination.totalRides,
            5,
        );

        assert.equal(
            await rides().countDocuments(),
            6,
        );
    });

    // ========================================
    // Public data privacy
    // ========================================

    test('returns only allowed public driver and vehicle fields', async () => {
        const data = assertSearchSuccess(
            await search(),
        );

        assert.equal(data.rides.length, 5);

        for (const ride of data.rides) {
            assert.deepEqual(
                Object.keys(ride.driver).sort(),
                ['_id', 'name'].sort(),
            );

            assert.deepEqual(
                Object.keys(ride.vehicle).sort(),
                [
                    '_id',
                    'vehicleType',
                    'brand',
                    'modelName',
                    'color',
                ].sort(),
            );

            assert.equal(
                ride.driver._id,
                driver.id,
            );

            assert.equal(
                ride.driver.name,
                driver.user.name,
            );

            assert.equal(
                ride.vehicle._id,
                vehicle.id,
            );

            assert.equal(
                ride.driver.email,
                undefined,
            );

            assert.equal(
                ride.driver.phone,
                undefined,
            );

            assert.equal(
                ride.vehicle.registrationNumber,
                undefined,
            );

            assert.equal(
                ride.vehicle.owner,
                undefined,
            );

            assert.equal(
                ride.vehicle.rideRevision,
                undefined,
            );
        }
    });

    // ========================================
    // Search query validation
    // ========================================

    test('rejects invalid and unsupported search parameters', async () => {
        const invalidQueries = [
            { page: 0 },
            { page: -1 },
            { page: 1.5 },
            { page: 10001 },
            { limit: 0 },
            { limit: 51 },
            { limit: 'invalid' },
            { sortBy: 'password' },
            { sortOrder: 'invalid' },
            { pickup: 'A' },
            { pickup: 'A'.repeat(101) },
            { destination: 'A' },
            { destination: 'A'.repeat(101) },
            { date: 'invalid-date' },
            { date: '2026-02-30' },
            { status: 'cancelled' },
            {
                pickup: 'Kukatpally',
                destination: 'kukatpally',
            },
        ];

        const before = await rides()
            .find({})
            .sort({ _id: 1 })
            .toArray();

        for (const query of invalidQueries) {
            const response = await search(query);

            assertErrorResponse(
                response,
                400,
                'Validation failed',
            );

            assertNoSensitiveFields(
                response.body,
            );

            assert.ok(
                Array.isArray(response.body.errors),
            );

            assert.ok(
                response.body.errors.length > 0,
            );
        }

        const after = await rides()
            .find({})
            .sort({ _id: 1 })
            .toArray();

        assert.deepEqual(after, before);
    });
});
