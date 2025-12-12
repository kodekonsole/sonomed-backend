/**
 * Audit Logging Middleware
 * Logs security-sensitive actions and events
 */

const { AuditLog } = require('../models');
const { AUDIT_EVENTS, AUDIT_SEVERITY } = require('../config/constants');

/**
 * Create an audit log entry
 * @param {Object} options - Audit log options
 */
const createAuditLog = async (options) => {
  try {
    const {
      event,
      severity = AUDIT_SEVERITY.LOW,
      userId = null,
      userEmail = null,
      ip = null,
      userAgent = null,
      resource = null,
      resourceId = null,
      details = {},
      status = 'success',
    } = options;

    await AuditLog.create({
      event,
      severity,
      user: userId,
      userEmail,
      ipAddress: ip,
      userAgent,
      resource,
      resourceId,
      details,
      success: status === 'success',
    });
  } catch (error) {
    console.error('Failed to create audit log:', error.message);
    // Don't throw - audit logging should not break the request
  }
};

/**
 * Extract request info for audit logging
 * @param {Object} req - Express request object
 */
const extractRequestInfo = (req) => {
  return {
    ip: req.ip || req.connection?.remoteAddress || 'unknown',
    userAgent: req.headers['user-agent'] || 'unknown',
    userId: req.user?._id || null,
    userEmail: req.user?.email || req.body?.email || null,
  };
};

/**
 * Audit middleware factory
 * Creates middleware that logs specific events
 * @param {string} event - Event type to log
 * @param {Object} options - Additional options
 */
const auditAction = (event, options = {}) => {
  return async (req, res, next) => {
    const startTime = Date.now();
    const requestInfo = extractRequestInfo(req);

    // Store original end function
    const originalEnd = res.end;

    // Override end to log after response
    res.end = function (...args) {
      const duration = Date.now() - startTime;
      const status = res.statusCode >= 200 && res.statusCode < 400 ? 'success' : 'failure';

      // Log asynchronously
      setImmediate(() => {
        createAuditLog({
          event,
          severity: options.severity || getSeverityForEvent(event),
          userId: requestInfo.userId,
          userEmail: requestInfo.userEmail,
          ip: requestInfo.ip,
          userAgent: requestInfo.userAgent,
          resource: options.resource || req.baseUrl,
          resourceId: req.params.id || options.resourceId,
          details: {
            method: req.method,
            path: req.path,
            duration,
            statusCode: res.statusCode,
            ...options.details,
          },
          status,
        });
      });

      originalEnd.apply(res, args);
    };

    next();
  };
};

/**
 * Get severity level for an event type
 * @param {string} event - Event type
 */
const getSeverityForEvent = (event) => {
  const criticalEvents = [
    AUDIT_EVENTS.ACCOUNT_LOCKED,
    AUDIT_EVENTS.BRUTE_FORCE_ATTEMPT,
    AUDIT_EVENTS.SESSION_HIJACK_ATTEMPT,
    AUDIT_EVENTS.UNAUTHORIZED_ACCESS,
  ];

  const highEvents = [
    AUDIT_EVENTS.LOGIN_FAILED,
    AUDIT_EVENTS.PASSWORD_CHANGE,
    AUDIT_EVENTS.PASSWORD_RESET,
    AUDIT_EVENTS.TWO_FA_SETUP,
    AUDIT_EVENTS.INVALID_TOKEN,
  ];

  const mediumEvents = [
    AUDIT_EVENTS.LOGIN_SUCCESS,
    AUDIT_EVENTS.LOGOUT,
    AUDIT_EVENTS.TWO_FA_VERIFIED,
    AUDIT_EVENTS.USER_CREATED,
    AUDIT_EVENTS.USER_UPDATED,
  ];

  if (criticalEvents.includes(event)) return AUDIT_SEVERITY.CRITICAL;
  if (highEvents.includes(event)) return AUDIT_SEVERITY.HIGH;
  if (mediumEvents.includes(event)) return AUDIT_SEVERITY.MEDIUM;
  return AUDIT_SEVERITY.LOW;
};

