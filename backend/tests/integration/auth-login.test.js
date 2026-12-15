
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
    TEST_PASSWORD,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;

describe('Authentication login API', () => {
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

    test('logs in with valid credentials and returns a valid JWT', async () => {
        const fixture =
            await createUserFixture();

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: fixture.email,
                password: fixture.password,
            });

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body, {
            allowToken: true,
        });

        const { user, token } = response.body.data;

        assert.equal(user.id, fixture.id);
        assert.equal(user.email, fixture.email);
        assert.equal(user.role, 'user');

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256'],
            },
        );

        assert.equal(
            decoded.userId,
            fixture.id,
        );

        assert.ok(decoded.exp > decoded.iat);
    });

    test('rejects incorrect passwords', async () => {
        const fixture =
            await createUserFixture();

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: fixture.email,
                password: 'IncorrectPassword@123',
            });

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects unknown email addresses', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'unknown@example.com',
                password: TEST_PASSWORD,
            });

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);
    });

    test('rejects missing login fields', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({});

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);
    });

    test('rejects inactive user accounts', async () => {
        const fixture =
            await createUserFixture({
                isActive: false,
            });

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: fixture.email,
                password: fixture.password,
            });

        assertErrorResponse(response, 403);

        assertNoSensitiveFields(response.body);
    });

    test('normalizes email letter case during login', async () => {
        const fixture =
            await createUserFixture();

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: fixture.email.toUpperCase(),
                password: fixture.password,
            });

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body, {
            allowToken: true,
        });

        assert.equal(
            response.body.data.user.id,
            fixture.id,
        );
    });

    test('rejects passwords exceeding 72 ASCII bytes', async () => {
        const password = 'x'.repeat(73);

        assert.equal(
            Buffer.byteLength(password, 'utf8'),
            73,
        );

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'boundary@example.com',
                password,
            });

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.ok(
            JSON.stringify(response.body)
                .includes(
                    'Password cannot exceed 72 bytes',
                ),
        );
    });

    test('rejects Unicode passwords exceeding 72 UTF-8 bytes', async () => {
        const password =
            String.fromCodePoint(0x1F600)
                .repeat(19);

        assert.equal(
            Buffer.byteLength(password, 'utf8'),
            76,
        );

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'boundary@example.com',
                password,
            });

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.ok(
            JSON.stringify(response.body)
                .includes(
                    'Password cannot exceed 72 bytes',
                ),
        );
    });
});
