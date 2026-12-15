
import {
    describe,
    it,
    before,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcrypt';

import {
    startTestDatabase,
    stopTestDatabase,
    assertTestDatabase,
} from '../setup/database.js';

import {
    buildUserPayload,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let firstPayload;
let firstResponse;
let blockedPayload;
let databaseBeforeBlocking;

const REGISTRATION_LIMIT = 5;

const RATE_LIMIT_MESSAGE =
    'Too many registration attempts. Please try again later.';

const users = () =>
    mongoose.connection.collection('users');

const snapshotDatabase = async () => {
    assertTestDatabase();

    const snapshot = {};

    for (const name of [
        'users',
        'vehicles',
        'rides',
    ]) {
        snapshot[name] =
            await mongoose.connection
                .collection(name)
                .find({})
                .sort({ _id: 1 })
                .toArray();
    }

    return snapshot;
};

const register = (payload) =>
    request(app)
        .post('/api/auth/register')
        .send(payload);

const getRegistrationRemaining = (
    response,
) => {
    const policy =
        response.headers['ratelimit-policy'];

    const limitHeader =
        response.headers['ratelimit'];

    assert.equal(typeof policy, 'string');
    assert.equal(typeof limitHeader, 'string');

    const registrationPolicy = policy
        .split(',')
        .find((value) =>
            /\bq=5\b/.test(value) &&
            /\bw=3600\b/.test(value),
        );

    assert.ok(
        registrationPolicy,
        `Registration policy missing: ${policy}`,
    );

    const identifier =
        registrationPolicy.match(/"([^"]+)"/);

    assert.ok(identifier);

    const registrationHeader = limitHeader
        .split(',')
        .find((value) =>
            value.trim().startsWith(
                `"${identifier[1]}"`,
            ),
        );

    assert.ok(
        registrationHeader,
        `Registration header missing: ${limitHeader}`,
    );

    const remaining =
        registrationHeader.match(/\br=(\d+)/);

    assert.ok(remaining);

    return Number(remaining[1]);
};

const assertRegistered = async (
    response,
    payload,
    expectedRemaining,
) => {
    assertSuccessResponse(response, 201);

    assertNoSensitiveFields(
        response.body,
        { allowToken: true },
    );

    assert.equal(
        typeof response.body.data.token,
        'string',
    );

    assert.equal(
        response.body.data.user.email,
        payload.email,
    );

    assert.equal(
        response.body.data.user.role,
        'user',
    );

    assert.equal(
        getRegistrationRemaining(response),
        expectedRemaining,
    );

    const storedUser = await users().findOne({
        email: payload.email,
    });

    assert.ok(storedUser);

    assert.equal(
        storedUser.role,
        'user',
    );

    assert.notEqual(
        storedUser.password,
        payload.password,
    );

    assert.equal(
        await bcrypt.compare(
            payload.password,
            storedUser.password,
        ),
        true,
    );
};

const assertRateLimited = (response) => {
    assertErrorResponse(
        response,
        429,
        RATE_LIMIT_MESSAGE,
    );

    assertNoSensitiveFields(response.body);

    assert.deepEqual(response.body, {
        success: false,
        message: RATE_LIMIT_MESSAGE,
    });

    assert.equal(
        getRegistrationRemaining(response),
        0,
    );

    const retryAfter = Number(
        response.headers['retry-after'],
    );

    assert.ok(
        Number.isInteger(retryAfter),
    );

    assert.ok(retryAfter > 0);
    assert.ok(retryAfter <= 3600);

    assert.match(
        response.headers['content-type'],
        /application\/json/i,
    );
};

describe(
    'Registration rate limiter integration',
    { concurrency: false },
    () => {
        before(async () => {
            await startTestDatabase();

            app = (
                await import('../../dist/app.js')
            ).default;

            firstPayload = buildUserPayload();
            blockedPayload = buildUserPayload();

            assert.equal(
                await users().countDocuments(),
                0,
            );
        });

        after(async () => {
            await stopTestDatabase();

            assert.equal(
                mongoose.connection.readyState,
                0,
            );
        });

        // ====================================
        // Test 1: First registration
        // ====================================

        it('allows the first valid registration', async () => {
            firstResponse =
                await register(firstPayload);

            await assertRegistered(
                firstResponse,
                firstPayload,
                REGISTRATION_LIMIT - 1,
            );

            assert.equal(
                await users().countDocuments(),
                1,
            );
        });

        // ====================================
        // Test 2: Rate-limit headers
        // ====================================

        it('returns the registration-specific rate-limit policy', () => {
            assert.equal(
                getRegistrationRemaining(
                    firstResponse,
                ),
                4,
            );

            const policy =
                firstResponse.headers[
                    'ratelimit-policy'
                ];

            assert.match(policy, /\bq=5\b/);
            assert.match(policy, /\bw=3600\b/);

            // Global API policy also applies.
            assert.match(policy, /\bq=200\b/);
            assert.match(policy, /\bw=900\b/);

            for (const name of [
                'x-ratelimit-limit',
                'x-ratelimit-remaining',
                'x-ratelimit-reset',
            ]) {
                assert.equal(
                    firstResponse.headers[name],
                    undefined,
                );
            }
        });

        // ====================================
        // Test 3: Invalid registration
        // ====================================

        it('counts invalid registration attempts toward the limit', async () => {
            const original =
                await snapshotDatabase();

            const response =
                await register({});

            assertErrorResponse(
                response,
                400,
                'Validation failed',
            );

            assertNoSensitiveFields(
                response.body,
            );

            assert.equal(
                getRegistrationRemaining(response),
                3,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                original,
            );
        });

        // ====================================
        // Test 4: Duplicate registration
        // ====================================

        it('counts duplicate registration attempts toward the limit', async () => {
            const original =
                await snapshotDatabase();

            const response =
                await register(firstPayload);

            assertErrorResponse(
                response,
                409,
                'Email is already registered',
            );

            assertNoSensitiveFields(
                response.body,
            );

            assert.equal(
                getRegistrationRemaining(response),
                2,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                original,
            );
        });

        // ====================================
        // Test 5: Exact limit boundary
        // ====================================

        it('allows the fourth and fifth registration attempts', async () => {
            const fourthPayload =
                buildUserPayload();

            const fourthResponse =
                await register(fourthPayload);

            await assertRegistered(
                fourthResponse,
                fourthPayload,
                1,
            );

            const fifthPayload =
                buildUserPayload();

            const fifthResponse =
                await register(fifthPayload);

            await assertRegistered(
                fifthResponse,
                fifthPayload,
                0,
            );

            // Three successful registrations
            // and two failed attempts.
            assert.equal(
                await users().countDocuments(),
                3,
            );

            databaseBeforeBlocking =
                await snapshotDatabase();
        });

        // ====================================
        // Test 6: Sixth registration
        // ====================================

        it('rejects the sixth registration attempt with HTTP 429', async () => {
            const response =
                await register(blockedPayload);

            assertRateLimited(response);

            assert.equal(
                await users().findOne({
                    email: blockedPayload.email,
                }),
                null,
            );
        });

        // ====================================
        // Test 7: Continued protection
        // ====================================

        it('continues blocking registration attempts after exhaustion', async () => {
            const payloads = [
                buildUserPayload(),
                firstPayload,
                {},
            ];

            for (const payload of payloads) {
                const response =
                    await register(payload);

                assertRateLimited(response);
            }
        });

        // ====================================
        // Test 8: Database integrity
        // ====================================

        it('does not create or modify database records after registration exhaustion', async () => {
            assert.equal(
                await users().countDocuments(),
                3,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                databaseBeforeBlocking,
            );
        });

        // ====================================
        // Test 9: Independent login limiter
        // ====================================

        it('allows login after the registration limit is exhausted', async () => {
            const response =
                await request(app)
                    .post('/api/auth/login')
                    .send({
                        email: firstPayload.email,
                        password:
                            firstPayload.password,
                    });

            assertSuccessResponse(
                response,
                200,
            );

            assertNoSensitiveFields(
                response.body,
                { allowToken: true },
            );

            assert.equal(
                response.body.data.user.email,
                firstPayload.email,
            );

            assert.equal(
                typeof response.body.data.token,
                'string',
            );

            const policy =
                response.headers[
                    'ratelimit-policy'
                ];

            assert.match(policy, /\bq=10\b/);

            assert.doesNotMatch(
                policy,
                /\bq=5\b/,
            );
        });

        // ====================================
        // Test 10: Independent public API
        // ====================================

        it('allows public ride search after registration exhaustion', async () => {
            const response =
                await request(app)
                    .get('/api/rides');

            assertSuccessResponse(
                response,
                200,
            );

            assertNoSensitiveFields(
                response.body,
            );

            assert.deepEqual(
                response.body.data.rides,
                [],
            );

            assert.equal(
                response.body.data.pagination
                    .totalRides,
                0,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                databaseBeforeBlocking,
            );
        });
    },
);
