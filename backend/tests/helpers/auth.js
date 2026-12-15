
import assert from 'node:assert/strict';

import jwt from 'jsonwebtoken';

import {
    assertTestDatabase,
} from '../setup/database.js';

// ========================================
// Generate test authentication token
// ========================================

export const createTestToken = (
    userId,
    options = {},
) => {
    assertTestDatabase();

    assert.equal(
        process.env.NODE_ENV,
        'test',
    );

    const secret = process.env.JWT_SECRET;

    assert.ok(
        secret && secret.length >= 64,
        'Test JWT secret is unavailable',
    );

    return jwt.sign(
        {
            userId: String(userId),
        },

        secret,

        {
            expiresIn: '1h',
            ...options,
            algorithm: 'HS256',
        },
    );
};

// ========================================
// Generate authorization headers
// ========================================

export const authHeaders = (userId) => {
    return {
        Authorization:
            `Bearer ${createTestToken(userId)}`,
    };
};
