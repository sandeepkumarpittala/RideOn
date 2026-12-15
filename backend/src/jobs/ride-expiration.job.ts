
import {
  expireOverdueRides,
} from '../services/ride-expiration.service.js';

export const RIDE_EXPIRATION_INTERVAL_MS = 60_000;

let timer: ReturnType<typeof setInterval> | null = null;

let activeRun: Promise<void> | null = null;

let stopping = false;

// Execute one expiration cycle.
export const runRideExpirationJob =
  async (): Promise<void> => {
    // Prevent overlapping executions.
    if (activeRun || stopping) {
      return;
    }

    activeRun = Promise.resolve().then(async () => {
      try {
        const result = await expireOverdueRides();

        if (result.modifiedCount > 0) {
          console.log(
            `[Ride Expiration] Expired ${result.modifiedCount} ride(s).`,
          );
        }
      } catch (error) {
        console.error(
          '[Ride Expiration] Job failed:',
          error,
        );
      }
    });

    try {
      await activeRun;
    } finally {
      activeRun = null;
    }
  };

// Start the recurring background scheduler.
export const startRideExpirationJob = (
  intervalMs = RIDE_EXPIRATION_INTERVAL_MS,
): boolean => {
  // Prevent duplicate initialization.
  if (timer || stopping) {
    return false;
  }

  if (
    !Number.isSafeInteger(intervalMs) ||
    intervalMs < 1 ||
    intervalMs > 2_147_483_647
  ) {
    throw new Error(
      'Invalid ride expiration interval',
    );
  }

  timer = setInterval(() => {
    void runRideExpirationJob();
  }, intervalMs);

  console.log(
    `[Ride Expiration] Scheduler started (${intervalMs} ms).`,
  );

  // Run immediately without waiting for the first interval.
  void runRideExpirationJob();

  return true;
};

// Stop scheduling and wait for the active operation.
export const stopRideExpirationJob =
  async (): Promise<void> => {
    stopping = true;

    if (timer) {
      clearInterval(timer);
      timer = null;

      console.log(
        '[Ride Expiration] Scheduler stopped.',
      );
    }

    try {
      if (activeRun) {
        await activeRun;
      }
    } finally {
      stopping = false;
    }
  };

// Expose scheduler state for verification.
export const getRideExpirationJobStatus = () => {
  return {
    scheduled: timer !== null,
    running: activeRun !== null,
    stopping,
  };
};