/**
 * Log login success
 */
const logLoginSuccess = async (req, user) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.LOGIN_SUCCESS,
    severity: AUDIT_SEVERITY.MEDIUM,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    details: {
      role: user.role,
      authProvider: user.authProvider,
    },
    status: 'success',
  });
};

/**
 * Log login failure
 */
const logLoginFailure = async (req, email, reason) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.LOGIN_FAILED,
    severity: AUDIT_SEVERITY.HIGH,
    userEmail: email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    details: {
      reason,
      attemptedEmail: email,
    },
    status: 'failure',
  });
};

/**
 * Log account lockout
 */
const logAccountLocked = async (req, user) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.ACCOUNT_LOCKED,
    severity: AUDIT_SEVERITY.CRITICAL,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    details: {
      failedAttempts: user.failedLoginAttempts,
      lockUntil: user.lockUntil,
    },
    status: 'failure',
  });
};

/**
 * Log password change
 */
const logPasswordChange = async (req, user) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.PASSWORD_CHANGE,
    severity: AUDIT_SEVERITY.HIGH,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    status: 'success',
  });
};

/**
 * Log 2FA setup
 */
const log2FASetup = async (req, user) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.TWO_FA_SETUP,
    severity: AUDIT_SEVERITY.HIGH,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    status: 'success',
  });
};

/**
 * Log 2FA verification
 */
const log2FAVerified = async (req, user) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.TWO_FA_VERIFIED,
    severity: AUDIT_SEVERITY.MEDIUM,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    status: 'success',
  });
};

/**
 * Log logout
 */
const logLogout = async (req, user) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.LOGOUT,
    severity: AUDIT_SEVERITY.LOW,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    status: 'success',
  });
};

/**
 * Log Google OAuth login
 */
const logGoogleLogin = async (req, user, isNewUser = false) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.GOOGLE_LOGIN,
    severity: AUDIT_SEVERITY.MEDIUM,
    userId: user._id,
    userEmail: user.email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    details: {
      isNewUser,
    },
    status: 'success',
  });
};

/**
 * Log unauthorized access attempt
 */
const logUnauthorizedAccess = async (req, reason) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.UNAUTHORIZED_ACCESS,
    severity: AUDIT_SEVERITY.CRITICAL,
    userId: requestInfo.userId,
    userEmail: requestInfo.userEmail,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    resource: req.originalUrl,
    details: {
      method: req.method,
      reason,
    },
    status: 'failure',
  });
};

/**
 * Log brute force attempt
 */
const logBruteForceAttempt = async (req, email) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.BRUTE_FORCE_ATTEMPT,
    severity: AUDIT_SEVERITY.CRITICAL,
    userEmail: email,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    details: {
      attemptedEmail: email,
    },
    status: 'failure',
  });
};

/**
 * Log rate limiting
 */
const logRateLimited = async (req) => {
  const requestInfo = extractRequestInfo(req);
  await createAuditLog({
    event: AUDIT_EVENTS.RATE_LIMITED,
    severity: AUDIT_SEVERITY.MEDIUM,
    userId: requestInfo.userId,
    userEmail: requestInfo.userEmail,
    ip: requestInfo.ip,
    userAgent: requestInfo.userAgent,
    resource: req.originalUrl,
    details: {
      method: req.method,
    },
    status: 'failure',
  });
};

module.exports = {
  createAuditLog,
  extractRequestInfo,
  auditAction,
  getSeverityForEvent,
  // Specific loggers
  logLoginSuccess,
  logLoginFailure,
  logAccountLocked,
  logPasswordChange,
  log2FASetup,
  log2FAVerified,
  logLogout,
  logGoogleLogin,
  logUnauthorizedAccess,
  logBruteForceAttempt,
  logRateLimited,
};