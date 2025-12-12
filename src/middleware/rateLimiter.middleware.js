/**
 * Rate Limiter Middleware
 * Different rate limits for different endpoints
 */

const rateLimit = require('express-rate-limit');
const { rateLimitConfig } = require('../config/security');
const { incrementRateLimit, getRateLimitCount } = require('../config/redis');

/**
 * Create rate limiter with Redis store (optional)
 * Falls back to memory store if Redis unavailable
 */
const createLimiter = (config, keyPrefix = 'rl') => {
  return rateLimit({
    ...config,
    keyGenerator: (req) => {
      // Use IP + optional user ID for rate limiting
      const userId = req.user?._id?.toString() || '';
      return `${keyPrefix}:${req.ip}:${userId}`;
    },
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: config.message?.message || 'Too many requests, please try again later.',
        retryAfter: Math.ceil(config.windowMs / 1000),
      });
    },
    skip: (req) => {
      // Skip rate limiting for health checks
      return req.path === '/health' || req.path === '/api/health';
    },
  });
};

/**
 * General API Rate Limiter
 * 100 requests per 15 minutes
 */
const apiLimiter = createLimiter(rateLimitConfig.api, 'api');

/**
 * Login Rate Limiter (Strict)
 * 5 attempts per 15 minutes
 */
const loginLimiter = createLimiter(rateLimitConfig.login, 'login');

/**
 * Password Reset Rate Limiter (Very Strict)
 * 3 attempts per hour
 */
const passwordResetLimiter = createLimiter(rateLimitConfig.passwordReset, 'pwreset');

/**
 * 2FA Verification Rate Limiter
 * 5 attempts per 5 minutes
 */
const twoFactorLimiter = createLimiter(rateLimitConfig.twoFactor, '2fa');

/**
 * File Upload Rate Limiter
 * 50 uploads per hour
 */
const uploadLimiter = createLimiter(rateLimitConfig.upload, 'upload');

/**
 * Registration Rate Limiter
 * 5 registrations per hour per IP
 */
const registrationLimiter = createLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  message: {
    success: false,
    message: 'Too many registration attempts, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
}, 'register');

/**
 * Email Sending Rate Limiter
 * 10 emails per hour per user
 */
const emailLimiter = createLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: {
    success: false,
    message: 'Too many email requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return `email:${req.user?._id?.toString() || req.ip}`;
  },
}, 'email');

/**
 * Custom rate limiter factory
 * Creates a rate limiter with custom settings
 */
const createCustomLimiter = (options) => {
  const config = {
    windowMs: options.windowMs || 15 * 60 * 1000,
    max: options.max || 100,
    message: {
      success: false,
      message: options.message || 'Too many requests, please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests || false,
    skipFailedRequests: options.skipFailedRequests || false,
  };

  return createLimiter(config, options.keyPrefix || 'custom');
};

/**
 * Dynamic rate limiter based on user role
 * Admins get higher limits
 */
const dynamicLimiter = (baseLimit = 100) => {
  return (req, res, next) => {
    const multipliers = {
      super_admin: 5,
      branch_admin: 3,
      accounts: 2,
      teacher: 2,
      student: 1,
    };

    const role = req.user?.role || 'student';
    const multiplier = multipliers[role] || 1;
    const limit = baseLimit * multiplier;

    const limiter = createLimiter({
      windowMs: 15 * 60 * 1000,
      max: limit,
      message: {
        success: false,
        message: 'Rate limit exceeded. Please try again later.',
      },
      standardHeaders: true,
      legacyHeaders: false,
    }, `dynamic:${role}`);

    return limiter(req, res, next);
  };
};

/**
 * Brute force protection for login
 * Tracks failed attempts and blocks after threshold
 */
const bruteForceProtection = async (req, res, next) => {
  try {
    const key = `bruteforce:${req.ip}:${req.body.email || 'unknown'}`;
    const attempts = await getRateLimitCount(key);

    if (attempts >= 10) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Account temporarily locked.',
        lockedUntil: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      });
    }

    // Store original end function
    const originalEnd = res.end;

    // Override end to track failed attempts
    res.end = function (...args) {
      if (res.statusCode === 401) {
        incrementRateLimit(key, 30 * 60); // 30 minute window
      }
      originalEnd.apply(res, args);
    };

    next();
  } catch (error) {
    // If Redis fails, continue without brute force protection
    next();
  }
};

module.exports = {
  apiLimiter,
  loginLimiter,
  passwordResetLimiter,
  twoFactorLimiter,
  uploadLimiter,
  registrationLimiter,
  emailLimiter,
  createCustomLimiter,
  dynamicLimiter,
  bruteForceProtection,
};