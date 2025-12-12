/**
 * Authentication Controller
 * Handles login, logout, registration, password reset, and 2FA
 */

const { User } = require('../models');
const { authService, emailService } = require('../services');
const {
  logLoginSuccess,
  logLoginFailure,
  logAccountLocked,
  logPasswordChange,
  log2FASetup,
  log2FAVerified,
  logLogout,
} = require('../middleware/audit.middleware');
const ApiError = require('../utils/ApiError');
const { success } = require('../utils/responseHandler');
const { ROLES, AUTH_PROVIDERS } = require('../config/constants');

/**
 * @desc    Login with email and password
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Find user with password
    const user = await User.findByEmailWithPassword(email);

    if (!user) {
      await logLoginFailure(req, email, 'User not found');
      throw ApiError.unauthorized('Invalid email or password');
    }

    // Check if account is locked
    if (user.isLocked) {
      await logLoginFailure(req, email, 'Account locked');
      throw ApiError.forbidden('Account is locked. Please try again later.');
    }

    // Check if user is active
    if (!user.isActive) {
      await logLoginFailure(req, email, 'Account inactive');
      throw ApiError.forbidden('Account is deactivated. Please contact support.');
    }

    // Students should use Google OAuth
    if (user.role === ROLES.STUDENT && user.authProvider === AUTH_PROVIDERS.GOOGLE) {
      throw ApiError.badRequest('Please use Google Sign-In to login');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      await user.incrementLoginAttempts();
      
      // Check if account is now locked
      const updatedUser = await User.findById(user._id);
      if (updatedUser.isLocked) {
        await logAccountLocked(req, updatedUser);
        await emailService.sendAccountLockedEmail(updatedUser, updatedUser.lockUntil);
      }

      await logLoginFailure(req, email, 'Invalid password');
      throw ApiError.unauthorized('Invalid email or password');
    }

    // Reset failed login attempts
    await user.resetLoginAttempts();

    // Check if 2FA is required
    if (user.twoFactorEnabled) {
      // Generate temporary token for 2FA verification
      const tempToken = authService.generateAccessToken(user, {
        twoFactorVerified: false,
        sessionId: null,
      });

      return success(res, {
        message: 'Two-factor authentication required',
        data: {
          requires2FA: true,
          tempToken,
        },
      });
    }

    // Generate tokens
    const tokens = await authService.generateTokenPair(user, {
      deviceInfo: {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      },
      twoFactorVerified: true,
    });

    // Update last login
    await user.updateLastLogin();

    // Log success
    await logLoginSuccess(req, user);

    success(res, {
      message: 'Login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          branch: user.branch,
          profilePicture: user.profilePicture,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Verify 2FA code
 * @route   POST /api/auth/2fa/verify
 * @access  Public (requires temp token)
 */
