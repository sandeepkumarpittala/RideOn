import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

export type ReviewRecipientRole =
  | 'driver'
  | 'passenger';

export interface IReview {
  booking: Types.ObjectId;
  reviewer: Types.ObjectId;
  recipient: Types.ObjectId;
  recipientRole: ReviewRecipientRole;
  rating: number;
  comment: string;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    booking: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      immutable: true,
    },

    reviewer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    recipientRole: {
      type: String,
      enum: ['driver', 'passenger'],
      required: true,
      immutable: true,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      immutable: true,

      validate: {
        validator: Number.isInteger,
        message: 'Rating must be an integer',
      },
    },

    isHidden: {
      type: Boolean,
      default: false,
      required: true,
    },

    comment: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
      immutable: true,
    },
  },

  {
    timestamps: true,
    versionKey: false,
  },
);

// Prevent self-reviews.
reviewSchema.pre('validate', function () {
  if (
    this.reviewer &&
    this.recipient &&
    this.reviewer.equals(this.recipient)
  ) {
    this.invalidate(
      'recipient',
      'Users cannot review themselves',
    );
  }
});

// Prevent duplicate reviews, including
// simultaneous requests.
reviewSchema.index(
  {
    booking: 1,
    reviewer: 1,
  },
  {
    unique: true,
    name: 'unique_booking_reviewer',
  },
);

// Retrieve received reviews efficiently.
reviewSchema.index(
  {
    recipient: 1,
    createdAt: -1,
    _id: -1,
  },
  {
    name: 'recipient_review_history',
  },
);

// Support role-specific reputation queries.
reviewSchema.index(
  {
    recipient: 1,
    recipientRole: 1,
  },
  {
    name: 'recipient_role_ratings',
  },
);

const Review = mongoose.model<IReview>(
  'Review',
  reviewSchema,
);

export default Review;
