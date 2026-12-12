import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import type {
  Request,
  Response,
  NextFunction,
} from 'express';

import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import vehicleRoutes from './routes/vehicle.routes.js';

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin:
      process.env.CLIENT_URL ||
      'http://localhost:5173',

    credentials: true,
  }),
);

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

// HTTP request logging
app.use(morgan('dev'));

// Root endpoint
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to Ride On API',
  });
});

// Health check endpoint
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

// API routes
app.use('/api/auth', authRoutes);

app.use('/api/users', userRoutes);

app.use('/api/vehicles', vehicleRoutes);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Global error handler
app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    console.error(error);

    if (res.headersSent) {
      return next(error);
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  },
);

export default app;