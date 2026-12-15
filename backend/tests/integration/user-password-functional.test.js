
import {
    describe,
    test,
    before,
    beforeEach,
    after,
} from 'node:test';

import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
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
    authHeaders,
} from '../helpers/auth.js';

import {
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

const CURRENT_PASSWORD = 'OriginalPassword@123';
const NEW_PASSWORD = 'UpdatedPassword@456';

let app;
let fixture;
let headers;

const users = () =>
    mongoose.connection.db.collection('users');

const getStoredUser = () =>
    users().findOne({
        _id: fixture.user._id,
    });

const changePassword = (payload) =>
    request(app)
        .patch('/api/users/me/password')
        .set(headers)
        .send(payload);

describe('User password functional API', () => {

    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        fixture = await createUserFixture({
            password: CURRENT_PASSWORD,
        });

        headers = authHeaders(fixture.id);

        const stored = await getStoredUser();

        assert.equal(
            await bcrypt.compare(
                CURRENT_PASSWORD,
                stored.password,
            ),
            true,
        );
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('changes password and verifies new login credentials', async () => {
        const before = await getStoredUser();

        const response = await changePassword({
            currentPassword: CURRENT_PASSWORD,
            newPassword: NEW_PASSWORD,
        });

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        assert.equal(
            response.body.message,
            'Password changed successfully',
        );

        const stored = await getStoredUser();

        // The new password must be hashed.
        assert.notEqual(
            stored.password,
            NEW_PASSWORD,
        );

        assert.notEqual(
            stored.password,
            before.password,
        );

        assert.equal(
            await bcrypt.compare(
                NEW_PASSWORD,
                stored.password,
            ),
            true,
        );

        assert.equal(
            await bcrypt.compare(
                CURRENT_PASSWORD,
                stored.password,
            ),
            false,
        );

        assert.equal(
            bcrypt.getRounds(stored.password),
            12,
        );

        // Unrelated user fields must remain unchanged.
        assert.deepEqual(stored, {
            ...before,
            password: stored.password,
            updatedAt: stored.updatedAt,
        });

        // Old credentials must no longer work.
        const oldLogin = await request(app)
            .post('/api/auth/login')
            .send({
                email: stored.email,
                password: CURRENT_PASSWORD,
            });

        assertErrorResponse(oldLogin, 401);

        assertNoSensitiveFields(oldLogin.body);

        // New credentials must work.
        const newLogin = await request(app)
            .post('/api/auth/login')
            .send({
                email: stored.email,
                password: NEW_PASSWORD,
            });

        assertSuccessResponse(newLogin, 200);

        assert.ok(newLogin.body.data.token);

        assert.equal(
            newLogin.body.data.user.id,
            fixture.id,
        );

        assertNoSensitiveFields(
            newLogin.body.data.user,
        );
    });

    test('rejects an incorrect current password', async () => {
        const before = await getStoredUser();

        const response = await changePassword({
            currentPassword: 'IncorrectPassword@123',
            newPassword: NEW_PASSWORD,
        });

        assertErrorResponse(
            response,
            400,
            'Current password is incorrect',
        );

        assertNoSensitiveFields(response.body);

        assert.deepEqual(
            await getStoredUser(),
            before,
        );
    });

    test('rejects identical current and new passwords', async () => {
        const before = await getStoredUser();

        const response = await changePassword({
            currentPassword: CURRENT_PASSWORD,
            newPassword: CURRENT_PASSWORD,
        });

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.deepEqual(
            await getStoredUser(),
            before,
        );
    });

    test('rejects a weak new password', async () => {
        const before = await getStoredUser();

        const response = await changePassword({
            currentPassword: CURRENT_PASSWORD,
            newPassword: 'weak',
        });

        assertErrorResponse(response, 400);

        assertNoSensitiveFields(response.body);

        assert.deepEqual(
            await getStoredUser(),
            before,
        );
    });
});
