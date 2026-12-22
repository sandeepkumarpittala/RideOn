
import assert from 'node:assert/strict';

const PRIVATE_FIELDS = new Set([
    'password',
    'passwordhash',
    'hashedpassword',
    'currentpassword',
    'newpassword',
    'jwtsecret',
    'secret',
    'riderevision',
    'activityrevision',
    'stack',
    'keyvalue',
    'keypattern',
    'connectionstring',
    'mongodb_uri',
]);

// ========================================
// Verify successful API response
// ========================================

export const assertSuccessResponse = (
    response,
    expectedStatus = 200,
) => {
    assert.equal(
        response.status,
        expectedStatus,
    );

    assert.equal(
        response.body.success,
        true,
    );
};

// ========================================
// Verify failed API response
// ========================================

export const assertErrorResponse = (
    response,
    expectedStatus,
    expectedMessage,
) => {
    assert.equal(
        response.status,
        expectedStatus,
    );

    assert.equal(
        response.body.success,
        false,
    );

    assert.equal(
        typeof response.body.message,
        'string',
    );

    assert.ok(
        response.body.message.length > 0,
    );

    if (expectedMessage !== undefined) {
        assert.equal(
            response.body.message,
            expectedMessage,
        );
    }
};

// ========================================
// Verify sensitive fields are not exposed
// ========================================

export const assertNoSensitiveFields = (
    value,
    options = {},
    path = 'response',
) => {
    const {
        allowToken = false,
    } = options;

    if (
        value === null ||
        typeof value !== 'object'
    ) {
        return;
    }

    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            assertNoSensitiveFields(
                item,
                options,
                `${path}[${index}]`,
            );
        });

        return;
    }

    for (const [key, item] of Object.entries(value)) {
        const normalizedKey = key.toLowerCase();

        assert.ok(
            !PRIVATE_FIELDS.has(normalizedKey),
            `Sensitive field exposed: ${path}.${key}`,
        );

        if (
            [
                'token',
                'accesstoken',
                'refreshtoken',
            ].includes(normalizedKey)
        ) {
            assert.ok(
                allowToken &&
                path === 'response.data' &&
                normalizedKey === 'token',

                `Unexpected token: ${path}.${key}`,
            );
        }

        assertNoSensitiveFields(
            item,
            options,
            `${path}.${key}`,
        );
    }
};
