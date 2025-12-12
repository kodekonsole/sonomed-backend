/**
 * Authentication Middleware
 * JWT verification, role-based access control, 2FA validation
 */

const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { isTokenBlacklisted, getSession } = require('../config/redis');
const ApiError = require('../utils/ApiError');
const { ROLES, ROLE_HIERARCHY, HTTP_STATUS } = require('../config/constants');

/**
 * Verify JWT Access Token
 * Extracts and validates the JWT from Authorization header
 */
const authenticate = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Access token required');
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      throw ApiError.unauthorized('Access token required');
    }

    // Check if token is blacklisted
    const isBlacklisted = await isTokenBlacklisted(token);
    if (isBlacklisted) {
      throw ApiError.unauthorized('Token has been revoked');
    }

    // Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS512'],
      });
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw ApiError.sessionExpired();
      }
      throw ApiError.invalidToken();
    }

    // Check token type
    if (decoded.type !== 'access') {
      throw ApiError.invalidToken();
    }

    // Get user from database
    const user = await User.findById(decoded.userId).select('-password -passwordHistory');

    if (!user) {
      throw ApiError.unauthorized('User not found');
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Account is deactivated');
    }

    if (user.isLocked) {
      throw ApiError.forbidden('Account is locked. Please try again later.');
    }

    // Session hijack detection (optional)
    if (process.env.SESSION_HIJACK_DETECTION === 'true' && decoded.sessionId) {
      const session = await getSession(decoded.sessionId);
      if (session && session.ip !== req.ip) {
        throw ApiError.unauthorized('Session invalid. Please login again.');
      }
    }

    // Attach user to request
    req.user = user;
    req.token = token;
    req.tokenData = decoded;

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Optional Authentication
 * Attaches user if token exists, but doesn't fail if not
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return next();
    }

    // Check if blacklisted
    const isBlacklisted = await isTokenBlacklisted(token);
    if (isBlacklisted) {
      return next();
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS512'],
      });

      if (decoded.type === 'access') {
        const user = await User.findById(decoded.userId).select('-password -passwordHistory');
        if (user && user.isActive) {
          req.user = user;
          req.token = token;
          req.tokenData = decoded;
        }
      }
    } catch (err) {
      // Ignore token errors for optional auth
    }

    next();
  } catch (error) {
    next();
  }
};

/**
 * Role-based Access Control
 * Restricts access to specific roles
 * @param  {...string} allowedRoles - Roles allowed to access
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(`Access denied. Required roles: ${allowedRoles.join(', ')}`)
      );
    }

    next();
  };
};

/**
 * Minimum Role Level Access
 * Allows access to users with role level >= specified minimum
 * @param {string} minRole - Minimum role required
 */
const authorizeMinRole = (minRole) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    const userLevel = ROLE_HIERARCHY[req.user.role] || 0;
    const requiredLevel = ROLE_HIERARCHY[minRole] || 0;

    if (userLevel < requiredLevel) {
      return next(ApiError.forbidden('Insufficient permissions'));
    }

    next();
  };
};

/**
 * Check if user has 2FA enabled and verified for this session
 * For staff members who require 2FA
 */
const require2FA = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    // Students don't need 2FA
    if (req.user.role === ROLES.STUDENT) {
      return next();
    }

    // Staff must have 2FA enabled
    if (!req.user.twoFactorEnabled) {
      return next(ApiError.forbidden('Two-factor authentication must be enabled'));
    }

    // Check if 2FA was verified in this session
    if (!req.tokenData.twoFactorVerified) {
      return next(ApiError.forbidden('Two-factor verification required'));
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Branch-level Access Control
 * Ensures user can only access resources from their branch
 */
const branchAccess = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    // Super admin can access all branches
    if (req.user.role === ROLES.SUPER_ADMIN) {
      return next();
    }

    const branchId = req.params.branchId || req.body.branch || req.query.branch;

    if (branchId && req.user.branch) {
      if (branchId.toString() !== req.user.branch.toString()) {
        return next(ApiError.forbidden('Access denied to this branch'));
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Self or Admin Access
 * Allows access if user is accessing their own resource or is admin
 */
const selfOrAdmin = (userIdParam = 'id') => {
  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }

    const targetUserId = req.params[userIdParam];
    const isOwnResource = targetUserId === req.user._id.toString();
    const isAdmin = [ROLES.BRANCH_ADMIN, ROLES.SUPER_ADMIN].includes(req.user.role);

    if (!isOwnResource && !isAdmin) {
      return next(ApiError.forbidden('Access denied'));
    }

    next();
  };
};

/**
 * Staff Only Middleware
 * Blocks students from accessing
 */
const staffOnly = (req, res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required'));
  }

  if (req.user.role === ROLES.STUDENT) {
    return next(ApiError.forbidden('Staff access only'));
  }

  next();
};

/**
 * Students Only Middleware
 */
const studentsOnly = (req, res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required'));
  }

  if (req.user.role !== ROLES.STUDENT) {
    return next(ApiError.forbidden('Student access only'));
  }

  next();
};

module.exports = {
  authenticate,
  optionalAuth,
  authorize,
  authorizeMinRole,
  require2FA,
  branchAccess,
  selfOrAdmin,
  staffOnly,
  studentsOnly,
  // Convenience exports for common role combinations
  adminOnly: authorize(ROLES.SUPER_ADMIN),
  branchAdminOrAbove: authorize(ROLES.BRANCH_ADMIN, ROLES.SUPER_ADMIN),
  accountsOrAbove: authorize(ROLES.ACCOUNTS, ROLES.BRANCH_ADMIN, ROLES.SUPER_ADMIN),
  teacherOrAbove: authorize(ROLES.TEACHER, ROLES.ACCOUNTS, ROLES.BRANCH_ADMIN, ROLES.SUPER_ADMIN),
};