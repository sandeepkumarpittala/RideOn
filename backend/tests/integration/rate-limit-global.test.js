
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
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let initialDatabase;
let firstResponse;
let allowedRequests = 0;

const API_LIMIT = 200;

const RATE_LIMIT_MESSAGE =
    'Too many requests. Please try again later.';

const UNKNOWN_ROUTE =
    '/api/global-rate-limit-test';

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

const getRateLimitHeader = (response) => {
    const header =
        response.headers['ratelimit'];

    assert.equal(
        typeof header,
        'string',
    );

    return header;
};

const getRemaining = (response) => {
    const header =
        getRateLimitHeader(response);

    const match =
        header.match(/\br=(\d+)/);

    assert.ok(
        match,
        `Invalid RateLimit header: ${header}`,
    );

    return Number(match[1]);
};

const assertAllowedUnknownRoute = (
    response,
) => {
    assertErrorResponse(
        response,
        404,
        'Route not found',
    );

    assertNoSensitiveFields(
        response.body,
    );

    allowedRequests++;

    assert.equal(
        getRemaining(response),
        API_LIMIT - allowedRequests,
    );
};

const assertRateLimited = (response) => {
    assertErrorResponse(
        response,
        429,
        RATE_LIMIT_MESSAGE,
    );

    assertNoSensitiveFields(
        response.body,
    );

    assert.deepEqual(response.body, {
        success: false,
        message: RATE_LIMIT_MESSAGE,
    });

    assert.equal(
        getRemaining(response),
        0,
    );

    const retryAfter = Number(
        response.headers['retry-after'],
    );

    assert.ok(
        Number.isInteger(retryAfter),
    );

    assert.ok(retryAfter > 0);

    assert.ok(
        retryAfter <= 900,
    );

    assert.match(
        response.headers['content-type'],
        /application\/json/i,
    );
};

const sendUnknownRequest = () =>
    request(app).get(UNKNOWN_ROUTE);

