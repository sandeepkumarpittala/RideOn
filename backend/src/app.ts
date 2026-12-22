import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import type { Request, Response } from 'express';

import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import vehicleRoutes from './routes/vehicle.routes.js';
import rideRoutes from './routes/ride.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import chatRoutes from './routes/chat.routes.js';
import reviewRoutes from './routes/review.routes.js';
import reportRoutes from './routes/report.routes.js';
import adminRoutes from './routes/admin.routes.js';
import adminModerationRoutes from './routes/admin-moderation.routes.js';
import locationRoutes from './routes/location.routes.js';

import { errorHandler } from './middleware/error.middleware.js';

import { apiLimiter } from './middleware/rate-limit.middleware.js';

const app = express();

// Security middleware
app.use(helmet());

// HTTP request logging
// Do not log URLs, query parameters,
// request bodies, headers or credentials.
app.use(
  morgan('[HTTP] :method :status :response-time ms'),
);

// CORS configuration
app.use(
  cors({
    origin:
      process.env.CLIENT_URL ||
      'http://localhost:5173',

    credentials: true,
  }),
);

// Root endpoint
// Exempt from API rate limiting.
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to Ride On API',
  });
});

// Health check endpoint
// Exempt from API rate limiting.
app.get(
  '/api/health',
  (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'Ride On API is running',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  },
);

// General API rate limiting.
// Apply before request body parsing.
app.use('/api', apiLimiter);

// Request body parsing
app.use(
  express.json({
    limit: '1mb',
  }),
);

app.use(
  express.urlencoded({
    extended: true,
  }),
);

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/rides', rideRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminModerationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/locations', locationRoutes);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Centralized error-handling middleware
app.use(errorHandler);

export default app;