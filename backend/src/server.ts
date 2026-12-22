
import 'dotenv/config';

import mongoose from 'mongoose';

import {
  createServer,
  type Server,
} from 'node:http';

import type {
  Server as SocketServer,
} from 'socket.io';

import { initializeSocket } from './config/socket.js';

import app from './app.js';

import connectDB from './config/database.js';
import { validateProductionEnvironment } from './config/production-env.js';

import {
  startRideExpirationJob,
  stopRideExpirationJob,
} from './jobs/ride-expiration.job.js';

const PORT = Number(process.env.PORT || 5000);

const SHUTDOWN_TIMEOUT_MS = 30_000;

let server: Server | null = null;

let io: SocketServer | null = null;

let isShuttingDown = false;

let startupPromise: Promise<void>;

// ========================================
// Close the HTTP server
// ========================================

const closeHttpServer = async (): Promise<void> => {
  const currentServer = server;

  if (!currentServer || !currentServer.listening) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    currentServer.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  console.log('HTTP server closed');
};

// ========================================
// Graceful application shutdown
// ========================================

const shutdown = async (
  reason: string,
  exitCode = 0,
): Promise<void> => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log('\n================================');
  console.log(`Shutdown initiated: ${reason}`);

  const forceShutdownTimer = setTimeout(() => {
    console.error(
      'Graceful shutdown timed out. Forcing exit.',
    );

    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  try {
    // Wait for startup to settle before cleanup.
    await startupPromise.catch(() => undefined);

    // Stop accepting HTTP requests and stop
    // scheduling new expiration operations.
    const results = await Promise.allSettled([
      (async () => {
        if (io) {
          await io.close();
          io = null;
        }

        await closeHttpServer();
      })(),
      stopRideExpirationJob(),
    ]);

    for (const result of results) {
      if (result.status === 'rejected') {
        console.error(
          'Shutdown operation failed:',
          result.reason,
        );

        exitCode = 1;
      }
    }

    console.log('Background jobs stopped');

    // Disconnect only after ongoing work settles.
    await mongoose.disconnect();

    console.log('MongoDB disconnected');
    console.log('Graceful shutdown completed');
    console.log('================================');

  } catch (error) {
    exitCode = 1;

    console.error(
      'Shutdown failed:',
      error,
    );

  } finally {
    clearTimeout(forceShutdownTimer);

    process.exit(exitCode);
  }
};

// ========================================
// Start the application
// ========================================

const startServer = async (): Promise<void> => {
  if (
    !Number.isSafeInteger(PORT) ||
    PORT < 1 ||
    PORT > 65535
  ) {
    throw new Error('Invalid server port');
  }

  validateProductionEnvironment();

  await connectDB();

  // A shutdown signal may arrive during startup.
  if (isShuttingDown) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const httpServer = createServer(app);

    io = initializeSocket(httpServer);

    server = httpServer;

    const onStartupError = (error: Error) => {
      httpServer.off('listening', onListening);

      reject(error);
    };

    const onListening = () => {
      httpServer.off('error', onStartupError);

      httpServer.on('error', (error) => {
        console.error('HTTP server error:', error);

        void shutdown('HTTP server error', 1);
      });

      resolve();
    };

    httpServer.once('error', onStartupError);

    httpServer.once('listening', onListening);

    httpServer.listen(PORT);
  });

  if (isShuttingDown) {
    return;
  }

  console.log('================================');
  console.log('Ride On Backend Server');
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Server: http://localhost:${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
  console.log('================================');

  // Start automatic ride expiration.
  startRideExpirationJob();
};

// ========================================
// Operating system signal handlers
// ========================================

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

// ========================================
// Application entry point
// ========================================

startupPromise = startServer();

void startupPromise.catch((error: unknown) => {
  console.error(
    'Server startup failed:',
    error instanceof Error
      ? error.message
      : 'Unknown error',
  );

  void shutdown('Startup failure', 1);
});
