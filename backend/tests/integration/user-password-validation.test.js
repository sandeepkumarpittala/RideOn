
import {
    describe,
    test,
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
} from '../setup/database.js';

import {
    createUserFixture,
} from '../helpers/fixtures.js';

import {
    authHeaders,
} from '../helpers/auth.js';

import {
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

const CURRENT_PASSWORD = 'OriginalPassword@123';
const NEW_PASSWORD = 'UpdatedPassword@456';

let app;
let fixture;
let headers;

const getStoredUser = () =>
    mongoose.connection.db
        .collection('users')
        .findOne({
            _id: fixture.user._id,
        });

const changePassword = (payload) =>
    request(app)
        .patch('/api/users/me/password')
        .set(headers)
        .send(payload);

const assertRejectedUpdate = async (
    payload,
    expectedValidationMessage,
) => {
    const before = await getStoredUser();

    const response = await changePassword(payload);

    assertErrorResponse(
        response,
        400,
        'Validation failed',
    );

    assertNoSensitiveFields(response.body);

    if (expectedValidationMessage) {
        assert.ok(
            response.body.errors.some(
                (error) =>
                    error.message ===
                    expectedValidationMessage,
            ),
        );
    }

    assert.deepEqual(
        await getStoredUser(),
        before,
    );
};

describe('User password validation API', () => {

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
    });

    after(async () => {
        await stopTestDatabase();

        assert.equal(
            mongoose.connection.readyState,
            0,
        );
    });

    test('rejects missing password fields', async () => {
        await assertRejectedUpdate({});
    });

    test('rejects current password exceeding 72 ASCII bytes', async () => {
        const oversizedPassword =
            'Aa1!' + 'x'.repeat(69);

        assert.equal(
            Buffer.byteLength(
                oversizedPassword,
                'utf8',
            ),
            73,
        );

        await assertRejectedUpdate(
            {
                currentPassword: oversizedPassword,
                newPassword: NEW_PASSWORD,
            },
            'Password cannot exceed 72 bytes',
        );
    });

    test('rejects new password exceeding 72 UTF-8 bytes', async () => {
        const oversizedPassword =
            'Aa1!' +
            String.fromCodePoint(0x1F600).repeat(18);

        assert.equal(
            Buffer.byteLength(
                oversizedPassword,
                'utf8',
            ),
            76,
        );

        await assertRejectedUpdate(
            {
                currentPassword: CURRENT_PASSWORD,
                newPassword: oversizedPassword,
            },
            'Password cannot exceed 72 bytes',
        );
    });

    test('rejects protected field injection', async () => {
        await assertRejectedUpdate({
            currentPassword: CURRENT_PASSWORD,
            newPassword: NEW_PASSWORD,
            role: 'admin',
            isActive: false,
            email: 'unauthorized@example.com',
        });
    });
});
