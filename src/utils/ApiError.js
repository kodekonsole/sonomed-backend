/**
 * Custom API Error Class
 * Extends Error with HTTP status codes and operational flag
 */

const { HTTP_STATUS } = require('../config/constants');

class ApiError extends Error {
  /**
   * Create an API error
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Error message
   * @param {boolean} isOperational - Is this an operational error (expected)?
   * @param {string} stack - Error stack trace
   */
  constructor(
    statusCode,
    message,
    isOperational = true,
    stack = '',
  ) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  // Static factory methods for common errors

  /**
   * 400 Bad Request
   * @param {string} message - Error message
   */
  static badRequest(message = 'Bad request') {
    return new ApiError(HTTP_STATUS.BAD_REQUEST, message);
  }

  /**
   * 401 Unauthorized
   * @param {string} message - Error message
   */
  static unauthorized(message = 'Unauthorized') {
    return new ApiError(HTTP_STATUS.UNAUTHORIZED, message);
  }

  /**
   * 403 Forbidden
   * @param {string} message - Error message
   */
  static forbidden(message = 'Forbidden') {
    return new ApiError(HTTP_STATUS.FORBIDDEN, message);
  }

  /**
   * 404 Not Found
   * @param {string} message - Error message
   */
  static notFound(message = 'Resource not found') {
    return new ApiError(HTTP_STATUS.NOT_FOUND, message);
  }

  /**
   * 409 Conflict
   * @param {string} message - Error message
   */
  static conflict(message = 'Resource already exists') {
    return new ApiError(HTTP_STATUS.CONFLICT, message);
  }

  /**
   * 422 Unprocessable Entity
   * @param {string} message - Error message
   */
  static unprocessable(message = 'Unprocessable entity') {
    return new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, message);
  }

  /**
   * 429 Too Many Requests
   * @param {string} message - Error message
   */
  static tooManyRequests(message = 'Too many requests') {
    return new ApiError(HTTP_STATUS.TOO_MANY_REQUESTS, message);
  }

  /**
   * 500 Internal Server Error
   * @param {string} message - Error message
   */
  static internal(message = 'Internal server error') {
    return new ApiError(HTTP_STATUS.INTERNAL_SERVER_ERROR, message, false);
  }

  /**
   * 503 Service Unavailable
   * @param {string} message - Error message
   */
  static serviceUnavailable(message = 'Service unavailable') {
    return new ApiError(HTTP_STATUS.SERVICE_UNAVAILABLE, message);
  }

  /**
   * Create validation error with field details
   * @param {Array} errors - Array of validation errors
   */
  static validation(errors) {
    const error = new ApiError(
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
      'Validation failed',
    );
    error.errors = errors;
    return error;
  }

  /**
   * Create error from Express Validator results
   * @param {Array} validationErrors - Express validator error array
   */
  static fromValidation(validationErrors) {
    const errors = validationErrors.map((err) => ({
      field: err.path || err.param,
      message: err.msg,
      value: err.value,
    }));
    return ApiError.validation(errors);
  }

  /**
   * Create authentication error
   * @param {string} message - Error message
   */
  static authError(message = 'Authentication failed') {
    return new ApiError(HTTP_STATUS.UNAUTHORIZED, message);
  }

  /**
   * Create permission error
   * @param {string} message - Error message
   */
  static permissionDenied(message = 'You do not have permission to perform this action') {
    return new ApiError(HTTP_STATUS.FORBIDDEN, message);
  }

  /**
   * Create account locked error
   * @param {number} lockMinutes - Minutes until unlock
   */
  static accountLocked(lockMinutes) {
    return new ApiError(
      HTTP_STATUS.FORBIDDEN,
      `Account is locked. Please try again after ${lockMinutes} minutes.`,
    );
  }

  /**
   * Create 2FA required error
   */
  static twoFactorRequired() {
    const error = new ApiError(
      HTTP_STATUS.FORBIDDEN,
      'Two-factor authentication required',
    );
    error.requires2FA = true;
    return error;
  }

  /**
   * Create session expired error
   */
  static sessionExpired() {
    return new ApiError(
      HTTP_STATUS.UNAUTHORIZED,
      'Session expired. Please log in again.',
    );
  }

  /**
   * Create invalid token error
   */
  static invalidToken() {
    return new ApiError(
      HTTP_STATUS.UNAUTHORIZED,
      'Invalid or expired token',
    );
  }

  /**
   * Create duplicate resource error
   * @param {string} resource - Resource name
   * @param {string} field - Field that is duplicate
   */
  static duplicate(resource, field) {
    return new ApiError(
      HTTP_STATUS.CONFLICT,
      `${resource} with this ${field} already exists`,
    );
  }

  /**
   * Create resource not found error
   * @param {string} resource - Resource name
   */
  static resourceNotFound(resource) {
    return new ApiError(
      HTTP_STATUS.NOT_FOUND,
      `${resource} not found`,
    );
  }

  /**
   * Create database error
   * @param {string} operation - Database operation
   */
  static databaseError(operation = 'operation') {
    return new ApiError(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      `Database ${operation} failed`,
      false,
    );
  }

  /**
   * Convert error to JSON response format
   */
  toJSON() {
    const response = {
      success: false,
      status: this.status,
      message: this.message,
    };

    if (this.errors) {
      response.errors = this.errors;
    }

    if (this.requires2FA) {
      response.requires2FA = true;
    }

    if (process.env.NODE_ENV === 'development') {
      response.stack = this.stack;
    }

    return response;
  }
}

module.exports = ApiError;
