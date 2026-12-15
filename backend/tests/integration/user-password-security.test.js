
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
const OTHER_PASSWORD = 'IndependentPassword@789';

let app;
let fixture;

const users = () =>
    mongoose.connection.db.collection('users');

const getStoredUser = () =>
    users().findOne({
        _id: fixture.user._id,
    });

const passwordPayload = {
    currentPassword: CURRENT_PASSWORD,
    newPassword: NEW_PASSWORD,
};

describe('User password security API', () => {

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
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('rejects unauthenticated password changes', async () => {
        const before = await getStoredUser();

        const response = await request(app)
            .patch('/api/users/me/password')
            .send(passwordPayload);

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);

        assert.deepEqual(
            await getStoredUser(),
            before,
        );
    });

    test('rejects password changes using invalid JWT', async () => {
        const before = await getStoredUser();

        const response = await request(app)
            .patch('/api/users/me/password')
            .set(
                'Authorization',
                'Bearer invalid-test-token',
            )
            .send(passwordPayload);

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);

        assert.deepEqual(
            await getStoredUser(),
            before,
        );
    });

    test('rejects password changes from inactive accounts', async () => {
        const inactive = await createUserFixture({
            password: CURRENT_PASSWORD,
            isActive: false,
        });

        const before = await users().findOne({
            _id: inactive.user._id,
        });

        const response = await request(app)
            .patch('/api/users/me/password')
            .set(authHeaders(inactive.id))
            .send(passwordPayload);

        assertErrorResponse(response, 403);

        assertNoSensitiveFields(response.body);

        const after = await users().findOne({
            _id: inactive.user._id,
        });

        assert.deepEqual(after, before);
    });

    test('changes only the authenticated users password', async () => {
        const otherUser = await createUserFixture({
            password: OTHER_PASSWORD,
        });

        const before = await getStoredUser();

        const otherBefore = await users().findOne({
            _id: otherUser.user._id,
        });

        assert.equal(
            await bcrypt.compare(
                OTHER_PASSWORD,
                otherBefore.password,
            ),
            true,
        );

        const response = await request(app)
            .patch('/api/users/me/password')
            .set(authHeaders(fixture.id))
            .send(passwordPayload);

        assertSuccessResponse(response, 200);

        assertNoSensitiveFields(response.body);

        const stored = await getStoredUser();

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

        const otherAfter = await users().findOne({
            _id: otherUser.user._id,
        });

        assert.deepEqual(
            otherAfter,
            otherBefore,
        );

        assert.equal(
            await bcrypt.compare(
                OTHER_PASSWORD,
                otherAfter.password,
            ),
            true,
        );

        assert.equal(
            await users().countDocuments(),
            2,
        );
    });
});
