
import {
    describe,
    test,
    before,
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

let app;
let db;

describe('Ride On testing infrastructure', () => {
    before(async () => {
        db = await startTestDatabase();

        const appModule =
            await import('../../dist/app.js');

        app = appModule.default;
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('uses the test environment', () => {
        assert.equal(
            process.env.NODE_ENV,
            'test',
        );

        assert.equal(
            process.env.MONGODB_URI,
            undefined,
        );

        assert.ok(
            process.env.JWT_SECRET.length >= 64,
        );
    });

    test('connects only to the local test database', () => {
        assertTestDatabase();

        assert.equal(
            db.databaseName,
            'rideon_test',
        );
    });

    test('database ping succeeds', async () => {
        const result = await db.command({
            ping: 1,
        });

        assert.equal(result.ok, 1);
    });

    test('replica set primary is available', async () => {
        const result = await db.command({
            hello: 1,
        });

        assert.ok(result.setName);

        assert.equal(
            result.isWritablePrimary,
            true,
        );
    });

    test('application collections are initialized', async () => {
        const collections =
            await db.listCollections().toArray();

        const names = collections.map(
            collection => collection.name,
        );

        for (const name of [
            'users',
            'vehicles',
            'rides',
        ]) {
            assert.ok(
                names.includes(name),
                `Missing collection: ${name}`,
            );
        }
    });

    test('user email unique index exists', async () => {
        const indexes =
            await db.collection('users').indexes();

        assert.ok(
            indexes.some(index =>
                index.key.email === 1 &&
                index.unique === true,
            ),
        );
    });

    test('vehicle registration unique index exists', async () => {
        const indexes =
            await db.collection('vehicles').indexes();

        assert.ok(
            indexes.some(index =>
                index.key.registrationNumber === 1 &&
                index.unique === true,
            ),
        );
    });

    test('ride conflict indexes are initialized', async () => {
        const indexes =
            await db.collection('rides').indexes();

        for (const name of [
            'unique_active_driver_departure',
            'unique_active_vehicle_departure',
        ]) {
            assert.ok(
                indexes.some(index =>
                    index.name === name &&
                    index.unique === true,
                ),
                `Missing unique index: ${name}`,
            );
        }
    });

    test('root API endpoint responds successfully', async () => {
        const response = await request(app)
            .get('/')
            .expect(200);

        assert.equal(
            response.body.success,
            true,
        );

        assert.equal(
            response.body.message,
            'Welcome to Ride On API',
        );
    });

    test('health API endpoint responds successfully', async () => {
        const response = await request(app)
            .get('/api/health')
            .expect(200);

        assert.equal(
            response.body.success,
            true,
        );

        assert.ok(response.body.timestamp);

        assert.equal(
            typeof response.body.uptime,
            'number',
        );
    });

    test('unknown API endpoint returns 404', async () => {
        const response = await request(app)
            .get('/api/unknown-test-route')
            .expect(404);

        assert.equal(
            response.body.success,
            false,
        );

        assert.equal(
            response.body.message,
            'Route not found',
        );
    });

    test('protected profile rejects unauthenticated requests', async () => {
        const response = await request(app)
            .get('/api/auth/me')
            .expect(401);

        assert.equal(
            response.body.success,
            false,
        );
    });

    test('temporary database cleanup preserves indexes', async () => {
        assertTestDatabase();

        const collection =
            db.collection('infrastructure_fixtures');

        await collection.createIndex(
            { key: 1 },
            { unique: true },
        );

        await collection.insertOne({
            key: 'cleanup-test',
        });

        assert.equal(
            await collection.countDocuments(),
            1,
        );

        await clearTestDatabase();

        assert.equal(
            await collection.countDocuments(),
            0,
        );

        const indexes =
            await collection.indexes();

        assert.ok(
            indexes.some(index =>
                index.key.key === 1 &&
                index.unique === true,
            ),
        );
    });

    test('application collections contain no test documents', async () => {
        for (const name of [
            'users',
            'vehicles',
            'rides',
        ]) {
            assert.equal(
                await db.collection(name)
                    .countDocuments(),
                0,
            );
        }
    });
});
