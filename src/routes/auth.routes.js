/**
 * Authentication Routes
 * /api/auth
 */

const express = require('express');
const router = express.Router();

const { authController } = require('../controllers');
const {
  authenticate,
  staffOnly,
  adminOnly,
  loginLimiter,
  passwordResetLimiter,
  twoFactorLimiter,
  bruteForceProtection,
  loginValidation,
  registerValidation,
  changePasswordValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  verify2FAValidation,
} = require('../middleware');

// ==================== Public Routes ====================

/**
 * @route   POST /api/auth/login
 * @desc    Login with email and password
 * @access  Public
 */
router.post(
  '/login',
  loginLimiter,
  bruteForceProtection,
  loginValidation,
  authController.login
);

/**
 * @route   POST /api/auth/2fa/verify
 * @desc    Verify 2FA code during login
 * @access  Public (requires temp token)
 */
router.post(
  '/2fa/verify',
  twoFactorLimiter,
  verify2FAValidation,
  authController.verify2FA
);

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh', authController.refreshToken);

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset email
 * @access  Public
 */
router.post(
  '/forgot-password',
  passwordResetLimiter,
  forgotPasswordValidation,
  authController.forgotPassword
);

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post(
  '/reset-password',
  passwordResetLimiter,
  resetPasswordValidation,
  authController.resetPassword
);

// ==================== Protected Routes ====================

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', authenticate, authController.getMe);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout current session
 * @access  Private
 */
router.post('/logout', authenticate, authController.logout);

/**
 * @route   POST /api/auth/logout-all
 * @desc    Logout from all devices
 * @access  Private
 */
router.post('/logout-all', authenticate, authController.logoutAll);

/**
 * @route   POST /api/auth/change-password
 * @desc    Change password
 * @access  Private
 */
router.post(
  '/change-password',
  authenticate,
  changePasswordValidation,
  authController.changePassword
);

// ==================== Staff Only Routes ====================

/**
 * @route   POST /api/auth/2fa/setup
 * @desc    Setup 2FA - get QR code
 * @access  Private (Staff only)
 */
router.post('/2fa/setup', authenticate, staffOnly, authController.setup2FA);

/**
 * @route   POST /api/auth/2fa/enable
 * @desc    Enable 2FA
 * @access  Private (Staff only)
 */
router.post(
  '/2fa/enable',
  authenticate,
  staffOnly,
  verify2FAValidation,
  authController.enable2FA
);

/**
 * @route   POST /api/auth/2fa/disable
 * @desc    Disable 2FA
 * @access  Private
 */
router.post(
  '/2fa/disable',
  authenticate,
  verify2FAValidation,
  authController.disable2FA
);

/**
 * @route   POST /api/auth/2fa/backup-codes
 * @desc    Regenerate backup codes
 * @access  Private
 */
router.post(
  '/2fa/backup-codes',
  authenticate,
  verify2FAValidation,
  authController.regenerateBackupCodes
);

// ==================== Admin Only Routes ====================

/**
 * @route   POST /api/auth/register
 * @desc    Register new staff user
 * @access  Private (Admin only)
 */
router.post(
  '/register',
  authenticate,
  adminOnly,
  registerValidation,
  authController.registerStaff
);

module.exports = router;
