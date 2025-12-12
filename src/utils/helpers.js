/**
 * Helper Utilities
 * Common helper functions used throughout the application
 */

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

/**
 * Catch Async Wrapper
 * Wraps async route handlers to catch errors and pass to error middleware
 * @param {Function} fn - Async function to wrap
 * @returns {Function} - Express middleware function
 */
const catchAsync = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Calculate pagination values
 * @param {number} page - Current page (1-indexed)
 * @param {number} limit - Items per page
 * @param {number} total - Total items (optional, for response metadata)
 * @returns {object} Pagination object
 */
const calculatePagination = (page = 1, limit = 10, total = 0) => {
  const currentPage = Math.max(1, parseInt(page, 10) || 1);
  const perPage = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
  const totalItems = parseInt(total, 10) || 0;
  const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
  const skip = (currentPage - 1) * perPage;

  return {
    page: currentPage,
    limit: perPage,
    skip,
    total: totalItems,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
  };
};

/**
 * Generate a random string
 * @param {number} length - Length of string
 * @returns {string} Random string
 */
const generateRandomString = (length = 32) => {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
};

/**
 * Generate UUID
 * @returns {string} UUID v4
 */
const generateUUID = () => {
  return uuidv4();
};

/**
 * Generate a unique token ID for JWT
 * @returns {string} Token ID
 */
const generateTokenId = () => {
  return `${Date.now()}-${generateRandomString(16)}`;
};

/**
 * Hash a string using SHA256
 * @param {string} str - String to hash
 * @returns {string} Hashed string
 */
const hashString = (str) => {
  return crypto.createHash('sha256').update(str).digest('hex');
};

/**
 * Encrypt data using AES-256
 * @param {string} data - Data to encrypt
 * @param {string} key - Encryption key (32 bytes hex)
 * @returns {string} Encrypted data (iv:encrypted)
 */
const encrypt = (data, key) => {
  const iv = crypto.randomBytes(16);
  const keyBuffer = Buffer.from(key, 'hex');
  const cipher = crypto.createCipheriv('aes-256-cbc', keyBuffer, iv);

  let encrypted = cipher.update(data, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  return `${iv.toString('hex')}:${encrypted}`;
};

/**
 * Decrypt data using AES-256
 * @param {string} encryptedData - Encrypted data (iv:encrypted)
 * @param {string} key - Encryption key (32 bytes hex)
 * @returns {string} Decrypted data
 */
const decrypt = (encryptedData, key) => {
  const [ivHex, encrypted] = encryptedData.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const keyBuffer = Buffer.from(key, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, iv);

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
};

/**
 * Generate backup codes for 2FA
 * @param {number} count - Number of codes to generate
 * @returns {string[]} Array of backup codes
 */
const generateBackupCodes = (count = 10) => {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(generateRandomString(8).toUpperCase());
  }
  return codes;
};

/**
 * Format date to string
 * @param {Date} date - Date to format
 * @param {string} format - Format type ('date', 'datetime', 'time', 'iso')
 * @returns {string} Formatted date string
 */
const formatDate = (date, format = 'date') => {
  if (!date) return null;

  const d = new Date(date);

  switch (format) {
    case 'date':
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    case 'datetime':
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    case 'time':
      return d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    case 'iso':
      return d.toISOString();
    default:
      return d.toString();
  }
};

/**
 * Calculate date difference
 * @param {Date} date1 - First date
 * @param {Date} date2 - Second date
 * @param {string} unit - Unit ('days', 'hours', 'minutes', 'seconds')
 * @returns {number} Difference in specified unit
 */
const dateDiff = (date1, date2, unit = 'days') => {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  const diffMs = Math.abs(d2 - d1);

  switch (unit) {
    case 'days':
      return Math.floor(diffMs / (1000 * 60 * 60 * 24));
    case 'hours':
      return Math.floor(diffMs / (1000 * 60 * 60));
    case 'minutes':
      return Math.floor(diffMs / (1000 * 60));
    case 'seconds':
      return Math.floor(diffMs / 1000);
    default:
      return diffMs;
  }
};

/**
 * Get start and end of day
 * @param {Date} date - Date
 * @returns {object} { startOfDay, endOfDay }
 */
const getDayBounds = (date = new Date()) => {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  return { startOfDay, endOfDay };
};

/**
 * Get start and end of month
 * @param {number} year - Year
 * @param {number} month - Month (1-12)
 * @returns {object} { startOfMonth, endOfMonth }
 */
const getMonthBounds = (year, month) => {
  const startOfMonth = new Date(year, month - 1, 1);
  const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);

  return { startOfMonth, endOfMonth };
};

/**
 * Parse user agent string
 * @param {string} userAgent - User agent string
 * @returns {object} Parsed device info
 */
