import mongoose from 'mongoose';

import User from '../models/user.model.js';
import Ride from '../models/ride.model.js';
import Booking from '../models/booking.model.js';
import Report from '../models/report.model.js';
import Review from '../models/review.model.js';
import AdminAudit from '../models/admin-audit.model.js';

import { AdminError } from './admin.service.js';

import type {
  AdminUserStatusInput,
  AdminReportStatusInput,
  AdminReviewVisibilityInput,
  AdminAuditQuery,
} from '../validators/admin-moderation.validator.js';

// Suspend or reactivate an ordinary user.
export const changeUserStatus = async (
  actorId: string,
  userId: string,
  input: AdminUserStatusInput,
) => {
  if (actorId.toLowerCase() === userId.toLowerCase()) {
    throw new AdminError(
      403,
      'Administrators cannot modify their own account status',
    );
  }

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const user = await User.findById(userId)
        .select('_id name email role isActive')
        .session(session);

      if (!user) {
        throw new AdminError(
          404,
          'User not found',
        );
      }

      if (user.role === 'admin') {
        throw new AdminError(
          403,
          'Administrator accounts cannot be modified',
        );
      }

      if (user.isActive === input.isActive) {
        throw new AdminError(
          409,
          'Account already has the requested status',
        );
      }

      if (!input.isActive) {
        const activeBooking = await Booking.exists({
          $or: [
            { driver: userId },
            { passenger: userId },
          ],

          status: {
            $in: ['confirmed', 'in_progress'],
          },
        }).session(session);

        const activeRide = await Ride.exists({
          driver: userId,

          status: {
            $in: [
              'published',
              'booked',
              'in_progress',
            ],
          },
        }).session(session);

        if (activeBooking || activeRide) {
          throw new AdminError(
            409,
            'Resolve active rides and bookings before suspending this account',
          );
        }
      }

      const previousValue =
        user.isActive ? 'active' : 'inactive';

      const updated = await User.findOneAndUpdate(
        {
          _id: userId,
          role: 'user',
          isActive: user.isActive,
        },
        {
          $set: {
            isActive: input.isActive,
          },
        },
        {
          session,
          runValidators: true,
          returnDocument: 'after',
        },
      )
        .select('_id name email role isActive')
        .lean();

      if (!updated) {
        throw new AdminError(
          409,
          'Account changed. Please try again',
        );
      }

      await AdminAudit.create(
        [
          {
            actor: actorId,
            action: 'user.status_changed',
            targetType: 'user',
            targetId: userId,
            previousValue,
            newValue: updated.isActive
              ? 'active'
              : 'inactive',
            reason: input.reason,
          },
        ],
        { session },
      );

      return updated;
    });
  } finally {
    await session.endSession();
  }
};

// Moderate a safety report.
export const changeReportStatus = async (
  actorId: string,
  reportId: string,
  input: AdminReportStatusInput,
) => {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const report = await Report.findById(reportId)
        .session(session);

      if (!report) {
        throw new AdminError(
          404,
          'Report not found',
        );
      }

      const validTransition =
        (
          report.status === 'pending' &&
          input.status === 'under_review'
        ) ||
        (
          report.status === 'under_review' &&
          (
            input.status === 'resolved' ||
            input.status === 'dismissed'
          )
        );

      if (!validTransition) {
        throw new AdminError(
          409,
          'Invalid report status transition',
        );
      }

      const previousValue = report.status;

      const updated = await Report.findOneAndUpdate(
        {
          _id: reportId,
          status: previousValue,
        },
        {
          $set: {
            status: input.status,
            adminNotes: input.reason,
            reviewedBy: actorId,
            reviewedAt: new Date(),
          },
        },
        {
          session,
          runValidators: true,
          returnDocument: 'after',
        },
      )
        .select(
          '_id booking reporter reportedUser category description status reviewedAt updatedAt',
        )
        .select('+adminNotes +reviewedBy')
        .lean();

      if (!updated) {
        throw new AdminError(
          409,
          'Report changed. Please try again',
        );
      }

      await AdminAudit.create(
        [
          {
            actor: actorId,
            action: 'report.status_changed',
            targetType: 'report',
            targetId: reportId,
            previousValue,
            newValue: input.status,
            reason: input.reason,
          },
        ],
        { session },
      );

      return updated;
    });
  } finally {
    await session.endSession();
  }
};

// Hide or restore a review without deleting it.
export const changeReviewVisibility = async (
  actorId: string,
  reviewId: string,
  input: AdminReviewVisibilityInput,
) => {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const review = await Review.findById(reviewId)
        .session(session);

      if (!review) {
        throw new AdminError(
          404,
          'Review not found',
        );
      }

      const currentlyHidden =
        review.isHidden === true;

      if (currentlyHidden === input.isHidden) {
        throw new AdminError(
          409,
          'Review already has the requested visibility',
        );
      }

      const visibilityFilter = currentlyHidden
        ? { isHidden: true }
        : { isHidden: { $ne: true } };

      const updated = await Review.findOneAndUpdate(
        {
          _id: reviewId,
          ...visibilityFilter,
        },
        {
          $set: {
            isHidden: input.isHidden,
          },
        },
        {
          session,
          runValidators: true,
          returnDocument: 'after',
        },
      )
        .select(
          '_id booking reviewer recipient recipientRole rating comment isHidden createdAt',
        )
        .lean();

      if (!updated) {
        throw new AdminError(
          409,
          'Review changed. Please try again',
        );
      }

      await AdminAudit.create(
        [
          {
            actor: actorId,
            action: 'review.visibility_changed',
            targetType: 'review',
            targetId: reviewId,

            previousValue: currentlyHidden
              ? 'hidden'
              : 'visible',

            newValue: input.isHidden
              ? 'hidden'
              : 'visible',

            reason: input.reason,
          },
        ],
        { session },
      );

      return updated;
    });
  } finally {
    await session.endSession();
  }
};

// Read administrative activity history.
export const getAdminAuditLogs = async (
  query: AdminAuditQuery,
) => {
  const { page, limit, action } = query;

  const filter = action
    ? { action }
    : {};

  const [items, total] = await Promise.all([
    AdminAudit.find(filter)
      .select(
        '_id actor action targetType targetId previousValue newValue reason createdAt',
      )
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    AdminAudit.countDocuments(filter),
  ]);

  return {
    items,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  };
};
