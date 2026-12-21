import type {
  Response,
  NextFunction,
} from 'express';

import type {
  AuthRequest,
} from '../middleware/auth.middleware.js';

import {
  ChatError,
  getChatHistory,
  markChatMessagesRead,
  getChatUnreadCount,
} from '../services/chat.service.js';

import {
  chatBookingIdSchema,
  chatHistoryQuerySchema,
} from '../validators/chat.validator.js';

// Return controlled errors without exposing internals.
const handleChatError = (
  error: unknown,
  res: Response,
  next: NextFunction,
): void => {
  if (error instanceof ChatError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });

    return;
  }

  next(error);
};

// Validate authentication and booking ID.
const getChatContext = (req: AuthRequest) => {
  if (!req.user) {
    throw new ChatError(
      401,
      'Authentication required',
    );
  }

  const result = chatBookingIdSchema.safeParse(
    req.params.bookingId,
  );

  if (!result.success) {
    throw new ChatError(
      400,
      'Invalid booking ID',
    );
  }

  return {
    userId: req.user.id,
    bookingId: result.data,
  };
};

// GET /api/chat/:bookingId/messages
export const getMessages = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { userId, bookingId } =
      getChatContext(req);

    const queryResult =
      chatHistoryQuerySchema.safeParse(req.query);

    if (!queryResult.success) {
      throw new ChatError(
        400,
        'Invalid pagination parameters',
      );
    }

    const { page, limit } = queryResult.data;

    const data = await getChatHistory(
      bookingId,
      userId,
      page,
      limit,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleChatError(error, res, next);
  }
};

// PATCH /api/chat/:bookingId/read
export const markMessagesRead = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { userId, bookingId } =
      getChatContext(req);

    // This endpoint does not accept body fields.
    if (
      req.body !== undefined &&
      (
        req.body === null ||
        typeof req.body !== 'object' ||
        Array.isArray(req.body) ||
        Object.keys(req.body).length > 0
      )
    ) {
      throw new ChatError(
        400,
        'Unexpected request body fields',
      );
    }

    const data = await markChatMessagesRead(
      bookingId,
      userId,
    );

    res.status(200).json({
      success: true,
      message: 'Messages marked as read',
      data,
    });
  } catch (error) {
    handleChatError(error, res, next);
  }
};

// GET /api/chat/:bookingId/unread
export const getUnreadCount = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { userId, bookingId } =
      getChatContext(req);

    const data = await getChatUnreadCount(
      bookingId,
      userId,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleChatError(error, res, next);
  }
};
