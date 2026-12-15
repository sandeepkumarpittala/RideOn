
import Ride from '../models/ride.model.js';

export interface RideExpirationResult {
  checkedAt: Date;
  matchedCount: number;
  modifiedCount: number;
}

// Expire published and unbooked rides
// whose departure time has been reached.
export const expireOverdueRides =
  async (): Promise<RideExpirationResult> => {
    const now = new Date();

    const result = await Ride.updateMany(
      {
        status: 'published',
        availableSeats: 1,
        departureTime: {
          $lte: now,
        },
      },
      {
        $set: {
          status: 'expired',
          availableSeats: 0,
          expiredAt: now,
        },
      },
      {
        runValidators: true,
      },
    );

    return {
      checkedAt: now,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    };
  };
