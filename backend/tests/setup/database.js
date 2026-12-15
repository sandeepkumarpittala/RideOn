
import assert from 'node:assert/strict';

import mongoose from 'mongoose';

import {
    MongoMemoryReplSet,
} from 'mongodb-memory-server';

import {
    configureTestEnvironment,
    TEST_DATABASE_NAME,
} from './environment.js';

let replicaSet = null;

let activeTestUri = null;

// ========================================
// Verify database isolation
// ========================================

export const assertTestDatabase = () => {
    assert.equal(
        process.env.NODE_ENV,
        'test',
        'Database operations require test environment',
    );

    assert.ok(
        replicaSet,
        'Temporary replica set is unavailable',
    );

    assert.ok(
        activeTestUri,
        'Temporary database URI is unavailable',
    );

    assert.match(
        activeTestUri,
        /^mongodb:\/\/127\.0\.0\.1:\d+\/rideon_test(?:\?|$)/,
    );

    assert.equal(
        mongoose.connection.readyState,
        1,
        'Test database is not connected',
    );

    assert.equal(
        mongoose.connection.name,
        TEST_DATABASE_NAME,
        'Unexpected database name',
    );

    assert.equal(
        mongoose.connection.host,
        '127.0.0.1',
        'Database must be hosted locally',
    );

    const expectedPort = Number(
        new URL(activeTestUri).port,
    );

    assert.equal(
        mongoose.connection.port,
        expectedPort,
        'Unexpected database port',
    );
};

// ========================================
// Stop test database
// ========================================

export const stopTestDatabase = async () => {
    try {
        await mongoose.disconnect();
    } finally {
        try {
            if (replicaSet) {
                await replicaSet.stop({
                    doCleanup: true,
                    force: true,
                });
            }
        } finally {
            replicaSet = null;
            activeTestUri = null;

            delete process.env.MONGODB_URI;
        }
    }
};

// ========================================
// Start test database
// ========================================

export const startTestDatabase = async () => {
    assert.equal(
        mongoose.connection.readyState,
        0,
        'An existing database connection was detected',
    );

    assert.equal(
        replicaSet,
        null,
        'Test database already started',
    );

    configureTestEnvironment();

    try {
        replicaSet = await MongoMemoryReplSet.create({
            binary: {
                version: '8.3.16',
            },

            replSet: {
                count: 1,
                storageEngine: 'wiredTiger',
                ip: '127.0.0.1',
            },
        });

        activeTestUri = replicaSet.getUri(
            TEST_DATABASE_NAME,
        );

        assert.match(
            activeTestUri,
            /^mongodb:\/\/127\.0\.0\.1:\d+\/rideon_test(?:\?|$)/,
        );

        await mongoose.connect(activeTestUri, {
            dbName: TEST_DATABASE_NAME,

            serverSelectionTimeoutMS: 15000,

            autoIndex: true,
            autoCreate: true,
        });

        assertTestDatabase();

        const hello =
            await mongoose.connection.db.command({
                hello: 1,
            });

        assert.ok(hello.setName);

        assert.equal(
            hello.isWritablePrimary,
            true,
        );

        // Load the actual application models.
        const [
            { default: User },
            { default: Vehicle },
            { default: Ride },
        ] = await Promise.all([
            import('../../dist/models/user.model.js'),
            import('../../dist/models/vehicle.model.js'),
            import('../../dist/models/ride.model.js'),
        ]);

        // Wait for collections and indexes.
        await Promise.all([
            User.init(),
            Vehicle.init(),
            Ride.init(),
        ]);

        return mongoose.connection.db;

    } catch (error) {
        try {
            await stopTestDatabase();
        } catch (cleanupError) {
            throw new AggregateError(
                [error, cleanupError],
                'Test database startup and cleanup failed',
            );
        }

        throw error;
    }
};

// ========================================
// Clear temporary test documents
// ========================================

export const clearTestDatabase = async () => {
    assertTestDatabase();

    const collections =
        await mongoose.connection.db
            .listCollections(
                { type: 'collection' },
                { nameOnly: true },
            )
            .toArray();

    for (const collection of collections) {
        if (collection.name.startsWith('system.')) {
            continue;
        }

        await mongoose.connection.db
            .collection(collection.name)
            .deleteMany({});
    }
};
