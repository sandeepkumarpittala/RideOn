
import mongoose, {
  type ClientSession,
  type Types,
} from 'mongoose';

import Vehicle from '../models/vehicle.model.js';
import User from '../models/user.model.js';

// Represents an expected business rule failure
export class TransactionError extends Error {
  public readonly statusCode: number;

  constructor(
    statusCode: number,
    message: string,
  ) {
    super(message);

    this.name = 'TransactionError';
    this.statusCode = statusCode;
  }
}

// Execute database operations inside a transaction
export async function runTransaction<T>(
  operation: (
    session: ClientSession,
  ) => Promise<T>,
): Promise<T> {
  return mongoose.connection.transaction(
    async (session) => {
      return operation(session);
    },
    {
      readPreference: 'primary',
      readConcern: {
        level: 'snapshot',
      },
      writeConcern: {
        w: 'majority',
      },
    },
  );
}

// Coordinate concurrent operations on an active vehicle
export async function lockActiveVehicle(
  vehicleId: string | Types.ObjectId,
  ownerId: string | Types.ObjectId,
  session: ClientSession,
) {
  if (!session.inTransaction()) {
    throw new Error(
      'Vehicle coordination requires an active transaction',
    );
  }

  return Vehicle.findOneAndUpdate(
    {
      _id: vehicleId,
      owner: ownerId,
      isActive: true,
    },
    {
      $inc: {
        rideRevision: 1,
      },
    },
    {
      session,
      returnDocument: 'after',
      runValidators: true,
      timestamps: false,
    },
  );
}


// Coordinate journey creation against account suspension.
export async function lockActiveUser(
  userId: string | Types.ObjectId,
  session: ClientSession,
) {
  if (!session.inTransaction()) {
    throw new Error(
      'Account coordination requires an active transaction',
    );
  }

  return User.findOneAndUpdate(
    {
      _id: userId,
      isActive: true,
    },
    {
      $inc: {
        activityRevision: 1,
      },
    },
    {
      session,
      returnDocument: 'after',
      runValidators: true,
      timestamps: false,
    },
  )
    .select('_id')
    .lean();
}
