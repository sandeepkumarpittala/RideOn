
import {
    describe,
    it,
    before,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

import {
    startTestDatabase,
    stopTestDatabase,
    assertTestDatabase,
} from '../setup/database.js';

import {
    createUserFixture,
    buildUserPayload,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let activeUser;
let inactiveUser;
let firstResponse;
let initialDatabase;
let databaseAfterRegistration;

const LOGIN_LIMIT = 10;

const RATE_LIMIT_MESSAGE =
    'Too many login attempts. Please try again later.';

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

const validCredentials = () => ({
    email: activeUser.email,
    password: activeUser.password,
});

const login = (payload) =>
    request(app)
        .post('/api/auth/login')
        .send(payload);

const getLoginRemaining = (response) => {
    const policy =
        response.headers['ratelimit-policy'];

    const limitHeader =
        response.headers['ratelimit'];

    assert.equal(typeof policy, 'string');
    assert.equal(typeof limitHeader, 'string');

    const loginPolicy = policy
        .split(',')
        .find((value) =>
            /\bq=10\b/.test(value) &&
            /\bw=900\b/.test(value),
        );

    assert.ok(
        loginPolicy,
        `Login policy missing: ${policy}`,
    );

    const identifier =
        loginPolicy.match(/"([^"]+)"/);

    assert.ok(identifier);

    const loginHeader = limitHeader
        .split(',')
        .find((value) =>
            value.trim().startsWith(
                `"${identifier[1]}"`,
            ),
        );

    assert.ok(
        loginHeader,
        `Login header missing: ${limitHeader}`,
    );

    const remaining =
        loginHeader.match(/\br=(\d+)/);

    assert.ok(remaining);

    return Number(remaining[1]);
};

const assertLoggedIn = (
    response,
    expectedRemaining,
) => {
    assertSuccessResponse(response, 200);

    assertNoSensitiveFields(
        response.body,
        { allowToken: true },
    );

    assert.equal(
        response.body.message,
        'Login successful',
    );

    assert.equal(
        response.body.data.user.email,
        activeUser.email,
    );

    assert.equal(
        typeof response.body.data.token,
        'string',
    );

    assert.ok(
        response.body.data.token.length > 0,
    );

    assert.equal(
        getLoginRemaining(response),
        expectedRemaining,
    );
};

const assertRejectedLogin = async (
    payload,
    expectedStatus,
    expectedRemaining,
) => {
    const original =
        await snapshotDatabase();

    const response =
        await login(payload);

    assertErrorResponse(
        response,
        expectedStatus,
    );

    assertNoSensitiveFields(response.body);

    assert.equal(
        getLoginRemaining(response),
        expectedRemaining,
    );

    assert.deepEqual(
        await snapshotDatabase(),
        original,
    );

    return response;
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
        getLoginRemaining(response),
        0,
    );

    const retryAfter = Number(
        response.headers['retry-after'],
    );

    assert.ok(
        Number.isInteger(retryAfter),
    );

    assert.ok(retryAfter > 0);
    assert.ok(retryAfter <= 900);

    assert.match(
        response.headers['content-type'],
        /application\/json/i,
    );
};

