
import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

// Ride lifecycle statuses
export type RideStatus =
  | 'published'
  | 'booked'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired';

// Location structure
export interface IRideLocation {
  address: string;
  latitude?: number;
  longitude?: number;
}

// Ride interface
export interface IRide {
  driver: Types.ObjectId;
  vehicle: Types.ObjectId;

  origin: IRideLocation;
  destination: IRideLocation;

  departureTime: Date;

  price: number;

  totalSeats: number;
  availableSeats: number;

  description?: string;

  status: RideStatus;

  cancelledAt?: Date;
  cancellationReason?: string;

  expiredAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

// Reusable location schema
const locationSchema = new Schema<IRideLocation>(
  {
    address: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 200,
    },

    latitude: {
      type: Number,
      min: -90,
      max: 90,
      required: function (this: IRideLocation) {
        return this.longitude !== undefined;
      },
    },

    longitude: {
      type: Number,
      min: -180,
      max: 180,
      required: function (this: IRideLocation) {
        return this.latitude !== undefined;
      },
    },
  },
  {
    _id: false,
  },
);

// Main ride schema
const rideSchema = new Schema<IRide>(
  {
    driver: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    vehicle: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: true,
    },

    origin: {
      type: locationSchema,
      required: true,
    },

    destination: {
      type: locationSchema,
      required: true,
    },

    departureTime: {
      type: Date,
      required: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) =>
          Number.isSafeInteger(value),
        message: 'Price must be a whole rupee amount',
      },
    },

    totalSeats: {
      type: Number,
      required: true,
      default: 1,
      enum: [1],
      immutable: true,
    },

    availableSeats: {
      type: Number,
      required: true,
      default: 1,
      enum: [0, 1],
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    status: {
      type: String,
      enum: [
        'published',
        'booked',
        'in_progress',
        'completed',
        'cancelled',
        'expired',
      ],
      default: 'published',
      required: true,
    },

    expiredAt: {
      type: Date,
    },

    cancelledAt: {
      type: Date,
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 300,
    },
  },
  {
    timestamps: true,
  },
);

// Index for available ride searches
rideSchema.index({
  status: 1,
  availableSeats: 1,
  departureTime: 1,
});

// Index for driver's ride history
rideSchema.index({
  driver: 1,
  departureTime: -1,
});

// Index for vehicle scheduling checks
rideSchema.index({
  vehicle: 1,
  status: 1,
  departureTime: 1,
});

// Prevent conflicting active rides for the same driver
rideSchema.index(
  {
    driver: 1,
    departureTime: 1,
  },
  {
    name: 'unique_active_driver_departure',
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [
          'published',
          'booked',
          'in_progress',
        ],
      },
    },
  },
);

// Prevent conflicting active rides for the same vehicle
rideSchema.index(
  {
    vehicle: 1,
    departureTime: 1,
  },
  {
    name: 'unique_active_vehicle_departure',
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [
          'published',
          'booked',
          'in_progress',
        ],
      },
    },
  },
);

const Ride = mongoose.model<IRide>(
  'Ride',
  rideSchema,
);

export default Ride;
