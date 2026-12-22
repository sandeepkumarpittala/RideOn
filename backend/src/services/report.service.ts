import type { Types } from 'mongoose';

import Report, {
  type IReport,
} from '../models/report.model.js';

import Booking from '../models/booking.model.js';
import User from '../models/user.model.js';

import {
  createReportSchema,
  reportObjectIdSchema,
  type ReportHistoryQuery,
} from '../validators/report.validator.js';

export class ReportError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ReportError';
  }
}

const validateId = (
  value: string,
  message: string,
  statusCode = 400,
): string => {
  if (
    !reportObjectIdSchema.safeParse(value).success
  ) {
    throw new ReportError(
      statusCode,
      message,
    );
  }

  return value.toLowerCase();
};

const serializeReport = (
  report: IReport & { _id: Types.ObjectId },
) => ({
  id: report._id.toString(),
  bookingId: report.booking.toString(),
  reportedUserId: report.reportedUser.toString(),
  category: report.category,
  description: report.description,
  status: report.status,
  createdAt: report.createdAt.toISOString(),
  updatedAt: report.updatedAt.toISOString(),
});

const requireActiveUser = async (
  userId: string,
): Promise<string> => {
  const validUserId = validateId(
    userId,
    'Invalid authentication',
    401,
  );

  const user = await User.findById(
    validUserId,
  )
    .select('_id isActive')
    .lean();

  if (!user) {
    throw new ReportError(
      401,
      'User no longer exists',
    );
  }

  if (!user.isActive) {
    throw new ReportError(
      403,
      'Your account is inactive',
    );
  }

  return validUserId;
};

const getReportContext = async (
  bookingId: string,
  userId: string,
) => {
  const validBookingId = validateId(
    bookingId,
    'Invalid booking ID',
  );

  const reporterId = await requireActiveUser(
    userId,
  );

  const booking = await Booking.findOne({
    _id: validBookingId,

    $or: [
      { driver: reporterId },
      { passenger: reporterId },
    ],
  })
    .select('_id driver passenger status')
    .lean();

  if (!booking) {
    throw new ReportError(
      404,
      'Booking not found',
    );
  }

  const reportedUserId =
    booking.driver.toString() === reporterId
      ? booking.passenger.toString()
      : booking.driver.toString();

  if (reportedUserId === reporterId) {
    throw new ReportError(
      409,
      'Self-reporting is not allowed',
    );
  }

  return {
    booking,
    reporterId,
    reportedUserId,
  };
};

const isReportableStatus = (
  status: string,
): boolean =>
  [
    'confirmed',
    'in_progress',
    'completed',
    'cancelled',
  ].includes(status);

// Check report eligibility.
export const getReportEligibility = async (
  bookingId: string,
  userId: string,
) => {
  const context = await getReportContext(
    bookingId,
    userId,
  );

  const [existingReport, reportedUser] =
    await Promise.all([
      Report.findOne({
        booking: context.booking._id,
        reporter: context.reporterId,
      }).lean(),

      User.findById(context.reportedUserId)
        .select('_id name')
        .lean(),
    ]);

  const eligibleStatus = isReportableStatus(
    context.booking.status,
  );

  const canReport =
    eligibleStatus &&
    !existingReport &&
    Boolean(reportedUser);

  let reason: string | null = null;

  if (!eligibleStatus) {
    reason = 'This booking cannot be reported';
  } else if (existingReport) {
    reason = 'You have already reported this booking';
  } else if (!reportedUser) {
    reason = 'Reported user is unavailable';
  }

  return {
    bookingId: context.booking._id.toString(),
    bookingStatus: context.booking.status,
    canReport,
    hasReported: Boolean(existingReport),
    reason,

    reportedUser: reportedUser
      ? {
          id: reportedUser._id.toString(),
          name: reportedUser.name,
        }
      : null,

    existingReport: existingReport
      ? serializeReport(existingReport)
      : null,
  };
};

// Submit a confidential safety report.
export const createReport = async (
  userId: string,
  input: unknown,
) => {
  const validation =
    createReportSchema.safeParse(input);

  if (!validation.success) {
    throw new ReportError(
      400,
      'Invalid report details',
    );
  }

  const {
    bookingId,
    category,
    description,
  } = validation.data;

  const context = await getReportContext(
    bookingId,
    userId,
  );

  if (
    !isReportableStatus(context.booking.status)
  ) {
    throw new ReportError(
      409,
      'This booking cannot be reported',
    );
  }

  const reportedUserExists = await User.exists({
    _id: context.reportedUserId,
  });

  if (!reportedUserExists) {
    throw new ReportError(
      409,
      'Reported user is unavailable',
    );
  }

  try {
    const report = await Report.create({
      booking: context.booking._id,
      reporter: context.reporterId,
      reportedUser: context.reportedUserId,
      category,
      description,
      status: 'pending',
    });

    return serializeReport(report);
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      throw new ReportError(
        409,
        'You have already reported this booking',
      );
    }

    throw error;
  }
};

// Retrieve only reports submitted by the
// authenticated user.
export const getMyReports = async (
  userId: string,
  query: ReportHistoryQuery,
) => {
  const reporterId = await requireActiveUser(
    userId,
  );

  const { page, limit } = query;

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    throw new ReportError(
      400,
      'Invalid report history query',
    );
  }

  const filter = {
    reporter: reporterId,
  };

  const [reports, total] = await Promise.all([
    Report.find(filter)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Report.countDocuments(filter),
  ]);

  return {
    reports: reports.map(serializeReport),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  };
};

// Retrieve one report owned by the caller.
export const getMyReportById = async (
  userId: string,
  reportId: string,
) => {
  const reporterId = await requireActiveUser(
    userId,
  );

  const validReportId = validateId(
    reportId,
    'Invalid report ID',
  );

  const report = await Report.findOne({
    _id: validReportId,
    reporter: reporterId,
  }).lean();

  if (!report) {
    throw new ReportError(
      404,
      'Report not found',
    );
  }

  return serializeReport(report);
};