describe(
    'Global API rate limiter integration',
    { concurrency: false },
    () => {
        before(async () => {
            await startTestDatabase();

            app = (
                await import('../../dist/app.js')
            ).default;

            initialDatabase =
                await snapshotDatabase();
        });

        after(async () => {
            await stopTestDatabase();

            assert.equal(
                mongoose.connection.readyState,
                0,
            );
        });

        // ====================================
        // Test 1: First API request
        // ====================================

        it('allows the first API request', async () => {
            firstResponse =
                await sendUnknownRequest();

            assertAllowedUnknownRoute(
                firstResponse,
            );

            assert.equal(
                allowedRequests,
                1,
            );

            assert.equal(
                getRemaining(firstResponse),
                199,
            );
        });

        // ====================================
        // Test 2: Standard headers
        // ====================================

        it('returns standardized draft-8 rate-limit headers', () => {
            const header =
                getRateLimitHeader(
                    firstResponse,
                );

            assert.match(
                header,
                /\br=199\b/,
            );

            const policy =
                firstResponse.headers[
                    'ratelimit-policy'
                ];

            assert.equal(
                typeof policy,
                'string',
            );

            assert.match(
                policy,
                /\bq=200\b/,
            );

            assert.match(
                policy,
                /\bw=900\b/,
            );
        });

        // ====================================
        // Test 3: Legacy headers
        // ====================================

        it('does not expose legacy rate-limit headers', () => {
            const headers =
                firstResponse.headers;

            for (const name of [
                'x-ratelimit-limit',
                'x-ratelimit-remaining',
                'x-ratelimit-reset',
            ]) {
                assert.equal(
                    headers[name],
                    undefined,
                );
            }
        });

        // ====================================
        // Test 4: Request counting
        // ====================================

        it('counts both successful and failed API requests', async () => {
            const successResponse =
                await request(app)
                    .get('/api/rides');

            assertSuccessResponse(
                successResponse,
                200,
            );

            assertNoSensitiveFields(
                successResponse.body,
            );

            allowedRequests++;

            assert.equal(
                getRemaining(successResponse),
                API_LIMIT - allowedRequests,
            );

            const failedResponse =
                await sendUnknownRequest();

            assertAllowedUnknownRoute(
                failedResponse,
            );

            assert.equal(
                allowedRequests,
                3,
            );
        });

        // ====================================
        // Test 5: Exact request boundary
        // ====================================

        it('allows exactly 200 API requests before blocking', async () => {
            assert.equal(
                allowedRequests,
                3,
            );

            while (
                allowedRequests < API_LIMIT
            ) {
                const response =
                    await sendUnknownRequest();

                assertAllowedUnknownRoute(
                    response,
                );
            }

            assert.equal(
                allowedRequests,
                API_LIMIT,
            );
        });

        // ====================================
        // Test 6: Request number 201
        // ====================================

        it('rejects request number 201 with HTTP 429', async () => {
            assert.equal(
                allowedRequests,
                API_LIMIT,
            );

            const response =
                await sendUnknownRequest();

            assertRateLimited(response);
        });

        // ====================================
        // Test 7: Additional requests
        // ====================================

        it('continues rejecting API requests after exhaustion', async () => {
            for (let index = 0; index < 3; index++) {
                const response =
                    await sendUnknownRequest();

                assertRateLimited(response);
            }

            const protectedResponse =
                await request(app)
                    .get('/api/auth/me');

            assertRateLimited(
                protectedResponse,
            );

            const publicResponse =
                await request(app)
                    .get('/api/rides');

            assertRateLimited(
                publicResponse,
            );
        });

        // ====================================
        // Test 8: Middleware execution order
        // ====================================

        it('blocks exhausted requests before JSON body parsing', async () => {
            const response =
                await request(app)
                    .post('/api/security-test')
                    .set(
                        'Content-Type',
                        'application/json',
                    )
                    .send('{"incomplete":');

            assertRateLimited(response);
        });

        // ====================================
        // Test 9: Root endpoint exemption
        // ====================================

        it('keeps the root endpoint accessible after exhaustion', async () => {
            const response =
                await request(app)
                    .get('/');

            assertSuccessResponse(
                response,
                200,
            );

            assert.equal(
                response.body.message,
                'Welcome to Ride On API',
            );

            assert.equal(
                response.headers['ratelimit'],
                undefined,
            );

            assertNoSensitiveFields(
                response.body,
            );
        });

        // ====================================
        // Test 10: Health endpoint exemption
        // ====================================

        it('keeps the health endpoint accessible after exhaustion', async () => {
            const response =
                await request(app)
                    .get('/api/health');

            assertSuccessResponse(
                response,
                200,
            );

            assert.equal(
                response.body.message,
                'Ride On API is running',
            );

            assert.equal(
                response.headers['ratelimit'],
                undefined,
            );

            assertNoSensitiveFields(
                response.body,
            );
        });

        // ====================================
        // Test 11: CORS preflight
        // ====================================

        it('continues handling CORS preflight requests after exhaustion', async () => {
            const response =
                await request(app)
                    .options('/api/rides')
                    .set(
                        'Origin',
                        'http://localhost:5173',
                    )
                    .set(
                        'Access-Control-Request-Method',
                        'POST',
                    )
                    .set(
                        'Access-Control-Request-Headers',
                        'authorization,content-type',
                    );

            assert.equal(
                response.status,
                204,
            );

            assert.equal(
                response.headers[
                    'access-control-allow-origin'
                ],
                'http://localhost:5173',
            );

            assert.equal(
                response.headers['ratelimit'],
                undefined,
            );
        });

        // ====================================
        // Test 12: Database integrity
        // ====================================

        it('preserves database integrity throughout rate-limit testing', async () => {
            assert.equal(
                allowedRequests,
                API_LIMIT,
            );

            const response =
                await sendUnknownRequest();

            assertRateLimited(response);

            assert.deepEqual(
                await snapshotDatabase(),
                initialDatabase,
            );
        });
    },
);
