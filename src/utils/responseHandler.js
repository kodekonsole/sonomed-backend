/**
 * Response Handler
 * Standardized API response utilities
 */

const { HTTP_STATUS } = require('../config/constants');

/**
 * Send success response
 * @param {object} res - Express response object
 * @param {number} statusCode - HTTP status code
 * @param {string} message - Success message
 * @param {any} data - Response data
 * @param {object} meta - Additional metadata (pagination, etc.)
 */
const sendSuccess = (res, statusCode = HTTP_STATUS.OK, message = 'Success', data = null, meta = null) => {
  const response = {
    success: true,
    message,
  };

  if (data !== null && data !== undefined) {
    response.data = data;
  }

  if (meta) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
};

/**
 * Send error response
 * @param {object} res - Express response object
 * @param {number} statusCode - HTTP status code
 * @param {string} message - Error message
 * @param {array} errors - Detailed error array
 * @param {string} stack - Error stack (development only)
 */
const sendError = (res, statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR, message = 'Error', errors = null, stack = null) => {
  const response = {
    success: false,
    message,
  };

  if (errors) {
    response.errors = errors;
  }

  if (process.env.NODE_ENV === 'development' && stack) {
    response.stack = stack;
  }

  return res.status(statusCode).json(response);
};

/**
 * Response helper methods
 */
const responseHelpers = {
  /**
   * 200 OK
   */
  ok: (res, data = null, message = 'Success') => {
    return sendSuccess(res, HTTP_STATUS.OK, message, data);
  },

  /**
   * 201 Created
   */
  created: (res, data = null, message = 'Created successfully') => {
    return sendSuccess(res, HTTP_STATUS.CREATED, message, data);
  },

  /**
   * 204 No Content
   */
  noContent: (res) => {
    return res.status(HTTP_STATUS.NO_CONTENT).send();
  },

  /**
   * 200 with pagination
   */
  paginated: (res, data, pagination, message = 'Success') => {
    return sendSuccess(res, HTTP_STATUS.OK, message, data, { pagination });
  },

  /**
   * 400 Bad Request
   */
  badRequest: (res, message = 'Bad request', errors = null) => {
    return sendError(res, HTTP_STATUS.BAD_REQUEST, message, errors);
  },

  /**
   * 401 Unauthorized
   */
  unauthorized: (res, message = 'Unauthorized') => {
    return sendError(res, HTTP_STATUS.UNAUTHORIZED, message);
  },

  /**
   * 403 Forbidden
   */
  forbidden: (res, message = 'Forbidden') => {
    return sendError(res, HTTP_STATUS.FORBIDDEN, message);
  },

  /**
   * 404 Not Found
   */
  notFound: (res, message = 'Resource not found') => {
    return sendError(res, HTTP_STATUS.NOT_FOUND, message);
  },

  /**
   * 409 Conflict
   */
  conflict: (res, message = 'Resource already exists') => {
    return sendError(res, HTTP_STATUS.CONFLICT, message);
  },

  /**
   * 422 Unprocessable Entity (Validation errors)
   */
  validationError: (res, errors, message = 'Validation failed') => {
    return sendError(res, HTTP_STATUS.UNPROCESSABLE_ENTITY, message, errors);
  },

  /**
   * 429 Too Many Requests
   */
  tooManyRequests: (res, message = 'Too many requests, please try again later') => {
    return sendError(res, HTTP_STATUS.TOO_MANY_REQUESTS, message);
  },

  /**
   * 500 Internal Server Error
   */
  serverError: (res, message = 'Internal server error', stack = null) => {
    return sendError(res, HTTP_STATUS.INTERNAL_SERVER_ERROR, message, null, stack);
  },

  /**
   * 503 Service Unavailable
   */
  serviceUnavailable: (res, message = 'Service temporarily unavailable') => {
    return sendError(res, HTTP_STATUS.SERVICE_UNAVAILABLE, message);
  },
};

/**
 * Create pagination metadata
 * @param {number} page - Current page
 * @param {number} limit - Items per page
 * @param {number} totalItems - Total number of items
 * @returns {object} Pagination metadata
 */
