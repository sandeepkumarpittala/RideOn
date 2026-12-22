import { Types } from 'mongoose';

import Review, {
  type IReview,
} from '../models/review.model.js';

import Booking from '../models/booking.model.js';
import User from '../models/user.model.js';

import {
  createReviewSchema,
  reviewObjectIdSchema,
  type ReviewHistoryQuery,
} from '../validators/review.validator.js';

export class ReviewError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ReviewError';
  }
}

const validateId = (
  value: string,
  message: string,
  statusCode = 400,
): string => {
  if (!reviewObjectIdSchema.safeParse(value).success) {
    throw new ReviewError(statusCode, message);
  }

  return value.toLowerCase();
};

const serializeReview = (
  review: IReview & { _id: Types.ObjectId },
) => ({
  id: review._id.toString(),
  bookingId: review.booking.toString(),
  reviewerId: review.reviewer.toString(),
  recipientId: review.recipient.toString(),
  recipientRole: review.recipientRole,
  rating: review.rating,
  comment: review.comment,
  createdAt: review.createdAt.toISOString(),
});

const getBookingContext = async (
  bookingId: string,
  userId: string,
) => {
  const validBookingId = validateId(
    bookingId,
    'Invalid booking ID',
  );

  const validUserId = validateId(
    userId,
    'Invalid authentication',
    401,
  );

  const user = await User.findById(validUserId)
    .select('_id isActive')
    .lean();

  if (!user) {
    throw new ReviewError(
      401,
      'User no longer exists',
    );
  }

  if (!user.isActive) {
    throw new ReviewError(
      403,
      'Your account is inactive',
    );
  }

  const booking = await Booking.findOne({
    _id: validBookingId,

    $or: [
      { driver: validUserId },
      { passenger: validUserId },
    ],
  })
    .select(
      '_id driver passenger status completedAt',
    )
    .lean();

  if (!booking) {
    throw new ReviewError(
      404,
      'Booking not found',
    );
  }

  const driverId = booking.driver.toString();
  const passengerId = booking.passenger.toString();

  const isDriver = driverId === validUserId;

  const recipientId = isDriver
    ? passengerId
    : driverId;

  const recipientRole = isDriver
    ? 'passenger' as const
    : 'driver' as const;

  if (recipientId === validUserId) {
    throw new ReviewError(
      409,
      'Self-reviews are not allowed',
    );
  }

  return {
    booking,
    reviewerId: validUserId,
    recipientId,
    recipientRole,
  };
};

// Check whether a participant can submit a review.
export const getReviewEligibility = async (
  bookingId: string,
  userId: string,
) => {
  const context = await getBookingContext(
    bookingId,
    userId,
  );

  const existingReview = await Review.findOne({
    booking: context.booking._id,
    reviewer: context.reviewerId,
  }).lean();

  const recipient = await User.findById(
    context.recipientId,
  )
    .select('_id name')
    .lean();

  const isCompleted =
    context.booking.status === 'completed' &&
    Boolean(context.booking.completedAt);

  const canReview =
    isCompleted &&
    !existingReview &&
    Boolean(recipient);

  let reason: string | null = null;

  if (!isCompleted) {
    reason = 'Only completed bookings can be reviewed';
  } else if (existingReview) {
    reason = 'You have already reviewed this booking';
  } else if (!recipient) {
    reason = 'Review recipient is unavailable';
  }

  return {
    bookingId: context.booking._id.toString(),
    bookingStatus: context.booking.status,
    canReview,
    hasReviewed: Boolean(existingReview),
    reason,

    recipient: recipient
      ? {
          id: recipient._id.toString(),
          name: recipient.name,
          role: context.recipientRole,
        }
      : null,

    existingReview: existingReview
      ? serializeReview(existingReview)
      : null,
  };
};

