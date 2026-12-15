
import { describe, it, before, after } from 'node:test';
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
    createUserFixture,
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
let activeUser;
let otherUser;
let firstResponse;
let initialDatabase;
let databaseBeforeBlocking;

const FIRST_PASSWORD = 'FirstChangedPassword@2026';
const FINAL_PASSWORD = 'FinalChangedPassword@2026';
const BLOCKED_PASSWORD = 'BlockedChangedPassword@2026';

const RATE_LIMIT_MESSAGE =
    'Too many password change attempts. Please try again later.';

const users = () =>
    mongoose.connection.collection('users');

const snapshotDatabase = async () => {
    assertTestDatabase();

    const snapshot = {};

    for (const name of ['users', 'vehicles', 'rides']) {
        snapshot[name] = await mongoose.connection
            .collection(name)
            .find({})
            .sort({ _id: 1 })
            .toArray();
    }

    return snapshot;
};

const getStoredUser = (fixture) =>
    users().findOne({
        _id: fixture.user._id,
    });

const changePassword = (
    payload,
    headers = authHeaders(activeUser.id),
) =>
    request(app)
        .patch('/api/users/me/password')
        .set(headers)
        .send(payload);

const getRemaining = (response) => {
    const policy = response.headers['ratelimit-policy'];
    const header = response.headers['ratelimit'];

    assert.equal(typeof policy, 'string');
    assert.equal(typeof header, 'string');

    const passwordPolicy = policy
        .split(',')
        .find((value) =>
            /\bq=5\b/.test(value) &&
            /\bw=900\b/.test(value),
        );

    assert.ok(passwordPolicy);

    const identifier = passwordPolicy.match(/"([^"]+)"/);

    assert.ok(identifier);

    const passwordHeader = header
        .split(',')
        .find((value) =>
            value.trim().startsWith(`"${identifier[1]}"`),
        );

    assert.ok(passwordHeader);

    const remaining = passwordHeader.match(/\br=(\d+)/);

    assert.ok(remaining);

    return Number(remaining[1]);
};

const assertChanged = async (
    response,
    original,
    password,
    remaining,
) => {
    assertSuccessResponse(response, 200);

    assert.equal(
        response.body.message,
        'Password changed successfully',
    );

    assertNoSensitiveFields(response.body);

    assert.equal(getRemaining(response), remaining);

    const stored = await getStoredUser(activeUser);

    assert.ok(stored);
    assert.notEqual(stored.password, original.password);
    assert.notEqual(stored.password, password);

    assert.equal(
        await bcrypt.compare(password, stored.password),
        true,
    );

    assert.deepEqual(stored, {
        ...original,
        password: stored.password,
        updatedAt: stored.updatedAt,
    });
};

const assertRejected = async (
    payload,
    status,
    remaining,
    headers = authHeaders(activeUser.id),
) => {
    const original = await snapshotDatabase();

    const response = await changePassword(payload, headers);

    assertErrorResponse(response, status);
    assertNoSensitiveFields(response.body);

    assert.equal(getRemaining(response), remaining);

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

    assert.equal(getRemaining(response), 0);

    const retryAfter = Number(
        response.headers['retry-after'],
    );

    assert.ok(Number.isInteger(retryAfter));
    assert.ok(retryAfter > 0 && retryAfter <= 900);

    assert.match(
        response.headers['content-type'],
        /application\/json/i,
    );
};