describe(
    'Login rate limiter integration',
    { concurrency: false },
    () => {
        before(async () => {
            await startTestDatabase();

            app = (
                await import('../../dist/app.js')
            ).default;

            activeUser =
                await createUserFixture();

            inactiveUser =
                await createUserFixture({
                    isActive: false,
                });

            initialDatabase =
                await snapshotDatabase();

            assert.equal(
                await users().countDocuments(),
                2,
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
        // Test 1: First valid login
        // ====================================

        it('allows the first valid login attempt', async () => {
            firstResponse =
                await login(validCredentials());

            assertLoggedIn(
                firstResponse,
                LOGIN_LIMIT - 1,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                initialDatabase,
            );
        });

        // ====================================
        // Test 2: Rate-limit headers
        // ====================================

        it('returns the login-specific rate-limit policy', () => {
            assert.equal(
                getLoginRemaining(firstResponse),
                9,
            );

            const policy =
                firstResponse.headers[
                    'ratelimit-policy'
                ];

            assert.match(policy, /\bq=10\b/);
            assert.match(policy, /\bw=900\b/);

            // Global API policy also applies.
            assert.match(policy, /\bq=200\b/);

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
        // Test 3: Incorrect password
        // ====================================

        it('counts incorrect password attempts toward the login limit', async () => {
            await assertRejectedLogin(
                {
                    email: activeUser.email,
                    password: 'IncorrectPassword@2026',
                },
                401,
                8,
            );
        });

        // ====================================
        // Test 4: Unregistered email
        // ====================================

        it('counts login attempts for unregistered emails', async () => {
            const unknownUser =
                buildUserPayload();

            await assertRejectedLogin(
                {
                    email: unknownUser.email,
                    password: unknownUser.password,
                },
                401,
                7,
            );
        });

        // ====================================
        // Test 5: Invalid login payload
        // ====================================

        it('counts invalid login payloads toward the limit', async () => {
            const response =
                await assertRejectedLogin(
                    {},
                    400,
                    6,
                );

            assert.equal(
                response.body.message,
                'Validation failed',
            );
        });

        // ====================================
        // Test 6: Inactive account
        // ====================================

        it('counts login attempts from inactive accounts', async () => {
            await assertRejectedLogin(
                {
                    email: inactiveUser.email,
                    password: inactiveUser.password,
                },
                403,
                5,
            );
        });

        // ====================================
        // Test 7: Exact limit boundary
        // ====================================

        it('allows login attempts six through ten', async () => {
            for (
                let attempt = 6;
                attempt <= LOGIN_LIMIT;
                attempt++
            ) {
                const response =
                    await login(validCredentials());

                assertLoggedIn(
                    response,
                    LOGIN_LIMIT - attempt,
                );
            }

            assert.deepEqual(
                await snapshotDatabase(),
                initialDatabase,
            );
        });

        // ====================================
        // Test 8: Eleventh login attempt
        // ====================================

        it('rejects the eleventh login attempt with HTTP 429 even with valid credentials', async () => {
            const response =
                await login(validCredentials());

            assertRateLimited(response);
        });

        // ====================================
        // Test 9: Continued protection
        // ====================================

        it('continues blocking login attempts after exhaustion', async () => {
            const unknownUser =
                buildUserPayload();

            const payloads = [
                validCredentials(),

                {
                    email: activeUser.email,
                    password: 'IncorrectPassword@2026',
                },

                {
                    email: unknownUser.email,
                    password: unknownUser.password,
                },

                {
                    email: inactiveUser.email,
                    password: inactiveUser.password,
                },

                {},
            ];

            for (const payload of payloads) {
                const response =
                    await login(payload);

                assertRateLimited(response);
            }
        });

        // ====================================
        // Test 10: Database integrity
        // ====================================

        it('preserves database records throughout login rate-limit testing', async () => {
            assert.equal(
                await users().countDocuments(),
                2,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                initialDatabase,
            );
        });

        // ====================================
        // Test 11: Independent registration
        // ====================================

        it('allows registration after the login limit is exhausted', async () => {
            const payload =
                buildUserPayload();

            const response =
                await request(app)
                    .post('/api/auth/register')
                    .send(payload);

            assertSuccessResponse(
                response,
                201,
            );

            assertNoSensitiveFields(
                response.body,
                { allowToken: true },
            );

            assert.equal(
                response.body.data.user.email,
                payload.email,
            );

            assert.equal(
                response.body.data.user.role,
                'user',
            );

            const policy =
                response.headers[
                    'ratelimit-policy'
                ];

            assert.match(policy, /\bq=5\b/);
            assert.match(policy, /\bw=3600\b/);

            assert.doesNotMatch(
                policy,
                /\bq=10\b/,
            );

            assert.equal(
                await users().countDocuments(),
                3,
            );

            const registeredUser =
                await users().findOne({
                    email: payload.email,
                });

            assert.ok(registeredUser);

            databaseAfterRegistration =
                await snapshotDatabase();

            assert.deepEqual(
                databaseAfterRegistration.users
                    .filter(
                        (document) =>
                            document.email !==
                            payload.email,
                    ),
                initialDatabase.users,
            );

            assert.deepEqual(
                databaseAfterRegistration.vehicles,
                initialDatabase.vehicles,
            );

            assert.deepEqual(
                databaseAfterRegistration.rides,
                initialDatabase.rides,
            );

            // Registration does not reset
            // the exhausted login limiter.
            const loginResponse =
                await login({
                    email: payload.email,
                    password: payload.password,
                });

            assertRateLimited(loginResponse);
        });

        // ====================================
        // Test 12: Independent public API
        // ====================================

        it('allows public ride search after login exhaustion', async () => {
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
                databaseAfterRegistration,
            );
        });
    },
);
