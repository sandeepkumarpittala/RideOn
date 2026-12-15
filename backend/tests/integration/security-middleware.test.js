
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
    assertTestDatabase,
} from '../setup/database.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let Ride;

const ALLOWED_ORIGIN =
    'http://localhost:5173';

const DISALLOWED_ORIGIN =
    'https://untrusted.example.com';

const PRIVATE_MARKER =
    'SIMULATED_PRIVATE_DATABASE_ERROR';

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

const assertSafeError = (
    response,
    status,
    message,
) => {
    assertErrorResponse(
        response,
        status,
        message,
    );

    assertNoSensitiveFields(response.body);

    assert.deepEqual(response.body, {
        success: false,
        message,
    });

    assert.match(
        response.headers['content-type'],
        /application\/json/i,
    );
};

const assertRejectedBody = async (
    contentType,
    body,
    status,
    message,
    headers = {},
) => {
    const original =
        await snapshotDatabase();

    const response = await request(app)
        .post('/api/security-test')
        .set('Content-Type', contentType)
        .set(headers)
        .send(body);

    assertSafeError(
        response,
        status,
        message,
    );

    assert.deepEqual(
        await snapshotDatabase(),
        original,
    );

    return response;
};

describe('Security middleware integration', () => {
    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;

        Ride = (
            await import(
                '../../dist/models/ride.model.js'
            )
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    // ========================================
    // Test 1: Helmet security headers
    // ========================================

    it('returns Helmet security headers', async () => {
        const response = await request(app)
            .get('/api/health');

        assertSuccessResponse(response, 200);

        const headers = response.headers;

        assert.ok(
            headers['content-security-policy'],
        );

        assert.equal(
            headers['x-content-type-options'],
            'nosniff',
        );

        assert.equal(
            headers['x-frame-options'],
            'SAMEORIGIN',
        );

        assert.equal(
            headers['referrer-policy'],
            'no-referrer',
        );

        assert.equal(
            headers['cross-origin-opener-policy'],
            'same-origin',
        );

        assert.equal(
            headers['cross-origin-resource-policy'],
            'same-origin',
        );

        assert.ok(
            headers['strict-transport-security'],
        );

        assertNoSensitiveFields(response.body);
    });

    // ========================================
    // Test 2: Express identification
    // ========================================

    it('does not expose the Express identification header', async () => {
        const response = await request(app)
            .get('/');

        assertSuccessResponse(response, 200);

        assert.equal(
            response.headers['x-powered-by'],
            undefined,
        );
    });

    // ========================================
    // Test 3: Allowed CORS origin
    // ========================================

    it('allows the configured frontend origin', async () => {
        const response = await request(app)
            .get('/api/health')
            .set('Origin', ALLOWED_ORIGIN);

        assertSuccessResponse(response, 200);

        assert.equal(
            response.headers[
                'access-control-allow-origin'
            ],
            ALLOWED_ORIGIN,
        );

        assert.equal(
            response.headers[
                'access-control-allow-credentials'
            ],
            'true',
        );
    });

    // ========================================
    // Test 4: Disallowed CORS origin
    // ========================================

    it('does not grant CORS permission to an untrusted origin', async () => {
        const response = await request(app)
            .get('/api/health')
            .set('Origin', DISALLOWED_ORIGIN);

        assertSuccessResponse(response, 200);

        const allowedOrigin =
            response.headers[
                'access-control-allow-origin'
            ];

        assert.notEqual(
            allowedOrigin,
            DISALLOWED_ORIGIN,
        );

        assert.notEqual(
            allowedOrigin,
            '*',
        );
    });

    // ========================================
    // Test 5: Allowed preflight
    // ========================================

    it('handles allowed frontend preflight requests', async () => {
        const response = await request(app)
            .options('/api/rides')
            .set('Origin', ALLOWED_ORIGIN)
            .set(
                'Access-Control-Request-Method',
                'POST',
            )
            .set(
                'Access-Control-Request-Headers',
                'authorization,content-type',
            );

        assert.equal(response.status, 204);

        assert.equal(
            response.headers[
                'access-control-allow-origin'
            ],
            ALLOWED_ORIGIN,
        );

        assert.equal(
            response.headers[
                'access-control-allow-credentials'
            ],
            'true',
        );

        const methods =
            response.headers[
                'access-control-allow-methods'
            ]
                .split(',')
                .map((value) => value.trim());

        assert.ok(methods.includes('POST'));

        const allowedHeaders =
            response.headers[
                'access-control-allow-headers'
            ]
                .toLowerCase()
                .split(',')
                .map((value) => value.trim());

        assert.ok(
            allowedHeaders.includes(
                'authorization',
            ),
        );

        assert.ok(
            allowedHeaders.includes(
                'content-type',
            ),
        );
    });

    // ========================================
    // Test 6: Disallowed preflight
    // ========================================

    it('does not grant preflight permission to an untrusted origin', async () => {
        const response = await request(app)
            .options('/api/rides')
            .set('Origin', DISALLOWED_ORIGIN)
            .set(
                'Access-Control-Request-Method',
                'POST',
            );

        assert.equal(response.status, 204);

        assert.notEqual(
            response.headers[
                'access-control-allow-origin'
            ],
            DISALLOWED_ORIGIN,
        );

        assert.notEqual(
            response.headers[
                'access-control-allow-origin'
            ],
            '*',
        );
    });

    // ========================================
    // Test 7: Malformed JSON
    // ========================================

    it('rejects malformed JSON with a sanitized response', async () => {
        await assertRejectedBody(
            'application/json',
            '{"name":"Incomplete JSON",',
            400,
            'Malformed request body',
        );
    });

    // ========================================
    // Test 8: Oversized JSON
    // ========================================

    it('rejects JSON bodies exceeding the one megabyte limit', async () => {
        const oversizedBody = JSON.stringify({
            value: 'x'.repeat(
                1024 * 1024 + 100,
            ),
        });

        assert.ok(
            Buffer.byteLength(
                oversizedBody,
                'utf8',
            ) > 1024 * 1024,
        );

        await assertRejectedBody(
            'application/json',
            oversizedBody,
            413,
            'Request body is too large',
        );
    });

    // ========================================
    // Test 9: Unsupported charset
    // ========================================

    it('rejects unsupported JSON character encoding', async () => {
        await assertRejectedBody(
            'application/json; charset=iso-8859-1',
            '{"value":"test"}',
            415,
            'Unsupported character encoding',
        );
    });

    // ========================================
    // Test 10: Unsupported content encoding
    // ========================================

    it('rejects unsupported content encoding', async () => {
        await assertRejectedBody(
            'application/json',
            '{"value":"test"}',
            415,
            'Unsupported content encoding',
            {
                'Content-Encoding':
                    'unsupported-encoding',
            },
        );
    });

    // ========================================
    // Test 11: Excessive parameters
    // ========================================

    it('rejects excessive URL-encoded request parameters', async () => {
        const body = Array.from(
            { length: 1001 },

            (_, index) =>
                `field${index}=value`,
        ).join('&');

        await assertRejectedBody(
            'application/x-www-form-urlencoded',
            body,
            413,
            'Too many request parameters',
        );
    });

    // ========================================
    // Test 12: Excessive nesting
    // ========================================

    it('rejects excessively nested URL-encoded request bodies', async () => {
        const body =
            `field${'[nested]'.repeat(40)}=value`;

        await assertRejectedBody(
            'application/x-www-form-urlencoded',
            body,
            400,
            'Request body nesting is too deep',
        );
    });

    // ========================================
    // Test 13: Unknown API route
    // ========================================

    it('returns a sanitized response for unknown API routes', async () => {
        const original =
            await snapshotDatabase();

        const response = await request(app)
            .get('/api/unknown-security-route');

        assertSafeError(
            response,
            404,
            'Route not found',
        );

        assert.deepEqual(
            await snapshotDatabase(),
            original,
        );
    });

    // ========================================
    // Test 14: Unknown non-API route
    // ========================================

    it('returns a sanitized response for unknown non-API routes', async () => {
        const response = await request(app)
            .get('/unknown-security-route');

        assertSafeError(
            response,
            404,
            'Route not found',
        );
    });

    // ========================================
    // Test 15: Unexpected database error
    // ========================================

    it('returns a generic internal server error without exposing database details', async () => {
        const original =
            await snapshotDatabase();

        const originalAggregate =
            Ride.aggregate;

        let simulatedErrorTriggered = false;

        try {
            Ride.aggregate = function () {
                simulatedErrorTriggered = true;

                throw new Error(
                    PRIVATE_MARKER,
                );
            };

            const response = await request(app)
                .get('/api/rides');

            assert.equal(
                simulatedErrorTriggered,
                true,
            );

            assertSafeError(
                response,
                500,
                'Internal server error',
            );

            assert.equal(
                response.text.includes(
                    PRIVATE_MARKER,
                ),
                false,
            );

            assert.deepEqual(
                await snapshotDatabase(),
                original,
            );
        } finally {
            Ride.aggregate =
                originalAggregate;
        }
    });

    // ========================================
    // Test 16: Sensitive error logging
    // ========================================

    it('logs only controlled information for unexpected errors', async () => {
        const originalAggregate =
            Ride.aggregate;

        const originalConsoleError =
            console.error;

        const capturedLogs = [];

        let simulatedErrorTriggered = false;

        try {
            console.error = (...args) => {
                capturedLogs.push(
                    args.map(
                        (value) => String(value),
                    ).join(' '),
                );
            };

            Ride.aggregate = function () {
                simulatedErrorTriggered = true;

                throw new Error(
                    `${PRIVATE_MARKER}: simulated confidential information`,
                );
            };

            const response = await request(app)
                .get('/api/rides');

            assert.equal(
                simulatedErrorTriggered,
                true,
            );

            assertSafeError(
                response,
                500,
                'Internal server error',
            );

            assert.deepEqual(
                capturedLogs,
                [
                    '[API Error] Unexpected request failure',
                ],
            );

            assert.equal(
                capturedLogs
                    .join('\n')
                    .includes(PRIVATE_MARKER),
                false,
            );

            assert.equal(
                response.text.includes(
                    PRIVATE_MARKER,
                ),
                false,
            );
        } finally {
            Ride.aggregate =
                originalAggregate;

            console.error =
                originalConsoleError;
        }
    });
});
