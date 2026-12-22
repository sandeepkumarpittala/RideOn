import 'dotenv/config';

import mongoose from 'mongoose';
import dns from 'node:dns';

import User from '../dist/models/user.model.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

const args = process.argv.slice(2);

const email = args[0]?.trim().toLowerCase();

const apply = args[1] === '--apply';

async function main() {
  if (
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    args.length > 2 ||
    (args.length === 2 && !apply)
  ) {
    throw new Error(
      'Usage: node scripts/promote-development-admin.js <email> [--apply]',
    );
  }

  if (process.env.NODE_ENV !== 'development') {
    throw new Error(
      'This script requires the development environment',
    );
  }

  if (!process.env.MONGODB_URI) {
    throw new Error(
      'MONGODB_URI is missing',
    );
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
    throw new Error(
      'Unexpected database name',
    );
  }

  const user = await User.findOne({ email })
    .select('_id name email role isActive')
    .lean();

  if (!user) {
    throw new Error(
      'Account not found. Register it first.',
    );
  }

  if (!user.isActive) {
    throw new Error(
      'Inactive accounts cannot be promoted',
    );
  }

  console.log('\n===== ACCOUNT VERIFICATION =====');

  console.table({
    database: mongoose.connection.name,
    name: user.name,
    email: user.email,
    currentRole: user.role,
    isActive: user.isActive,
  });

  if (user.role === 'admin') {
    console.log(
      'Account is already an administrator.',
    );

    return;
  }

  if (!apply) {
    console.log(
      'MODE: DRY RUN - NO DATABASE WRITES',
    );

    console.log(
      'Re-run with --apply only after verifying the intended development account.',
    );

    return;
  }

  const result = await User.updateOne(
    {
      _id: user._id,
      email,
      role: 'user',
      isActive: true,
    },
    {
      $set: {
        role: 'admin',
      },
    },
    {
      runValidators: true,
    },
  );

  if (result.modifiedCount !== 1) {
    throw new Error(
      'Account changed. Promotion was not applied.',
    );
  }

  console.log(
    '\nPASS: Administrator account created successfully.',
  );
}

try {
  await main();
} catch (error) {
  console.error(
    'FAIL:',
    error.message,
  );

  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
