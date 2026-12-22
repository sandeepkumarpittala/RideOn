import User from '../models/user.model.js';
import Ride from '../models/ride.model.js';
import Booking from '../models/booking.model.js';
import Review from '../models/review.model.js';
import Report from '../models/report.model.js';
import Vehicle from '../models/vehicle.model.js';

import type {
  AdminUserQuery,
  AdminRideQuery,
  AdminBookingQuery,
  AdminReportQuery,
  AdminReviewQuery,
} from '../validators/admin.validator.js';

export class AdminError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AdminError';
  }
}

const createPagination = (
  page: number,
  limit: number,
  total: number,
) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
  hasMore: page * limit < total,
});

const escapeRegex = (value: string): string =>
  value.replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&',
  );

const userFields =
  '_id name email role isActive createdAt updatedAt';

// Dashboard statistics.
export const getAdminDashboard = async () => {
  const [
    totalUsers,
    activeUsers,
    inactiveUsers,
    administrators,
    totalVehicles,
    totalRides,
    publishedRides,
    bookedRides,
    inProgressRides,
    completedRides,
    cancelledRides,
    expiredRides,
    totalBookings,
    confirmedBookings,
    inProgressBookings,
    completedBookings,
    cancelledBookings,
    totalReviews,
    totalReports,
    pendingReports,
    underReviewReports,
    resolvedReports,
    dismissedReports,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ isActive: false }),
    User.countDocuments({ role: 'admin' }),

    Vehicle.countDocuments(),

    Ride.countDocuments(),
    Ride.countDocuments({ status: 'published' }),
    Ride.countDocuments({ status: 'booked' }),
    Ride.countDocuments({ status: 'in_progress' }),
    Ride.countDocuments({ status: 'completed' }),
    Ride.countDocuments({ status: 'cancelled' }),
    Ride.countDocuments({ status: 'expired' }),

    Booking.countDocuments(),
    Booking.countDocuments({ status: 'confirmed' }),
    Booking.countDocuments({ status: 'in_progress' }),
    Booking.countDocuments({ status: 'completed' }),
    Booking.countDocuments({ status: 'cancelled' }),

    Review.countDocuments(),

    Report.countDocuments(),
    Report.countDocuments({ status: 'pending' }),
    Report.countDocuments({ status: 'under_review' }),
    Report.countDocuments({ status: 'resolved' }),
    Report.countDocuments({ status: 'dismissed' }),
  ]);

  return {
    users: {
      total: totalUsers,
      active: activeUsers,
      inactive: inactiveUsers,
      administrators,
    },

    vehicles: {
      total: totalVehicles,
    },

    rides: {
      total: totalRides,
      published: publishedRides,
      booked: bookedRides,
      inProgress: inProgressRides,
      completed: completedRides,
      cancelled: cancelledRides,
      expired: expiredRides,
    },

    bookings: {
      total: totalBookings,
      confirmed: confirmedBookings,
      inProgress: inProgressBookings,
      completed: completedBookings,
      cancelled: cancelledBookings,
    },

    reviews: {
      total: totalReviews,
    },

    reports: {
      total: totalReports,
      pending: pendingReports,
      underReview: underReviewReports,
      resolved: resolvedReports,
      dismissed: dismissedReports,
    },

    generatedAt: new Date().toISOString(),
  };
};

// Search and paginate users.
export const getAdminUsers = async (
  query: AdminUserQuery,
) => {
  const {
    page,
    limit,
    search,
    role,
    status,
  } = query;

  const filter = {
    ...(role ? { role } : {}),

    ...(status
      ? { isActive: status === 'active' }
      : {}),

    ...(search
      ? {
          $or: [
            {
              name: {
                $regex: escapeRegex(search),
                $options: 'i',
              },
            },
            {
              email: {
                $regex: escapeRegex(search),
                $options: 'i',
              },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    User.find(filter)
      .select(userFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    User.countDocuments(filter),
  ]);

  return {
    items,
    pagination: createPagination(
      page,
      limit,
      total,
    ),
  };
};

// Retrieve one user without credentials.
export const getAdminUser = async (
  userId: string,
) => {
  const user = await User.findById(userId)
    .select(userFields)
    .lean();

  if (!user) {
    throw new AdminError(
      404,
      'User not found',
    );
  }

  return user;
};

// Read-only ride monitoring.
export const getAdminRides = async (
  query: AdminRideQuery,
) => {
  const { page, limit, status } = query;

  const filter = status
    ? { status }
    : {};

  const [items, total] = await Promise.all([
    Ride.find(filter)
      .select(
        '_id driver vehicle origin.address destination.address departureTime price totalSeats availableSeats status createdAt',
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Ride.countDocuments(filter),
  ]);

  return {
    items,
    pagination: createPagination(
      page,
      limit,
      total,
    ),
  };
};

// Read-only booking monitoring.
export const getAdminBookings = async (
  query: AdminBookingQuery,
) => {
  const { page, limit, status } = query;

  const filter = status
    ? { status }
    : {};

  const [items, total] = await Promise.all([
    Booking.find(filter)
      .select(
        '_id ride driver passenger price status createdAt startedAt completedAt cancelledAt',
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Booking.countDocuments(filter),
  ]);

  return {
    items,
    pagination: createPagination(
      page,
      limit,
      total,
    ),
  };
};

// Administrative report queue.
export const getAdminReports = async (
  query: AdminReportQuery,
) => {
  const {
    page,
    limit,
    status,
    category,
  } = query;

  const filter = {
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
  };

  const [items, total] = await Promise.all([
    Report.find(filter)
      .select(
        '_id booking reporter reportedUser category status createdAt updatedAt reviewedAt',
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Report.countDocuments(filter),
  ]);

  return {
    items,
    pagination: createPagination(
      page,
      limit,
      total,
    ),
  };
};

// Retrieve report details for moderation.
export const getAdminReport = async (
  reportId: string,
) => {
  const report = await Report.findById(reportId)
    .select(
      '_id booking reporter reportedUser category description status createdAt updatedAt reviewedAt',
    )
    .select('+adminNotes +reviewedBy')
    .lean();

  if (!report) {
    throw new AdminError(
      404,
      'Report not found',
    );
  }

  return report;
};

// List submitted reviews.
export const getAdminReviews = async (
  query: AdminReviewQuery,
) => {
  const { page, limit, rating } = query;

  const filter = rating !== undefined
    ? { rating }
    : {};

  const [items, total] = await Promise.all([
    Review.find(filter)
      .select(
        '_id booking reviewer recipient recipientRole rating comment isHidden createdAt',
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Review.countDocuments(filter),
  ]);

  return {
    items,
    pagination: createPagination(
      page,
      limit,
      total,
    ),
  };
};
