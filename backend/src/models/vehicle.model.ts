
import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

export type VehicleType =
  | 'motorcycle'
  | 'scooter';

export interface IVehicle {
  owner: Types.ObjectId;

  vehicleType: VehicleType;

  brand: string;

  modelName: string;

  registrationNumber: string;

  color: string;

  passengerCapacity: number;

  isActive: boolean;

  rideRevision: number;

  createdAt: Date;

  updatedAt: Date;
}

const vehicleSchema = new Schema<IVehicle>(
  {
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    vehicleType: {
      type: String,
      enum: ['motorcycle', 'scooter'],
      required: true,
    },

    brand: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },

    modelName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 50,
    },

    registrationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,

      set: (value: string) =>
        value.replace(/[\s-]/g, '').toUpperCase(),

      match: [
        /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/,
        'Invalid vehicle registration number',
      ],
    },

    color: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 30,
    },

    passengerCapacity: {
      type: Number,
      required: true,
      default: 1,
      enum: [1],
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Internal ride concurrency coordination
    rideRevision: {
      type: Number,
      default: 0,
      required: true,
      min: 0,
      select: false,
    },
  },

  {
    timestamps: true,

    toJSON: {
      transform: (_doc, ret) => {
        Reflect.deleteProperty(
          ret,
          'rideRevision',
        );

        return ret;
      },
    },
  },
);

// Optimize queries for a user's vehicles
vehicleSchema.index({
  owner: 1,
  isActive: 1,
});

const Vehicle = mongoose.model<IVehicle>(
  'Vehicle',
  vehicleSchema,
);

export default Vehicle;
