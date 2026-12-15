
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
    assertSuccessResponse,
    assertErrorResponse,
    assertNoSensitiveFields,
} from '../helpers/assertions.js';

let app;
let fixture;
let headers;

const users = () =>
    mongoose.connection.db.collection('users');

const getStoredUser = () =>
    users().findOne({
        _id: fixture.user._id,
    });

const updateProfile = (payload) =>
    request(app)
        .patch('/api/users/me')
        .set(headers)
        .send(payload);

// Verify that rejected requests do not
// modify the original database document.
const assertUserUnchanged = async (before) => {
    const after = await getStoredUser();

    assert.deepEqual(after, before);
};

// Verify successful response and database persistence.
const assertUpdatedProfile = async (
    response,
    expected,
    before,
) => {
    assertSuccessResponse(response, 200);

    assertNoSensitiveFields(response.body);

    const profile = response.body.data.user;

    const stored = await getStoredUser();

    assert.ok(stored);

    assert.equal(profile.id, fixture.id);

    for (const [field, value] of Object.entries(expected)) {
        assert.equal(profile[field], value);

        assert.equal(stored[field], value);
    }

    // All unrelated database fields must remain unchanged.
    const expectedDocument = {
        ...before,
        ...expected,
        updatedAt: stored.updatedAt,
    };

    assert.deepEqual(stored, expectedDocument);

    assert.ok(stored.updatedAt instanceof Date);

    assert.ok(
        stored.updatedAt.getTime() >=
        before.updatedAt.getTime(),
    );

    // Verify the exact public profile response fields.
    const allowedFields = [
        'id',
        'name',
        'email',
        'phone',
        'role',
        'isActive',
        'createdAt',
        'updatedAt',
    ];

    for (const field of Object.keys(profile)) {
        assert.ok(
            allowedFields.includes(field),
            `Unexpected profile field: ${field}`,
        );
    }

    assert.equal(profile.email, before.email);

    assert.equal(profile.role, before.role);

    assert.equal(profile.isActive, before.isActive);
};