const createPagination = (page, limit, totalItems) => {
  const totalPages = Math.ceil(totalItems / limit);

  return {
    currentPage: page,
    itemsPerPage: limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};

/**
 * Parse pagination from query
 * @param {object} query - Express query object
 * @param {object} defaults - Default values
 * @returns {object} Parsed pagination values
 */
const parsePagination = (query, defaults = {}) => {
  const defaultPage = defaults.page || 1;
  const defaultLimit = defaults.limit || 10;
  const maxLimit = defaults.maxLimit || 100;

  let page = parseInt(query.page, 10) || defaultPage;
  let limit = parseInt(query.limit, 10) || defaultLimit;

  // Ensure valid values
  page = Math.max(1, page);
  limit = Math.min(Math.max(1, limit), maxLimit);

  const skip = (page - 1) * limit;

  return {
    page,
    limit,
    skip,
  };
};

/**
 * Parse sort from query
 * @param {string} sortQuery - Sort query string (e.g., "-createdAt,name")
 * @param {object} allowedFields - Object mapping allowed fields
 * @param {string} defaultSort - Default sort string
 * @returns {object} MongoDB sort object
 */
const parseSort = (sortQuery, allowedFields = {}, defaultSort = '-createdAt') => {
  const sortString = sortQuery || defaultSort;
  const sortFields = sortString.split(',');
  const sort = {};

  for (const field of sortFields) {
    const isDesc = field.startsWith('-');
    const fieldName = isDesc ? field.substring(1) : field;

    // Map field name if mapping exists
    const mappedField = allowedFields[fieldName] || fieldName;

    sort[mappedField] = isDesc ? -1 : 1;
  }

  return sort;
};

/**
 * Parse filter from query
 * @param {object} query - Express query object
 * @param {array} allowedFilters - Array of allowed filter fields
 * @returns {object} MongoDB filter object
 */
const parseFilter = (query, allowedFilters = []) => {
  const filter = {};

  for (const field of allowedFilters) {
    if (query[field] !== undefined && query[field] !== '') {
      // Handle special operators
      if (typeof query[field] === 'object') {
        // Handle $gte, $lte, etc.
        filter[field] = query[field];
      } else if (query[field] === 'true' || query[field] === 'false') {
        // Handle boolean strings
        filter[field] = query[field] === 'true';
      } else {
        filter[field] = query[field];
      }
    }
  }

  return filter;
};

/**
 * Parse date range from query
 * @param {object} query - Express query object
 * @param {string} fieldName - Date field name
 * @returns {object} MongoDB date range query
 */
const parseDateRange = (query, fieldName = 'createdAt') => {
  const range = {};

  if (query.startDate) {
    range.$gte = new Date(query.startDate);
  }

  if (query.endDate) {
    const endDate = new Date(query.endDate);
    endDate.setHours(23, 59, 59, 999);
    range.$lte = endDate;
  }

  if (Object.keys(range).length === 0) {
    return null;
  }

  return { [fieldName]: range };
};

/**
 * Success helper for controllers
 * @param {object} res - Express response object
 * @param {object} options - Options containing message, data, and optional status code
 * @param {number} statusCode - HTTP status code (default 200)
 */
const success = (res, { message = 'Success', data = null }, statusCode = HTTP_STATUS.OK) => {
  const response = {
    success: true,
    message,
  };

  if (data !== null && data !== undefined) {
    response.data = data;
  }

  return res.status(statusCode).json(response);
};

/**
 * 404 Not Found Handler Middleware
 */
const notFoundHandler = (req, res, next) => {
  return sendError(res, HTTP_STATUS.NOT_FOUND, `Route ${req.originalUrl} not found`);
};

/**
 * Global Error Handler Middleware
 */
const errorHandler = (err, req, res, next) => {
  // Log error
  console.error('Error:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method,
  });

  // Handle specific error types
  let statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let message = err.message || 'Internal server error';
  let errors = err.errors || null;

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // Mongoose cast error (invalid ObjectId)
  if (err.name === 'CastError') {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = HTTP_STATUS.CONFLICT;
    const field = Object.keys(err.keyValue)[0];
    message = `${field} already exists`;
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = HTTP_STATUS.UNAUTHORIZED;
    message = 'Invalid token';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = HTTP_STATUS.UNAUTHORIZED;
    message = 'Token expired';
  }

  // Multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    message = 'File too large';
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    message = 'Unexpected file field';
  }

  return sendError(
    res,
    statusCode,
    message,
    errors,
    process.env.NODE_ENV === 'development' ? err.stack : null
  );
};

module.exports = {
  sendSuccess,
  sendError,
  success,
  ...responseHelpers,
  createPagination,
  parsePagination,
  parseSort,
  parseFilter,
  parseDateRange,
  notFoundHandler,
  errorHandler,
};