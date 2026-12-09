
import 'dotenv/config';
import app from './app.js';
import connectDB from './config/database.js';

const PORT = Number(process.env.PORT || 5000);

const startServer = async (): Promise<void> => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log('================================');
      console.log('Ride On Backend Server');
      console.log(`Environment: ${process.env.NODE_ENV}`);
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log('================================');
    });
  } catch (error) {
    console.error(
      'Server startup failed:',
      error instanceof Error ? error.message : 'Unknown error'
    );

    process.exit(1);
  }
};

startServer();