describe('User profile update API', () => {

    before(async () => {
        await startTestDatabase();

        app = (
            await import('../../dist/app.js')
        ).default;
    });

    beforeEach(async () => {
        await clearTestDatabase();

        fixture = await createUserFixture({
            name: 'Original Test User',
            phone: '9876543210',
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

    // ========================================
    // SUCCESSFUL PROFILE UPDATES
    // ========================================

    test('updates the authenticated users name', async () => {
        const before = await getStoredUser();

        const payload = {
            name: 'Updated Test User',
        };

        const response = await updateProfile(payload);

        await assertUpdatedProfile(
            response,
            payload,
            before,
        );
    });

    test('updates the authenticated users phone', async () => {
        const before = await getStoredUser();

        const payload = {
            phone: '8765432109',
        };

        const response = await updateProfile(payload);

        await assertUpdatedProfile(
            response,
            payload,
            before,
        );
    });

    test('updates name and phone together', async () => {
        const before = await getStoredUser();

        const payload = {
            name: 'New Profile Name',
            phone: '7654321098',
        };

        const response = await updateProfile(payload);

        await assertUpdatedProfile(
            response,
            payload,
            before,
        );

        // Verify the updated profile is returned
        // by the authentication profile endpoint.
        const profileResponse = await request(app)
            .get('/api/auth/me')
            .set(headers);

        assertSuccessResponse(profileResponse, 200);

        assertNoSensitiveFields(profileResponse.body);

        assert.equal(
            profileResponse.body.data.user.name,
            payload.name,
        );

        assert.equal(
            profileResponse.body.data.user.phone,
            payload.phone,
        );
    });

    test('normalizes whitespace in profile fields', async () => {
        const before = await getStoredUser();

        const response = await updateProfile({
            name: '   Trimmed Test User   ',
            phone: '   9876501234   ',
        });

        await assertUpdatedProfile(
            response,
            {
                name: 'Trimmed Test User',
                phone: '9876501234',
            },
            before,
        );
    });

    // ========================================
    // PROFILE VALIDATION
    // ========================================

    test('rejects an empty profile update', async () => {
        const before = await getStoredUser();

        const response = await updateProfile({});

        assertErrorResponse(
            response,
            400,
            'Validation failed',
        );

        assertNoSensitiveFields(response.body);

        await assertUserUnchanged(before);
    });

    test('rejects invalid profile name lengths', async () => {
        const before = await getStoredUser();

        const invalidNames = [
            '',
            'A',
            '   ',
            'A'.repeat(51),
        ];

        for (const name of invalidNames) {
            const response = await updateProfile({
                name,
            });

            assertErrorResponse(response, 400);

            assertNoSensitiveFields(response.body);

            await assertUserUnchanged(before);
        }
    });

    test('rejects invalid Indian mobile numbers', async () => {
        const before = await getStoredUser();

        const invalidPhones = [
            '',
            '1234567890',
            '987654321',
            '98765432101',
            'abcdefghij',
            '+919876543210',
        ];

        for (const phone of invalidPhones) {
            const response = await updateProfile({
                phone,
            });

            assertErrorResponse(response, 400);

            assertNoSensitiveFields(response.body);

            await assertUserUnchanged(before);
        }
    });

    // ========================================
    // MASS ASSIGNMENT PROTECTION
    // ========================================

    test('rejects modification of protected user fields', async () => {
        const before = await getStoredUser();

        const otherUser = await createUserFixture();

        const forbiddenUpdates = [
            { role: 'admin' },
            { email: 'changed@example.com' },
            { password: 'UnsafePassword@123' },
            { isActive: false },
            { _id: otherUser.id },
            { id: otherUser.id },
            { createdAt: new Date().toISOString() },
            { updatedAt: new Date().toISOString() },
        ];

        for (const forbidden of forbiddenUpdates) {
            const response = await updateProfile({
                name: 'Unauthorized Change',
                ...forbidden,
            });

            assertErrorResponse(response, 400);

            assertNoSensitiveFields(response.body);

            await assertUserUnchanged(before);
        }
    });

    // ========================================
    // AUTHENTICATION SECURITY
    // ========================================

    test('rejects unauthenticated profile updates', async () => {
        const before = await getStoredUser();

        const response = await request(app)
            .patch('/api/users/me')
            .send({
                name: 'Unauthorized User',
            });

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);

        await assertUserUnchanged(before);
    });

    test('rejects invalid JWT during profile update', async () => {
        const before = await getStoredUser();

        const response = await request(app)
            .patch('/api/users/me')
            .set(
                'Authorization',
                'Bearer invalid-test-token',
            )
            .send({
                name: 'Unauthorized User',
            });

        assertErrorResponse(response, 401);

        assertNoSensitiveFields(response.body);

        await assertUserUnchanged(before);
    });

    test('rejects profile updates from inactive accounts', async () => {
        const inactive = await createUserFixture({
            isActive: false,
        });

        const before = await users().findOne({
            _id: inactive.user._id,
        });

        const response = await request(app)
            .patch('/api/users/me')
            .set(authHeaders(inactive.id))
            .send({
                name: 'Inactive Account Update',
            });

        assertErrorResponse(response, 403);

        assertNoSensitiveFields(response.body);

        const after = await users().findOne({
            _id: inactive.user._id,
        });

        assert.deepEqual(after, before);
    });

    // ========================================
    // USER ACCOUNT ISOLATION
    // ========================================

    test('updates only the authenticated users profile', async () => {
        const otherUser = await createUserFixture({
            name: 'Independent Test User',
            phone: '8765432109',
        });

        const before = await getStoredUser();

        const otherBefore = await users().findOne({
            _id: otherUser.user._id,
        });

        const payload = {
            name: 'First Account Updated',
            phone: '7654321098',
        };

        const response = await updateProfile(payload);

        await assertUpdatedProfile(
            response,
            payload,
            before,
        );

        const otherAfter = await users().findOne({
            _id: otherUser.user._id,
        });

        assert.deepEqual(otherAfter, otherBefore);

        const otherProfile = await request(app)
            .get('/api/auth/me')
            .set(authHeaders(otherUser.id));

        assertSuccessResponse(otherProfile, 200);

        assertNoSensitiveFields(otherProfile.body);

        assert.equal(
            otherProfile.body.data.user.id,
            otherUser.id,
        );

        assert.equal(
            otherProfile.body.data.user.name,
            otherBefore.name,
        );

        assert.equal(
            otherProfile.body.data.user.phone,
            otherBefore.phone,
        );

        assert.equal(
            await users().countDocuments(),
            2,
        );
    });
});
