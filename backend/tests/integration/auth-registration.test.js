
import {
    describe,
    test,
    before,
    beforeEach,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';

import {
    startTestDatabase,
    stopTestDatabase,
    clearTestDatabase,
} from '../setup/database.js';

import {
    buildUserPayload,
    createUserFixture,
} from '../helpers/fixtures.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;

describe('Authentication registration API', () => {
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

    test('registers a valid user and stores a secure password hash', async () => {
        const payload = buildUserPayload();

        const response = await request(app)
            .post('/api/auth/register')
            .send(payload);

        assertSuccessResponse(response, 201);

        assertNoSensitiveFields(response.body, {
            allowToken: true,
        });

        const { user, token } = response.body.data;

        assert.equal(user.name, payload.name);
        assert.equal(user.email, payload.email);
        assert.equal(user.role, 'user');
        assert.equal(typeof token, 'string');

        const storedUser =
            await mongoose.connection.db
                .collection('users')
                .findOne({
                    email: payload.email,
                });

        assert.ok(storedUser);

        assert.equal(
            String(storedUser._id),
            user.id,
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

        assert.equal(storedUser.isActive, true);

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256'],
            },
        );

        assert.equal(
            decoded.userId,
            user.id,
        );
    });

    test('rejects duplicate email registration', async () => {
        const existing =
            await createUserFixture();

        const response = await request(app)
            .post('/api/auth/register')
            .send(
                buildUserPayload({
                    email: existing.email,
                }),
            );

        assertErrorResponse(
            response,
            409,
            'Email is already registered',
        );

        assertNoSensitiveFields(response.body);

        assert.equal(
            await mongoose.connection.db
                .collection('users')
                .countDocuments(),
            1,
        );
    });

    test('rejects missing registration fields', async () => {
        const response = await request(app)
            .post('/api/auth/register')
            .send({});

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await mongoose.connection.db
                .collection('users')
                .countDocuments(),
            0,
        );
    });

    test('rejects weak passwords', async () => {
        const response = await request(app)
            .post('/api/auth/register')
            .send(
                buildUserPayload({
                    password: 'weak',
                }),
            );

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.equal(
            await mongoose.connection.db
                .collection('users')
                .countDocuments(),
            0,
        );
    });

    test('prevents admin privilege escalation during registration', async () => {
        const payload = buildUserPayload({
            role: 'admin',
        });

        const response = await request(app)
            .post('/api/auth/register')
            .send(payload);

        assertSuccessResponse(response, 201);

        assertNoSensitiveFields(response.body, {
            allowToken: true,
        });

        assert.equal(
            response.body.data.user.role,
            'user',
        );

        const storedUser =
            await mongoose.connection.db
                .collection('users')
                .findOne({
                    email: payload.email,
                });

        assert.ok(storedUser);

        assert.equal(storedUser.role, 'user');
    });
});
