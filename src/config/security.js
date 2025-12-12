/**
 * Security Configuration
 * Centralized security settings for the application
 */

const { SECURITY, PASSWORD_REQUIREMENTS } = require('./constants');

/**
 * Helmet.js configuration
 * Security headers for Express
 */
const helmetConfig = {
  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  // HTTP Strict Transport Security
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true,
  },
  // Prevent clickjacking
  frameguard: {
    action: 'deny',
  },
  // Prevent MIME type sniffing
  noSniff: true,
  // XSS Filter
  xssFilter: true,
  // Referrer Policy
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin',
  },
  // Hide X-Powered-By header
  hidePoweredBy: true,
  // IE No Open
  ieNoOpen: true,
  // DNS Prefetch Control
  dnsPrefetchControl: {
    allow: false,
  },
  // Permitted Cross-Domain Policies
  permittedCrossDomainPolicies: {
    permittedPolicies: 'none',
  },
};

/**
 * CORS configuration
 */
const getCorsConfig = () => {
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim())
    : ['http://localhost:3000'];

  return {
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
      'X-Request-ID',
    ],
    exposedHeaders: ['X-Request-ID', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
    maxAge: 86400, // 24 hours
    preflightContinue: false,
    optionsSuccessStatus: 204,
  };
};

/**
 * Rate limiting configurations
 */
const rateLimitConfig = {
  // General API rate limit
  api: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    message: {
      success: false,
      message: 'Too many requests, please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
  },
  // Login rate limit (stricter)
  login: {
    windowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    max: parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '5', 10),
    message: {
      success: false,
      message: 'Too many login attempts, please try again after 15 minutes.',
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true, // Only count failed attempts
  },
  // Password reset rate limit (very strict)
  passwordReset: {
    windowMs: parseInt(process.env.PASSWORD_RESET_RATE_LIMIT_WINDOW_MS || '3600000', 10), // 1 hour
    max: parseInt(process.env.PASSWORD_RESET_RATE_LIMIT_MAX || '3', 10),
    message: {
      success: false,
      message: 'Too many password reset attempts, please try again after an hour.',
    },
    standardHeaders: true,
    legacyHeaders: false,
  },
  // 2FA verification rate limit
  twoFactor: {
    windowMs: 300000, // 5 minutes
    max: 5,
    message: {
      success: false,
      message: 'Too many 2FA verification attempts, please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
  },
  // File upload rate limit
  upload: {
    windowMs: 3600000, // 1 hour
    max: 50,
    message: {
      success: false,
      message: 'Upload limit reached, please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
  },
};

/**
 * Cookie configuration
 */
const cookieConfig = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.COOKIE_SAME_SITE || 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  signed: true,
};

/**
 * JWT configuration
 */
const jwtConfig = {
  accessToken: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_ACCESS_EXPIRY || '15m',
    algorithm: 'HS512',
  },
  refreshToken: {
    secret: process.env.JWT_REFRESH_SECRET,
    expiresIn: process.env.JWT_REFRESH_EXPIRY || '7d',
    algorithm: 'HS512',
  },
};

/**
 * Session security settings
 */
const sessionConfig = {
  maxSessionsPerUser: SECURITY.MAX_SESSIONS_PER_USER,
  sessionHijackDetection: process.env.SESSION_HIJACK_DETECTION === 'true',
  refreshTokenRotation: true,
};

/**
 * Password policy
 */
const passwordPolicy = {
  minLength: PASSWORD_REQUIREMENTS.MIN_LENGTH,
  maxLength: PASSWORD_REQUIREMENTS.MAX_LENGTH,
  requireUppercase: PASSWORD_REQUIREMENTS.REQUIRE_UPPERCASE,
  requireLowercase: PASSWORD_REQUIREMENTS.REQUIRE_LOWERCASE,
  requireNumber: PASSWORD_REQUIREMENTS.REQUIRE_NUMBER,
  requireSpecial: PASSWORD_REQUIREMENTS.REQUIRE_SPECIAL,
  historyCount: PASSWORD_REQUIREMENTS.HISTORY_COUNT,
  bcryptRounds: SECURITY.BCRYPT_ROUNDS,
};

/**
 * Account lockout settings
 */
const lockoutConfig = {
  maxAttempts: SECURITY.MAX_LOGIN_ATTEMPTS,
  lockDurationMinutes: SECURITY.LOCK_TIME_MINUTES,
  resetAttemptsAfterMinutes: SECURITY.LOCK_TIME_MINUTES,
};

/**
 * Two-factor authentication settings
 */
const twoFactorConfig = {
  issuer: 'SONOMED',
  algorithm: 'sha1',
  digits: 6,
  period: 30, // seconds
  window: 1, // Allow 1 period before/after
  backupCodesCount: 10,
  encryptionKey: process.env.TWO_FACTOR_ENCRYPTION_KEY,
};

/**
 * Input sanitization options
 */
const sanitizationConfig = {
  // express-mongo-sanitize options
  mongoSanitize: {
    replaceWith: '_',
    allowDots: false,
    dryRun: false,
  },
  // hpp options (HTTP Parameter Pollution)
  hpp: {
    whitelist: [
      'sort',
      'fields',
      'page',
      'limit',
      'filter',
      'status',
      'role',
      'branch',
      'batch',
    ],
  },
};

/**
 * Audit log settings
 */
const auditConfig = {
  enabled: true,
  retentionDays: parseInt(process.env.AUDIT_LOG_RETENTION_DAYS || '90', 10),
  sensitiveFields: [
    'password',
    'passwordHash',
    'twoFactorSecret',
    'twoFactorBackupCodes',
    'refreshToken',
    'accessToken',
    'token',
    'secret',
    'apiKey',
  ],
  // Events that should always be logged regardless of severity
  criticalEvents: [
    'LOGIN_FAILED',
    'ACCOUNT_LOCKED',
    'BRUTE_FORCE_ATTEMPT',
    'SESSION_HIJACK_ATTEMPT',
    'UNAUTHORIZED_ACCESS',
    'PASSWORD_CHANGE',
    'PASSWORD_RESET',
    '2FA_SETUP',
  ],
};

/**
 * Validate password against policy
 * @param {string} password - Password to validate
 * @returns {object} - { valid: boolean, errors: string[] }
 */
const validatePassword = (password) => {
  const errors = [];

  if (!password) {
    return { valid: false, errors: ['Password is required'] };
  }

  if (password.length < passwordPolicy.minLength) {
    errors.push(`Password must be at least ${passwordPolicy.minLength} characters`);
  }

  if (password.length > passwordPolicy.maxLength) {
    errors.push(`Password must not exceed ${passwordPolicy.maxLength} characters`);
  }

  if (passwordPolicy.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (passwordPolicy.requireLowercase && !/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (passwordPolicy.requireNumber && !/\d/.test(password)) {
    errors.push('Password must contain at least one number');
  }

  if (passwordPolicy.requireSpecial && !/[@$!%*?&]/.test(password)) {
    errors.push('Password must contain at least one special character (@$!%*?&)');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

module.exports = {
  helmetConfig,
  getCorsConfig,
  rateLimitConfig,
  cookieConfig,
  jwtConfig,
  sessionConfig,
  passwordPolicy,
  lockoutConfig,
  twoFactorConfig,
  sanitizationConfig,
  auditConfig,
  validatePassword,
};