const parseUserAgent = (userAgent) => {
  if (!userAgent) {
    return {
      type: 'unknown',
      browser: 'unknown',
      os: 'unknown',
      device: 'unknown',
    };
  }

  const ua = userAgent.toLowerCase();

  let type = 'desktop';
  if (/mobile|android|iphone|ipad|ipod|blackberry|windows phone/i.test(ua)) {
    type = /tablet|ipad/i.test(ua) ? 'tablet' : 'mobile';
  }

  let browser = 'unknown';
  if (ua.includes('chrome') && !ua.includes('edge')) {
    browser = 'Chrome';
  } else if (ua.includes('firefox')) {
    browser = 'Firefox';
  } else if (ua.includes('safari') && !ua.includes('chrome')) {
    browser = 'Safari';
  } else if (ua.includes('edge')) {
    browser = 'Edge';
  } else if (ua.includes('opera') || ua.includes('opr')) {
    browser = 'Opera';
  }

  let os = 'unknown';
  if (ua.includes('windows')) {
    os = 'Windows';
  } else if (ua.includes('mac os') || ua.includes('macos')) {
    os = 'macOS';
  } else if (ua.includes('linux')) {
    os = 'Linux';
  } else if (ua.includes('android')) {
    os = 'Android';
  } else if (ua.includes('iphone') || ua.includes('ipad')) {
    os = 'iOS';
  }

  return {
    type,
    browser,
    os,
    device: `${browser} on ${os}`,
  };
};

/**
 * Sanitize object - remove undefined/null values
 * @param {object} obj - Object to sanitize
 * @returns {object} Sanitized object
 */
const sanitizeObject = (obj) => {
  const sanitized = {};

  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null && value !== '') {
      sanitized[key] = value;
    }
  }

  return sanitized;
};

/**
 * Pick specific fields from object
 * @param {object} obj - Source object
 * @param {string[]} fields - Fields to pick
 * @returns {object} Object with only picked fields
 */
const pick = (obj, fields) => {
  return fields.reduce((result, field) => {
    if (Object.prototype.hasOwnProperty.call(obj, field)) {
      result[field] = obj[field];
    }
    return result;
  }, {});
};

/**
 * Omit specific fields from object
 * @param {object} obj - Source object
 * @param {string[]} fields - Fields to omit
 * @returns {object} Object without omitted fields
 */
const omit = (obj, fields) => {
  const result = { ...obj };
  for (const field of fields) {
    delete result[field];
  }
  return result;
};

/**
 * Deep clone object
 * @param {object} obj - Object to clone
 * @returns {object} Cloned object
 */
const deepClone = (obj) => {
  return JSON.parse(JSON.stringify(obj));
};

/**
 * Sleep for specified milliseconds
 * @param {number} ms - Milliseconds to sleep
 * @returns {Promise} Promise that resolves after delay
 */
const sleep = (ms) => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

/**
 * Retry function with exponential backoff
 * @param {Function} fn - Function to retry
 * @param {number} maxRetries - Maximum retry attempts
 * @param {number} baseDelay - Base delay in ms
 * @returns {any} Function result
 */
const retryWithBackoff = async (fn, maxRetries = 3, baseDelay = 1000) => {
  let lastError;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        await sleep(delay);
      }
    }
  }

  throw lastError;
};

/**
 * Format currency (Indian Rupees)
 * @param {number} amount - Amount
 * @returns {string} Formatted currency string
 */
const formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
};

/**
 * Format file size
 * @param {number} bytes - Size in bytes
 * @returns {string} Formatted size string
 */
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Validate MongoDB ObjectId
 * @param {string} id - ID to validate
 * @returns {boolean} Is valid ObjectId
 */
const isValidObjectId = (id) => {
  if (!id) return false;
  return /^[a-fA-F0-9]{24}$/.test(id.toString());
};

/**
 * Generate slug from string
 * @param {string} str - String to slugify
 * @returns {string} Slug
 */
const slugify = (str) => {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

/**
 * Capitalize first letter
 * @param {string} str - String
 * @returns {string} Capitalized string
 */
const capitalize = (str) => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

/**
 * Truncate string
 * @param {string} str - String to truncate
 * @param {number} length - Max length
 * @param {string} suffix - Suffix to add (default: '...')
 * @returns {string} Truncated string
 */
const truncate = (str, length, suffix = '...') => {
  if (!str || str.length <= length) return str;
  return str.slice(0, length - suffix.length) + suffix;
};

/**
 * Get client IP from request
 * @param {object} req - Express request object
 * @returns {string} Client IP address
 */
const getClientIP = (req) => {
  return (
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    req.ip ||
    'unknown'
  );
};

/**
 * Check if running in production
 * @returns {boolean} Is production environment
 */
const isProduction = () => {
  return process.env.NODE_ENV === 'production';
};

/**
 * Check if running in development
 * @returns {boolean} Is development environment
 */
const isDevelopment = () => {
  return process.env.NODE_ENV === 'development';
};

module.exports = {
  catchAsync,
  calculatePagination,
  generateRandomString,
  generateUUID,
  generateTokenId,
  hashString,
  encrypt,
  decrypt,
  generateBackupCodes,
  formatDate,
  dateDiff,
  getDayBounds,
  getMonthBounds,
  parseUserAgent,
  sanitizeObject,
  pick,
  omit,
  deepClone,
  sleep,
  retryWithBackoff,
  formatCurrency,
  formatFileSize,
  isValidObjectId,
  slugify,
  capitalize,
  truncate,
  getClientIP,
  isProduction,
  isDevelopment,
};