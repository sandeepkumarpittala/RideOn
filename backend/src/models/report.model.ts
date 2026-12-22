import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

export const REPORT_CATEGORIES = [
  'unsafe_driving',
  'harassment',
  'inappropriate_behavior',
  'fraud',
  'no_show',
  'other',
] as const;

export const REPORT_STATUSES = [
  'pending',
  'under_review',
  'resolved',
  'dismissed',
] as const;

export type ReportCategory =
  typeof REPORT_CATEGORIES[number];

export type ReportStatus =
  typeof REPORT_STATUSES[number];

export interface IReport {
  booking: Types.ObjectId;
  reporter: Types.ObjectId;
  reportedUser: Types.ObjectId;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  adminNotes: string;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const reportSchema = new Schema<IReport>(
  {
    booking: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      immutable: true,
    },

    reporter: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    reportedUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    category: {
      type: String,
      enum: REPORT_CATEGORIES,
      required: true,
      immutable: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 1000,
      immutable: true,
    },

    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: 'pending',
      required: true,
    },

    adminNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
      select: false,
    },

    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      select: false,
    },

    reviewedAt: {
      type: Date,
    },
  },

  {
    timestamps: true,
    versionKey: false,
  },
);

// Prevent users from reporting themselves.
reportSchema.pre('validate', function () {
  if (
    this.reporter &&
    this.reportedUser &&
    this.reporter.equals(this.reportedUser)
  ) {
    this.invalidate(
      'reportedUser',
      'Users cannot report themselves',
    );
  }
});

// Prevent duplicate reports.
reportSchema.index(
  {
    booking: 1,
    reporter: 1,
  },
  {
    unique: true,
    name: 'unique_booking_reporter',
  },
);

// Retrieve reports submitted by a user.
reportSchema.index(
  {
    reporter: 1,
    createdAt: -1,
    _id: -1,
  },
  {
    name: 'reporter_history',
  },
);

// Support administrative moderation.
reportSchema.index(
  {
    status: 1,
    createdAt: -1,
    _id: -1,
  },
  {
    name: 'report_moderation_queue',
  },
);

// Support investigation of reported accounts.
reportSchema.index(
  {
    reportedUser: 1,
    createdAt: -1,
  },
  {
    name: 'reported_user_history',
  },
);

const Report = mongoose.model<IReport>(
  'Report',
  reportSchema,
);

export default Report;
