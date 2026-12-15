
import {
    describe,
    test,
    before,
    beforeEach,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';

import {
    startTestDatabase,
    stopTestDatabase,
    clearTestDatabase,
} from '../setup/database.js';

import {
    createUserFixture,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;

const createToken = (
    userId,
    options = {},
) => {
    return jwt.sign(
        { userId },

        process.env.JWT_SECRET,

        {
            algorithm: 'HS256',
            expiresIn: '1h',
            ...options,
        },
    );
};

describe('Authentication protected profile API', () => {
    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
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

    test('returns the authenticated user profile', async () => {
        const fixture =
            await createUserFixture();

        const token = createToken(fixture.id);

        const response = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${token}`,
            );

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        const user = response.body.data.user;

        assert.equal(user.id, fixture.id);
        assert.equal(user.email, fixture.email);
        assert.equal(user.role, 'user');
        assert.equal(user.isActive, true);
    });

    test('rejects missing authorization token', async () => {
        const response = await request(app)
            .get('/api/auth/me');

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects malformed JWT', async () => {
        const response = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                'Bearer invalid-token',
            );

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects JWT signed with an incorrect secret', async () => {
        const fixture =
            await createUserFixture();

        const token = jwt.sign(
            {
                userId: fixture.id,
            },

            'incorrect-test-secret',

            {
                algorithm: 'HS256',
                expiresIn: '1h',
            },
        );

        const response = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${token}`,
            );

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects expired JWT', async () => {
        const fixture =
            await createUserFixture();

        const token = createToken(
            fixture.id,
            {
                expiresIn: -60,
            },
        );

        const response = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${token}`,
            );

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects JWT with invalid user identifier', async () => {
        const token = createToken(
            'invalid-user-id',
        );

        const response = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${token}`,
            );

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects JWT belonging to an inactive account', async () => {
        const fixture =
            await createUserFixture({
                isActive: false,
            });

        const token = createToken(fixture.id);

        const response = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${token}`,
            );

        assertErrorResponse(response, 403);

        assertNoSensitiveFields(response.body);
    });

    test('returns independent profiles for different authenticated users', async () => {
        const first =
            await createUserFixture();

        const second =
            await createUserFixture();

        const firstResponse = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${createToken(first.id)}`,
            );

        const secondResponse = await request(app)
            .get('/api/auth/me')
            .set(
                'Authorization',
                `Bearer ${createToken(second.id)}`,
            );

        assertSuccessResponse(firstResponse, 200);

        assertSuccessResponse(secondResponse, 200);

        assertNoSensitiveFields(firstResponse.body);

        assertNoSensitiveFields(secondResponse.body);

        assert.equal(
            firstResponse.body.data.user.id,
            first.id,
        );

        assert.equal(
            secondResponse.body.data.user.id,
            second.id,
        );

        assert.notEqual(
            firstResponse.body.data.user.id,
            secondResponse.body.data.user.id,
        );
    });
});