describe(
    'Password change rate limiter integration',
    { concurrency: false },
    () => {
        before(async () => {
            await startTestDatabase();

            app = (
                await import('../../dist/app.js')
            ).default;

            activeUser = await createUserFixture();
            otherUser = await createUserFixture();

            initialDatabase = await snapshotDatabase();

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

        // Test 1
        it('allows the first valid password change', async () => {
            const original = await getStoredUser(activeUser);

            firstResponse = await changePassword({
                currentPassword: activeUser.password,
                newPassword: FIRST_PASSWORD,
            });

            await assertChanged(
                firstResponse,
                original,
                FIRST_PASSWORD,
                4,
            );
        });

        // Test 2
        it('returns password-specific rate-limit headers', () => {
            assert.equal(getRemaining(firstResponse), 4);

            const policy =
                firstResponse.headers['ratelimit-policy'];

            assert.match(policy, /\bq=5\b/);
            assert.match(policy, /\bw=900\b/);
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

        // Test 3
        it('counts incorrect current password attempts', async () => {
            const response = await assertRejected(
                {
                    currentPassword: 'IncorrectPassword@2026',
                    newPassword: FINAL_PASSWORD,
                },
                400,
                3,
            );

            assert.equal(
                response.body.message,
                'Current password is incorrect',
            );
        });

        // Test 4
        it('counts invalid password change payloads', async () => {
            const response = await assertRejected(
                {},
                400,
                2,
            );

            assert.equal(
                response.body.message,
                'Validation failed',
            );
        });

        // Test 5
        it('counts unauthenticated password change attempts', async () => {
            await assertRejected(
                {
                    currentPassword: FIRST_PASSWORD,
                    newPassword: FINAL_PASSWORD,
                },
                401,
                1,
                {},
            );
        });

        // Test 6
        it('allows the fifth password change attempt', async () => {
            const original = await getStoredUser(activeUser);

            const response = await changePassword({
                currentPassword: FIRST_PASSWORD,
                newPassword: FINAL_PASSWORD,
            });

            await assertChanged(
                response,
                original,
                FINAL_PASSWORD,
                0,
            );

            databaseBeforeBlocking =
                await snapshotDatabase();
        });

        // Test 7
        it('rejects the sixth attempt with HTTP 429', async () => {
            const response = await changePassword({
                currentPassword: FINAL_PASSWORD,
                newPassword: BLOCKED_PASSWORD,
            });

            assertRateLimited(response);

            assert.deepEqual(
                await snapshotDatabase(),
                databaseBeforeBlocking,
            );
        });

        // Test 8
        it('continues blocking attempts after exhaustion', async () => {
            const validPayload = {
                currentPassword: FINAL_PASSWORD,
                newPassword: BLOCKED_PASSWORD,
            };

            const attempts = [
                {
                    payload: validPayload,
                    headers: authHeaders(activeUser.id),
                },
                {
                    payload: {
                        currentPassword: 'IncorrectPassword@2026',
                        newPassword: BLOCKED_PASSWORD,
                    },
                    headers: authHeaders(activeUser.id),
                },
                {
                    payload: {},
                    headers: authHeaders(activeUser.id),
                },
                {
                    payload: validPayload,
                    headers: {},
                },
                {
                    payload: {
                        currentPassword: otherUser.password,
                        newPassword: BLOCKED_PASSWORD,
                    },
                    headers: authHeaders(otherUser.id),
                },
            ];

            for (const attempt of attempts) {
                const response = await changePassword(
                    attempt.payload,
                    attempt.headers,
                );

                assertRateLimited(response);
            }
        });

        // Test 9
        it('preserves passwords and database integrity', async () => {
            const stored = await getStoredUser(activeUser);

            assert.equal(
                await bcrypt.compare(
                    FINAL_PASSWORD,
                    stored.password,
                ),
                true,
            );

            for (const password of [
                activeUser.password,
                FIRST_PASSWORD,
                BLOCKED_PASSWORD,
            ]) {
                assert.equal(
                    await bcrypt.compare(
                        password,
                        stored.password,
                    ),
                    false,
                );
            }

            const originalOtherUser =
                initialDatabase.users.find(
                    (document) =>
                        String(document._id) === otherUser.id,
                );

            assert.deepEqual(
                await getStoredUser(otherUser),
                originalOtherUser,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                databaseBeforeBlocking,
            );
        });

        // Test 10
        it('allows login using the latest password', async () => {
            const response = await request(app)
                .post('/api/auth/login')
                .send({
                    email: activeUser.email,
                    password: FINAL_PASSWORD,
                });

            assertSuccessResponse(response, 200);

            assertNoSensitiveFields(
                response.body,
                { allowToken: true },
            );

            assert.equal(
                response.body.data.user.email,
                activeUser.email,
            );

            assert.equal(
                typeof response.body.data.token,
                'string',
            );

            const policy =
                response.headers['ratelimit-policy'];

            assert.match(policy, /\bq=10\b/);
            assert.doesNotMatch(policy, /\bq=5\b/);
        });

        // Test 11
        it('rejects previous and blocked passwords', async () => {
            for (const password of [
                activeUser.password,
                FIRST_PASSWORD,
                BLOCKED_PASSWORD,
            ]) {
                const response = await request(app)
                    .post('/api/auth/login')
                    .send({
                        email: activeUser.email,
                        password,
                    });

                assertErrorResponse(response, 401);
                assertNoSensitiveFields(response.body);
            }

            assert.deepEqual(
                await snapshotDatabase(),
                databaseBeforeBlocking,
            );
        });

        // Test 12
        it('allows profile and public ride access after exhaustion', async () => {
            const profile = await request(app)
                .get('/api/auth/me')
                .set(authHeaders(activeUser.id));

            assertSuccessResponse(profile, 200);
            assertNoSensitiveFields(profile.body);

            assert.equal(
                profile.body.data.user.email,
                activeUser.email,
            );

            const rides = await request(app)
                .get('/api/rides');

            assertSuccessResponse(rides, 200);
            assertNoSensitiveFields(rides.body);

            assert.deepEqual(
                rides.body.data.rides,
                [],
            );

            assert.equal(
                rides.body.data.pagination.totalRides,
                0,
            );

            const blocked = await changePassword({
                currentPassword: FINAL_PASSWORD,
                newPassword: BLOCKED_PASSWORD,
            });

            assertRateLimited(blocked);

            assert.deepEqual(
                await snapshotDatabase(),
                databaseBeforeBlocking,
            );
        });
    },
);
