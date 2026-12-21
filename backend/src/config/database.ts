
import mongoose from 'mongoose';
import dns from 'node:dns';

import Ride from '../models/ride.model.js';
import Booking from '../models/booking.model.js';
import Message from '../models/message.model.js';

// Workaround for local DNS SRV resolution failure
dns.setServers(['8.8.8.8', '1.1.1.1']);

const connectDB = async (): Promise<void> => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error(
      'MONGODB_URI is not defined',
    );
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
  });

  console.log(
    'MongoDB connected successfully',
  );

  console.log(
    `Database: ${mongoose.connection.name}`,
  );

  // Initialize ride indexes
  console.log(
    'Initializing ride database indexes...',
  );

  await Ride.init();
  await Ride.createIndexes();

  console.log(
    'Ride database indexes initialized successfully',
  );

  // Initialize booking indexes
  console.log(
    'Initializing booking database indexes...',
  );

  await Booking.init();
  await Booking.createIndexes();

  // Initialize message indexes.
  console.log(
    'Initializing message database indexes...',
  );

  await Message.init();
  await Message.createIndexes();

  console.log(
    'Message database indexes initialized successfully',
  );

  console.log(
    'Booking database indexes initialized successfully',
  );
};

export default connectDB;
