
import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

// Booking lifecycle statuses
export type BookingStatus =
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

// Booking interface
export interface IBooking {
  ride: Types.ObjectId;

  passenger: Types.ObjectId;

  driver: Types.ObjectId;

  price: number;

  status: BookingStatus;

  cancelledBy?: Types.ObjectId;

  cancellationReason?: string;

  cancelledAt?: Date;

  startedAt?: Date;

  completedAt?: Date;

  createdAt: Date;

  updatedAt: Date;
}

// Main booking schema
const bookingSchema = new Schema<IBooking>(
  {
    ride: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      required: true,
      immutable: true,
    },

    passenger: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    driver: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    // Store the price at booking time
    price: {
      type: Number,
      required: true,
      immutable: true,
      min: 0,

      validate: {
        validator: (value: number) =>
          Number.isSafeInteger(value),

        message:
          'Price must be a whole rupee amount',
      },
    },

    status: {
      type: String,

      enum: [
        'confirmed',
        'in_progress',
        'completed',
        'cancelled',
      ],

      default: 'confirmed',
      required: true,
    },

    cancelledBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },

    cancellationReason: {
      type: String,
      trim: true,
      minlength: 3,
      maxlength: 300,
    },

    cancelledAt: {
      type: Date,
    },

    startedAt: {
      type: Date,
    },

    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent passengers from booking their own rides
bookingSchema.pre('validate', function () {
  if (
    this.passenger &&
    this.driver &&
    this.passenger.equals(this.driver)
  ) {
    this.invalidate(
      'passenger',
      'Passengers cannot book their own rides',
    );
  }
});

// Prevent multiple active bookings for one ride
bookingSchema.index(
  {
    ride: 1,
  },
  {
    name: 'unique_active_booking_per_ride',

    unique: true,

    partialFilterExpression: {
      status: {
        $in: [
          'confirmed',
          'in_progress',
        ],
      },
    },
  },
);

// Passenger booking history
bookingSchema.index(
  {
    passenger: 1,
    createdAt: -1,
  },
  {
    name: 'passenger_booking_history',
  },
);

// Driver booking history
bookingSchema.index(
  {
    driver: 1,
    createdAt: -1,
  },
  {
    name: 'driver_booking_history',
  },
);

// Complete booking history for a ride
bookingSchema.index(
  {
    ride: 1,
    createdAt: -1,
  },
  {
    name: 'ride_booking_history',
  },
);

const Booking = mongoose.model<IBooking>(
  'Booking',
  bookingSchema,
);

export default Booking;
