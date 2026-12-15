
import mongoose from 'mongoose';
import dns from 'node:dns';
import Ride from '../models/ride.model.js';

// Workaround for local DNS SRV resolution failure
dns.setServers(['8.8.8.8', '1.1.1.1']);

const connectDB = async (): Promise<void> => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is not defined');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
  });

  console.log('MongoDB connected successfully');
  console.log(`Database: ${mongoose.connection.name}`);

  // Wait for required ride indexes before accepting requests
  console.log('Initializing ride database indexes...');

  await Ride.init();
  await Ride.createIndexes();

  console.log('Ride database indexes initialized successfully');
};

export default connectDB;