const verify2FA = async (req, res, next) => {
  try {
    const { code, tempToken } = req.body;

    // Verify temp token
    let decoded;
    try {
      decoded = require('jsonwebtoken').verify(tempToken, process.env.JWT_SECRET);
    } catch (error) {
      throw ApiError.invalidToken();
    }

    if (decoded.twoFactorVerified) {
      throw ApiError.badRequest('Already verified');
    }

    // Get user with 2FA secret
    const user = await User.findById(decoded.userId).select('+twoFactorSecret +twoFactorBackupCodes');

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    // Verify 2FA code
    const result = await authService.verify2FAForLogin(user, code);

    if (!result.valid) {
      await logLoginFailure(req, user.email, 'Invalid 2FA code');
      throw ApiError.unauthorized('Invalid verification code');
    }

    // Generate tokens
    const tokens = await authService.generateTokenPair(user, {
      deviceInfo: {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      },
      twoFactorVerified: true,
    });

    // Update last login
    await user.updateLastLogin();

    // Log success
    await log2FAVerified(req, user);
    await logLoginSuccess(req, user);

    success(res, {
      message: result.usedBackupCode 
        ? `Login successful. You have ${result.remainingBackupCodes} backup codes remaining.`
        : 'Login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          branch: user.branch,
          profilePicture: user.profilePicture,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout
 * @route   POST /api/auth/logout
 * @access  Private
 */
const logout = async (req, res, next) => {
  try {
    // Blacklist current access token
    await authService.blacklistAccessToken(req.token);

    // Revoke refresh token if provided
    if (req.body.refreshToken) {
      try {
        const decoded = require('jsonwebtoken').decode(req.body.refreshToken);
        if (decoded && decoded.tokenId) {
          await authService.revokeRefreshToken(decoded.userId, decoded.tokenId);
        }
      } catch (error) {
        // Ignore errors revoking refresh token
      }
    }

    // Log logout
    await logLogout(req, req.user);

    success(res, {
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Logout from all devices
 * @route   POST /api/auth/logout-all
 * @access  Private
 */
const logoutAll = async (req, res, next) => {
  try {
    // Revoke all sessions
    await authService.revokeAllUserSessions(req.user._id.toString());

    // Blacklist current token
    await authService.blacklistAccessToken(req.token);

    success(res, {
      message: 'Logged out from all devices',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Refresh access token
 * @route   POST /api/auth/refresh
 * @access  Public
 */
const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken: token } = req.body;

    if (!token) {
      throw ApiError.badRequest('Refresh token required');
    }

    const result = await authService.refreshTokens(token, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    success(res, {
      message: 'Token refreshed successfully',
      data: {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Register staff user (admin only)
 * @route   POST /api/auth/register
 * @access  Private (Admin)
 */
const registerStaff = async (req, res, next) => {
  try {
    const { name, email, password, role, phone, branch } = req.body;

    // Check if email exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      throw ApiError.conflict('Email already registered');
    }

    // Validate password
    const passwordValidation = authService.validatePasswordStrength(password);
    if (!passwordValidation.valid) {
      throw ApiError.badRequest(passwordValidation.errors.join(', '));
    }

    // Create user
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role,
      phone,
      branch,
      authProvider: AUTH_PROVIDERS.LOCAL,
      isActive: true,
    });

    // Send welcome email
    const portalUrl = getPortalUrl(role);
    await emailService.sendWelcomeEmail(user, portalUrl);

    success(res, {
      message: 'User registered successfully',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    }, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Change password
 * @route   POST /api/auth/change-password
 * @access  Private
 */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Get user with password
    const user = await User.findById(req.user._id).select('+password +passwordHistory');

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    // Verify current password
    const isValid = await user.comparePassword(currentPassword);
    if (!isValid) {
      throw ApiError.unauthorized('Current password is incorrect');
    }

    // Check password reuse
    const isReused = await user.isPasswordReused(newPassword);
    if (isReused) {
      throw ApiError.badRequest('Cannot reuse a recent password');
    }

    // Validate new password
    const passwordValidation = authService.validatePasswordStrength(newPassword);
    if (!passwordValidation.valid) {
      throw ApiError.badRequest(passwordValidation.errors.join(', '));
    }

    // Update password
    user.password = newPassword;
    await user.save();

    // Revoke all other sessions
    await authService.revokeAllUserSessions(user._id.toString());

    // Log password change
    await logPasswordChange(req, user);

    // Send notification email
    await emailService.sendPasswordChangedEmail(user);

    success(res, {
      message: 'Password changed successfully. Please login again.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Forgot password - request reset
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const result = await authService.generatePasswordResetToken(email);

    // Always return success to prevent email enumeration
    if (result) {
      await emailService.sendPasswordResetEmail(result.user, result.resetToken);
    }

    success(res, {
      message: 'If an account exists with this email, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Reset password with token
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
const resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;

    // Validate password
    const passwordValidation = authService.validatePasswordStrength(password);
    if (!passwordValidation.valid) {
      throw ApiError.badRequest(passwordValidation.errors.join(', '));
    }

    const user = await authService.resetPassword(token, password);

    // Send notification
    await emailService.sendPasswordChangedEmail(user);

    success(res, {
      message: 'Password reset successfully. Please login with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Setup 2FA - get QR code
 * @route   POST /api/auth/2fa/setup
 * @access  Private (Staff only)
 */
const setup2FA = async (req, res, next) => {
  try {
    const user = req.user;

    // Check if already enabled
    if (user.twoFactorEnabled) {
      throw ApiError.badRequest('2FA is already enabled');
    }

    // Generate secret and QR code
    const setup = await authService.generate2FASecret(user);

    success(res, {
      message: 'Scan the QR code with your authenticator app',
      data: {
        qrCode: setup.qrCode,
        secret: setup.secret, // For manual entry
        backupCodes: setup.backupCodes, // Show once
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Enable 2FA
 * @route   POST /api/auth/2fa/enable
 * @access  Private (Staff only)
 */
const enable2FA = async (req, res, next) => {
  try {
    const { secret, code, backupCodes } = req.body;

    await authService.enable2FA(req.user._id, secret, code, backupCodes);

    // Log 2FA setup
    await log2FASetup(req, req.user);

    // Send notification
    await emailService.send2FAEnabledEmail(req.user);

    success(res, {
      message: 'Two-factor authentication enabled successfully',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Disable 2FA
 * @route   POST /api/auth/2fa/disable
 * @access  Private
 */
const disable2FA = async (req, res, next) => {
  try {
    const { code } = req.body;

    await authService.disable2FA(req.user._id, code);

    // Send notification
    await emailService.send2FADisabledEmail(req.user);

    success(res, {
      message: 'Two-factor authentication disabled',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Regenerate backup codes
 * @route   POST /api/auth/2fa/backup-codes
 * @access  Private
 */
const regenerateBackupCodes = async (req, res, next) => {
  try {
    const { code } = req.body;

    const newCodes = await authService.regenerateBackupCodes(req.user._id, code);

    success(res, {
      message: 'New backup codes generated. Save them securely.',
      data: {
        backupCodes: newCodes,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get current user profile
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('branch', 'name code')
      .populate('batch', 'name code course');

    success(res, {
      message: 'User profile retrieved',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Helper Functions ====================

/**
 * Get portal URL based on role
 */
const getPortalUrl = (role) => {
  switch (role) {
    case ROLES.STUDENT:
      return process.env.STUDENT_PORTAL_URL;
    case ROLES.TEACHER:
      return process.env.TEACHER_PORTAL_URL;
    case ROLES.ACCOUNTS:
      return process.env.ACCOUNTS_PORTAL_URL;
    case ROLES.BRANCH_ADMIN:
    case ROLES.SUPER_ADMIN:
      return process.env.ADMIN_PORTAL_URL;
    default:
      return process.env.STUDENT_PORTAL_URL;
  }
};

module.exports = {
  login,
  verify2FA,
  logout,
  logoutAll,
  refreshToken,
  registerStaff,
  changePassword,
  forgotPassword,
  resetPassword,
  setup2FA,
  enable2FA,
  disable2FA,
  regenerateBackupCodes,
  getMe,
};
