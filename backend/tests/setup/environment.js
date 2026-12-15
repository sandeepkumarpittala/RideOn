
import { randomBytes } from 'node:crypto';

export const TEST_DATABASE_NAME = 'rideon_test';

export const configureTestEnvironment = () => {
    // Never use development database credentials.
    delete process.env.MONGODB_URI;

    process.env.NODE_ENV = 'test';

    process.env.JWT_SECRET =
        randomBytes(64).toString('hex');

    process.env.JWT_EXPIRES_IN = '1h';

    process.env.CLIENT_URL =
        'http://localhost:5173';
};
