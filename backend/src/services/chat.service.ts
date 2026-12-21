import { Types } from 'mongoose';

import Booking from '../models/booking.model.js';
import Message from '../models/message.model.js';
import User from '../models/user.model.js';

import {
  chatBookingIdSchema,
  sendMessageSchema,
} from '../validators/chat.validator.js';

export class ChatError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ChatError';
  }
}

const writableStatuses = new Set([
  'confirmed',
  'in_progress',
]);

const readableStatuses = new Set([
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
]);

// Verify account status and booking membership.
export const authorizeChat = async (
  bookingId: string,
  userId: string,
  requireWritable = false,
) => {
  if (!chatBookingIdSchema.safeParse(bookingId).success) {
    throw new ChatError(400, 'Invalid booking ID');
  }

  if (!chatBookingIdSchema.safeParse(userId).success) {
    throw new ChatError(401, 'Invalid authentication');
  }

  const user = await User.findById(userId)
    .select('_id isActive')
    .lean();

  if (!user) {
    throw new ChatError(401, 'User no longer exists');
  }

  if (!user.isActive) {
    throw new ChatError(403, 'Your account is inactive');
  }

  const booking = await Booking.findOne({
    _id: bookingId,

    $or: [
      { driver: userId },
      { passenger: userId },
    ],
  })
    .select('_id driver passenger status')
    .lean();

  if (!booking) {
    throw new ChatError(404, 'Conversation not found');
  }

  if (!readableStatuses.has(booking.status)) {
    throw new ChatError(
      403,
      'Conversation is unavailable',
    );
  }

  const canSend = writableStatuses.has(
    booking.status,
  );

  if (requireWritable && !canSend) {
    throw new ChatError(
      409,
      'This conversation is read-only',
    );
  }

  const senderId = user._id.toString();

  const driverId = booking.driver.toString();

  const passengerId = booking.passenger.toString();

  const recipientId =
    senderId === driverId
      ? passengerId
      : driverId;

  if (senderId === recipientId) {
    throw new ChatError(
      409,
      'Invalid conversation participants',
    );
  }

  if (requireWritable) {
    const recipient = await User.findById(recipientId)
      .select('_id isActive')
      .lean();

    if (!recipient || !recipient.isActive) {
      throw new ChatError(
        409,
        'Recipient is unavailable',
      );
    }
  }

  return {
    bookingId: booking._id.toString(),
    senderId,
    recipientId,
    status: booking.status,
    canSend,
  };
};

// Return only explicitly permitted message fields.
const serializeMessage = (message: {
  _id: Types.ObjectId;
  booking: Types.ObjectId;
  sender: Types.ObjectId;
  recipient: Types.ObjectId;
  content: string;
  readAt?: Date | null;
  createdAt: Date;
}) => ({
  id: message._id.toString(),

  bookingId: message.booking.toString(),

  senderId: message.sender.toString(),

  recipientId: message.recipient.toString(),

  content: message.content,

  readAt: message.readAt?.toISOString() ?? null,

  createdAt: message.createdAt.toISOString(),
});

// Validate, authorize and persist a new message.
export const sendChatMessage = async (
  userId: string,
  input: unknown,
) => {
  const validation = sendMessageSchema.safeParse(
    input,
  );

  if (!validation.success) {
    throw new ChatError(
      400,
      'Invalid message. Enter 1 to 1000 characters.',
    );
  }

  const { bookingId, content } = validation.data;

  const authorization = await authorizeChat(
    bookingId,
    userId,
    true,
  );

  const session = await Booking.startSession();

  try {
    return await session.withTransaction(async () => {
      // Serialize message creation against booking
      // cancellation and journey completion.
      const booking = await Booking.findOneAndUpdate(
        {
          _id: authorization.bookingId,

          $or: [
            { driver: authorization.senderId },
            { passenger: authorization.senderId },
          ],

          status: {
            $in: ['confirmed', 'in_progress'],
          },
        },
        {
          $currentDate: {
            updatedAt: true,
          },
        },
        {
          session,
          timestamps: false,
          returnDocument: 'after',
        },
      );

      if (!booking) {
        throw new ChatError(
          409,
          'This conversation is read-only',
        );
      }

      const message = new Message({
        booking: authorization.bookingId,
        sender: authorization.senderId,
        recipient: authorization.recipientId,
        content,
      });

      await message.save({ session });

      return serializeMessage(message);
    });
  } finally {
    await session.endSession();
  }
};

// Retrieve paginated conversation history.
export const getChatHistory = async (
  bookingId: string,
  userId: string,
  page = 1,
  limit = 30,
) => {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new ChatError(
      400,
      'Invalid pagination parameters',
    );
  }

  const authorization = await authorizeChat(
    bookingId,
    userId,
  );

  const filter = {
    booking: authorization.bookingId,
  };

  const [messages, total, unreadCount] =
    await Promise.all([
      Message.find(filter)
        .sort({
          createdAt: -1,
          _id: -1,
        })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Message.countDocuments(filter),

      Message.countDocuments({
        ...filter,
        recipient: authorization.senderId,
        readAt: null,
      }),
    ]);

  return {
    bookingId: authorization.bookingId,

    bookingStatus: authorization.status,

    canSend: authorization.canSend,

    messages: messages
      .reverse()
      .map(serializeMessage),

    unreadCount,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  };
};

// Mark only messages received by the current user.
export const markChatMessagesRead = async (
  bookingId: string,
  userId: string,
) => {
  const authorization = await authorizeChat(
    bookingId,
    userId,
  );

  const readAt = new Date();

  const result = await Message.updateMany(
    {
      booking: authorization.bookingId,

      recipient: authorization.senderId,

      readAt: null,
    },
    {
      $set: {
        readAt,
      },
    },
  );

  return {
    bookingId: authorization.bookingId,

    updatedCount: result.modifiedCount,

    readAt: readAt.toISOString(),
  };
};

// Count unread messages in one authorized conversation.
export const getChatUnreadCount = async (
  bookingId: string,
  userId: string,
) => {
  const authorization = await authorizeChat(
    bookingId,
    userId,
  );

  const unreadCount = await Message.countDocuments({
    booking: authorization.bookingId,

    recipient: authorization.senderId,

    readAt: null,
  });

  return {
    bookingId: authorization.bookingId,
    unreadCount,
  };
};
