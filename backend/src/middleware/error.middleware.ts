
import type { ErrorRequestHandler } from 'express';

interface SafeErrorResponse {
  statusCode: number;
  message: string;
}

// Identify known request parsing errors.
const classifyRequestError = (
  error: unknown,
): SafeErrorResponse | null => {
  if (
    typeof error !== 'object' ||
    error === null ||
    !('type' in error) ||
    typeof error.type !== 'string'
  ) {
    return null;
  }

  switch (error.type) {
    case 'entity.parse.failed':
      return {
        statusCode: 400,
        message: 'Malformed request body',
      };

    case 'request.aborted':
      return {
        statusCode: 400,
        message: 'Request was aborted',
      };

    case 'request.size.invalid':
      return {
        statusCode: 400,
        message: 'Invalid request body size',
      };

    case 'querystring.parse.rangeError':
      return {
        statusCode: 400,
        message: 'Request body nesting is too deep',
      };

    case 'entity.too.large':
      return {
        statusCode: 413,
        message: 'Request body is too large',
      };

    case 'parameters.too.many':
      return {
        statusCode: 413,
        message: 'Too many request parameters',
      };

    case 'charset.unsupported':
      return {
        statusCode: 415,
        message: 'Unsupported character encoding',
      };

    case 'encoding.unsupported':
      return {
        statusCode: 415,
        message: 'Unsupported content encoding',
      };

    default:
      return null;
  }
};

// Centralized error-handling middleware.
export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
): void => {
  // A response has already started.
  // Delegate a sanitized error to Express.
  if (res.headersSent) {
    next(
      new Error(
        'Request failed after response headers were sent',
      ),
    );

    return;
  }

  // Handle recognized client request errors.
  const requestError = classifyRequestError(error);

  if (requestError) {
    res.status(requestError.statusCode).json({
      success: false,
      message: requestError.message,
    });

    return;
  }

  // Log only controlled information.
  console.error('[API Error] Unexpected request failure');

  // Unknown errors receive a safe HTTP 500 response.
  res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
};
