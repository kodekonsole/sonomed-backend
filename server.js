/**
 * SONOMED Backend Server
 * Main entry point for the application
 */

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const { xss } = require('express-xss-sanitizer');
const hpp = require('hpp');
const passport = require('passport');

// Config imports
const {
  connectDB,
  disconnectDB,
  connectRedis,
  disconnectRedis,
  connectMinio,
  verifyEmailConfig,
  helmetConfig,
  getCorsConfig,
  sanitizationConfig,
} = require('./src/config');

// Utils
const ApiError = require('./src/utils/ApiError');
const { HTTP_STATUS } = require('./src/config/constants');

// Rate limiter
const { apiLimiter } = require('./src/middleware/rateLimiter.middleware');

// Routes
const routes = require('./src/routes');

// Initialize Express app
const app = express();

// ==================== Security Middleware ====================

// Helmet security headers
app.use(helmet(helmetConfig));

// CORS configuration
app.use(cors(getCorsConfig()));

// Parse JSON bodies
app.use(express.json({ limit: '10mb' }));

// Parse URL-encoded bodies
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser
app.use(cookieParser(process.env.COOKIE_SECRET));

// Compression
app.use(compression());

// ==================== Sanitization Middleware ====================

// Sanitize data against NoSQL injection
app.use(mongoSanitize(sanitizationConfig.mongoSanitize));

// Sanitize data against XSS
app.use(xss());

// Prevent HTTP Parameter Pollution
app.use(hpp(sanitizationConfig.hpp));

// ==================== Logging ====================

// HTTP request logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// ==================== Request ID Middleware ====================

app.use((req, res, next) => {
  req.requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  res.setHeader('X-Request-ID', req.requestId);
  next();
});

// ==================== Passport Initialization ====================

app.use(passport.initialize());

// Initialize Google OAuth Strategy (if configured)
try {
  const { initializeGoogleStrategy } = require('./src/controllers/google.controller');
  initializeGoogleStrategy();
} catch (error) {
  console.log('⚠️  Google OAuth not configured');
}

// ==================== Health Check Routes ====================

app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

app.get('/api/health', async (req, res) => {
  const { getConnectionStatus, isRedisConnected } = require('./src/config');
  
  const mongoStatus = getConnectionStatus();
  const redisStatus = isRedisConnected();
  
  const status = {
    server: 'healthy',
    mongodb: mongoStatus.readyStateText,
    redis: redisStatus ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  };
  
  const isHealthy = mongoStatus.isConnected && redisStatus;
  
  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    message: isHealthy ? 'All services healthy' : 'Some services unhealthy',
    data: status,
  });
});

// ==================== API Routes ====================

// Root route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SONOMED API Server',
    version: '1.0.0',
    documentation: '/api/docs',
  });
});

// ==================== Mount API Routes ====================

// Apply rate limiter to all API routes
app.use('/api', apiLimiter);

// Mount all routes
app.use('/api', routes);

// ==================== 404 Handler ====================

app.use((req, res, next) => {
  next(new ApiError(HTTP_STATUS.NOT_FOUND, `Route ${req.originalUrl} not found`));
});

// ==================== Global Error Handler ====================

app.use((err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.stack = err.stack;

  // Log error
  console.error('Error:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method,
    requestId: req.requestId,
  });

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    error = ApiError.badRequest(`Invalid ${err.path}: ${err.value}`);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    error = ApiError.duplicate('Resource', field);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => ({
      field: e.path,
      message: e.message,
    }));
    error = ApiError.validation(errors);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    error = ApiError.invalidToken();
  }

  if (err.name === 'TokenExpiredError') {
    error = ApiError.sessionExpired();
  }

  // Default error
  const statusCode = error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  const message = error.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    message,
    errors: error.errors || undefined,
    stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
  });
});

// ==================== Server Startup ====================

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    console.log('🚀 Starting SONOMED Backend Server...\n');

    // Connect to MongoDB
    await connectDB();

    // Connect to Redis
    await connectRedis();

    // Connect to MinIO
    await connectMinio();

    // Verify email configuration
    await verifyEmailConfig();

    // Start server
    const server = app.listen(PORT, () => {
      console.log(`\n✅ Server running on port ${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`   Health check: http://localhost:${PORT}/health`);
      console.log(`   API endpoint: http://localhost:${PORT}/api\n`);
    });

    // Handle server errors
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use`);
      } else {
        console.error('❌ Server error:', error);
      }
      process.exit(1);
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal) => {
      console.log(`\n${signal} received. Starting graceful shutdown...`);

      server.close(async () => {
        console.log('HTTP server closed');

        try {
          await disconnectDB();
          await disconnectRedis();
          console.log('All connections closed');
          process.exit(0);
        } catch (error) {
          console.error('Error during shutdown:', error);
          process.exit(1);
        }
      });

      // Force shutdown after 30 seconds
      setTimeout(() => {
        console.error('Forced shutdown due to timeout');
        process.exit(1);
      }, 30000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    process.exit(1);
  }
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Start the server
startServer();

module.exports = app;
