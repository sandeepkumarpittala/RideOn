
import { rateLimit } from 'express-rate-limit';

const ONE_MINUTE = 60 * 1000;

const FIFTEEN_MINUTES = 15 * ONE_MINUTE;

const ONE_HOUR = 60 * ONE_MINUTE;

// Shared rate-limiter factory.
const createRateLimiter = (
  windowMs: number,
  limit: number,
  message: string,
) => {
  return rateLimit({
    windowMs,

    limit,

    // Use standardized rate-limit response headers.
    standardHeaders: 'draft-8',

    // Disable legacy X-RateLimit headers.
    legacyHeaders: false,

    // Count both successful and failed requests.
    skipSuccessfulRequests: false,
    skipFailedRequests: false,

    // Do not silently bypass rate limiting
    // if the rate-limit store encounters an error.
    passOnStoreError: false,

    // Return a consistent JSON response.
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message,
      });
    },
  });
};

// General API protection.
// Maximum 200 requests per 15 minutes.
export const apiLimiter = createRateLimiter(
  FIFTEEN_MINUTES,
  200,
  'Too many requests. Please try again later.',
);

// Login brute-force protection.
// Maximum 10 requests per 15 minutes.
export const loginLimiter = createRateLimiter(
  FIFTEEN_MINUTES,
  10,
  'Too many login attempts. Please try again later.',
);

// Registration abuse protection.
// Maximum 5 requests per hour.
export const registerLimiter = createRateLimiter(
  ONE_HOUR,
  5,
  'Too many registration attempts. Please try again later.',
);

// Password change abuse protection.
// Maximum 5 requests per 15 minutes.
export const passwordChangeLimiter = createRateLimiter(
  FIFTEEN_MINUTES,
  5,
  'Too many password change attempts. Please try again later.',
);
