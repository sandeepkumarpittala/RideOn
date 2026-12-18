import 'dotenv/config';
import mongoose from 'mongoose';
import dns from 'node:dns';

import {
  createGeoPoint,
} from '../dist/models/geo.schema.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

// Dry run is the default.
// Database writes require --apply.
const apply = process.argv.includes('--apply');

const summary = {
  totalRides: 0,
  eligibleRides: 0,
  originPointsToCreate: 0,
  destinationPointsToCreate: 0,
  addressOnlyLocations: 0,
  invalidLocations: 0,
  existingPoints: 0,
  updatedRides: 0,
  skippedConcurrentChanges: 0,
};

function hasValidCoordinates(location) {
  return (
    typeof location?.latitude === 'number' &&
    typeof location?.longitude === 'number' &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    location.longitude >= -180 &&
    location.longitude <= 180
  );
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing');
  }

  await mongoose.connect(
    process.env.MONGODB_URI,
    {
      serverSelectionTimeoutMS: 15000,
      autoIndex: false,
      autoCreate: false,
    },
  );

  if (mongoose.connection.name !== 'rideon') {
    throw new Error('Unexpected database name');
  }

  const collection =
    mongoose.connection.db.collection('rides');

  console.log(
    apply
      ? 'MODE: APPLY BACKFILL'
      : 'MODE: DRY RUN - NO DATABASE WRITES',
  );

  const cursor = collection.find(
    {},
    {
      projection: {
        origin: 1,
        destination: 1,
      },
    },
  );

  for await (const ride of cursor) {
    summary.totalRides++;

    const changes = {};

    const filter = {
      _id: ride._id,
    };

    for (const field of [
      'origin',
      'destination',
    ]) {
      const location = ride[field];

      if (!location) {
        summary.invalidLocations++;
        continue;
      }

      if (location.point !== undefined) {
        summary.existingPoints++;
        continue;
      }

      if (
        location.latitude === undefined &&
        location.longitude === undefined
      ) {
        summary.addressOnlyLocations++;
        continue;
      }

      if (!hasValidCoordinates(location)) {
        summary.invalidLocations++;
        continue;
      }

      changes[`${field}.point`] =
        createGeoPoint(
          location.latitude,
          location.longitude,
        );

      // Prevent overwriting concurrently
      // modified geographic information.
      filter[`${field}.latitude`] =
        location.latitude;

      filter[`${field}.longitude`] =
        location.longitude;

      filter[`${field}.address`] =
        location.address;

      filter[`${field}.point`] = {
        $exists: false,
      };

      if (field === 'origin') {
        summary.originPointsToCreate++;
      } else {
        summary.destinationPointsToCreate++;
      }
    }

    if (Object.keys(changes).length === 0) {
      continue;
    }

    summary.eligibleRides++;

    if (!apply) {
      continue;
    }

    const result = await collection.updateOne(
      filter,
      {
        $set: changes,
      },
    );

    if (result.modifiedCount === 1) {
      summary.updatedRides++;
    } else {
      summary.skippedConcurrentChanges++;
    }
  }

  console.log('\n===== BACKFILL SUMMARY =====');

  console.table(summary);

  console.log(
    apply
      ? 'PASS: Backfill completed'
      : 'PASS: Dry run completed',
  );
}

try {
  await main();
} catch (error) {
  console.error('FAIL:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}