// Create a review after a completed journey.
export const createReview = async (
  userId: string,
  input: unknown,
) => {
  const validation =
    createReviewSchema.safeParse(input);

  if (!validation.success) {
    throw new ReviewError(
      400,
      'Invalid review. Enter a rating from 1 to 5 and a comment of up to 500 characters.',
    );
  }

  const {
    bookingId,
    rating,
    comment,
  } = validation.data;

  const context = await getBookingContext(
    bookingId,
    userId,
  );

  if (
    context.booking.status !== 'completed' ||
    !context.booking.completedAt
  ) {
    throw new ReviewError(
      409,
      'Only completed bookings can be reviewed',
    );
  }

  const recipientExists = await User.exists({
    _id: context.recipientId,
  });

  if (!recipientExists) {
    throw new ReviewError(
      409,
      'Review recipient is unavailable',
    );
  }

  try {
    const review = await Review.create({
      booking: context.booking._id,
      reviewer: context.reviewerId,
      recipient: context.recipientId,
      recipientRole: context.recipientRole,
      rating,
      comment,
    });

    return serializeReview(review);
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      throw new ReviewError(
        409,
        'You have already reviewed this booking',
      );
    }

    throw error;
  }
};

interface RatingAggregate {
  _id: 'driver' | 'passenger';
  count: number;
  totalRating: number;
}

const calculateAverage = (
  totalRating: number,
  count: number,
): number | null => {
  if (count === 0) {
    return null;
  }

  return Math.round(
    (totalRating / count) * 100,
  ) / 100;
};

// Calculate reputation from stored reviews.
export const getUserReputation = async (
  userId: string,
) => {
  const validUserId = validateId(
    userId,
    'Invalid user ID',
  );

  const user = await User.findById(validUserId)
    .select('_id name isActive')
    .lean();

  if (!user || !user.isActive) {
    throw new ReviewError(
      404,
      'User not found',
    );
  }

  const ratings =
    await Review.aggregate<RatingAggregate>([
      {
        $match: {
          isHidden: { $ne: true },

          recipient: new Types.ObjectId(
            validUserId,
          ),
        },
      },
      {
        $group: {
          _id: '$recipientRole',
          count: { $sum: 1 },
          totalRating: { $sum: '$rating' },
        },
      },
    ]);

  const driver = ratings.find(
    (item) => item._id === 'driver',
  );

  const passenger = ratings.find(
    (item) => item._id === 'passenger',
  );

  const driverCount = driver?.count ?? 0;
  const passengerCount = passenger?.count ?? 0;

  const driverTotal = driver?.totalRating ?? 0;
  const passengerTotal =
    passenger?.totalRating ?? 0;

  const totalReviews =
    driverCount + passengerCount;

  return {
    userId: validUserId,
    name: user.name,

    overall: {
      averageRating: calculateAverage(
        driverTotal + passengerTotal,
        totalReviews,
      ),
      reviewCount: totalReviews,
    },

    asDriver: {
      averageRating: calculateAverage(
        driverTotal,
        driverCount,
      ),
      reviewCount: driverCount,
    },

    asPassenger: {
      averageRating: calculateAverage(
        passengerTotal,
        passengerCount,
      ),
      reviewCount: passengerCount,
    },
  };
};

// Retrieve paginated received reviews.
export const getReceivedReviews = async (
  userId: string,
  query: ReviewHistoryQuery,
) => {
  const validUserId = validateId(
    userId,
    'Invalid user ID',
  );

  const { page, limit, role } = query;

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (
      role !== undefined &&
      role !== 'driver' &&
      role !== 'passenger'
    )
  ) {
    throw new ReviewError(
      400,
      'Invalid review history query',
    );
  }

  const reputation = await getUserReputation(
    validUserId,
  );

  const filter = {
    recipient: validUserId,

    isHidden: { $ne: true },
    ...(role ? { recipientRole: role } : {}),
  };

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Review.countDocuments(filter),
  ]);

  return {
    reputation,

    reviews: reviews.map((review) => ({
      id: review._id.toString(),
      recipientRole: review.recipientRole,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt.toISOString(),
    })),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  };
};
