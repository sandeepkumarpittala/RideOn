import type { Server as HttpServer } from 'node:http';

import { Server } from 'socket.io';

import jwt from 'jsonwebtoken';

import User from '../models/user.model.js';

import {
  authorizeChat,
  ChatError,
  sendChatMessage,
} from '../services/chat.service.js';

import {
  chatBookingIdSchema,
  joinChatSchema,
} from '../validators/chat.validator.js';

type SocketIdentity = {
  userId: string;
  expiresAt: number;
};

type Ack = (response: {
  success: boolean;
  message?: string;
  statusCode?: number;
  data?: unknown;
}) => void;

const RATE_WINDOW_MS = 60_000;
const MAX_EVENTS = 60;
const MAX_MESSAGES = 30;

const userRoom = (userId: string) =>
  `user:${userId}`;

const verifySocketToken = (
  token: unknown,
): SocketIdentity => {
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > 4096
  ) {
    throw new ChatError(
      401,
      'Authentication token is required',
    );
  }

  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 64) {
    throw new Error('JWT configuration unavailable');
  }

  const decoded = jwt.verify(token, secret, {
    algorithms: ['HS256'],
  });

  if (
    typeof decoded === 'string' ||
    !chatBookingIdSchema.safeParse(
      decoded.userId,
    ).success ||
    typeof decoded.exp !== 'number'
  ) {
    throw new ChatError(
      401,
      'Invalid authentication token',
    );
  }

  return {
    userId: String(decoded.userId).toLowerCase(),
    expiresAt: decoded.exp * 1000,
  };
};

export const initializeSocket = (
  httpServer: HttpServer,
): Server => {
  const allowedOrigin =
    process.env.CLIENT_URL ||
    'http://localhost:5173';

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
      methods: ['GET', 'POST'],
    },

    allowRequest: (req, callback) => {
      const origin = req.headers.origin;

      callback(
        null,
        !origin || origin === allowedOrigin,
      );
    },

    maxHttpBufferSize: 16 * 1024,

    pingInterval: 25_000,

    pingTimeout: 20_000,
  });

  const rateLimits = new Map<
    string,
    {
      resetAt: number;
      events: number;
      messages: number;
    }
  >();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();

    for (const [userId, entry] of rateLimits) {
      if (entry.resetAt <= now) {
        rateLimits.delete(userId);
      }
    }
  }, RATE_WINDOW_MS);

  cleanupTimer.unref();

  httpServer.once('close', () => {
    clearInterval(cleanupTimer);
    rateLimits.clear();
  });

  const consumeRateLimit = (
    userId: string,
    isMessage: boolean,
  ) => {
    const now = Date.now();

    let entry = rateLimits.get(userId);

    if (!entry || entry.resetAt <= now) {
      entry = {
        resetAt: now + RATE_WINDOW_MS,
        events: 0,
        messages: 0,
      };

      rateLimits.set(userId, entry);
    }

    entry.events += 1;

    if (isMessage) {
      entry.messages += 1;
    }

    if (
      entry.events > MAX_EVENTS ||
      (isMessage && entry.messages > MAX_MESSAGES)
    ) {
      throw new ChatError(
        429,
        'Too many chat requests. Try again later.',
      );
    }
  };

  // Authenticate socket connections.
  io.use(async (socket, next) => {
    try {
      const identity = verifySocketToken(
        socket.handshake.auth?.token,
      );

      const user = await User.findById(
        identity.userId,
      )
        .select('_id isActive')
        .lean();

      if (
        !user ||
        !user.isActive ||
        Date.now() >= identity.expiresAt
      ) {
        next(new Error('Authentication failed'));
        return;
      }

      socket.data.identity = identity;

      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const identity =
      socket.data.identity as SocketIdentity;

    const { userId, expiresAt } = identity;

    // Clients cannot choose arbitrary user rooms.
    void socket.join(userRoom(userId));

    const expirationTimer = setInterval(() => {
      if (Date.now() >= expiresAt) {
        socket.disconnect(true);
      }
    }, 1000);

    expirationTimer.unref();

    socket.on('disconnect', () => {
      clearInterval(expirationTimer);
    });

    const assertAuthenticated = () => {
      if (
        !socket.connected ||
        Date.now() >= expiresAt
      ) {
        socket.disconnect(true);

        throw new ChatError(
          401,
          'Authentication expired',
        );
      }
    };

    const respondError = (
      error: unknown,
      ack: Ack,
    ) => {
      if (error instanceof ChatError) {
        ack({
          success: false,
          statusCode: error.statusCode,
          message: error.message,
        });

        return;
      }

      console.error(
        '[Chat] Unexpected operation failure',
      );

      ack({
        success: false,
        statusCode: 500,
        message: 'Chat operation failed',
      });
    };

    // Verify conversation access.
    socket.on(
      'chat:join',
      async (payload: unknown, ack: Ack) => {
        if (typeof ack !== 'function') {
          return;
        }

        try {
          assertAuthenticated();

          consumeRateLimit(userId, false);

          const result =
            joinChatSchema.safeParse(payload);

          if (!result.success) {
            throw new ChatError(
              400,
              'Invalid conversation request',
            );
          }

          const access = await authorizeChat(
            result.data.bookingId,
            userId,
          );

          assertAuthenticated();

          ack({
            success: true,
            data: {
              bookingId: access.bookingId,
              bookingStatus: access.status,
              canSend: access.canSend,
            },
          });
        } catch (error) {
          respondError(error, ack);
        }
      },
    );

    // Save messages before delivering them.
    socket.on(
      'chat:send',
      async (payload: unknown, ack: Ack) => {
        if (typeof ack !== 'function') {
          return;
        }

        try {
          assertAuthenticated();

          consumeRateLimit(userId, true);

          const message = await sendChatMessage(
            userId,
            payload,
          );

          // Acknowledge the persisted message.
          ack({
            success: true,
            data: message,
          });

          // Delivery failure must not be reported
          // as a database persistence failure.
          try {
            const activeUsers = await User.find({
              _id: {
                $in: [
                  message.senderId,
                  message.recipientId,
                ],
              },
              isActive: true,
            })
              .select('_id')
              .lean();

            for (const user of activeUsers) {
              const targetId = user._id.toString();

              const sockets = await io
                .in(userRoom(targetId))
                .fetchSockets();

              for (const target of sockets) {
                const targetIdentity =
                  target.data.identity as
                    | SocketIdentity
                    | undefined;

                if (
                  targetIdentity &&
                  targetIdentity.userId === targetId &&
                  Date.now() <
                    targetIdentity.expiresAt
                ) {
                  target.emit(
                    'chat:message',
                    message,
                  );
                }
              }
            }
          } catch {
            console.error(
              '[Chat] Real-time delivery failed',
            );
          }
        } catch (error) {
          respondError(error, ack);
        }
      },
    );
  });

  console.log(
    'Socket.IO chat server initialized',
  );

  return io;
};
