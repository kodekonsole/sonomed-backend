/**
 * User Routes
 * Routes for user management
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  adminOnly,
  branchAdminOrAbove,
  selfOrAdmin,
} = require('../middleware/auth.middleware');

const { apiLimiter } = require('../middleware/rateLimiter.middleware');

const {
  createUserValidation,
  updateUserValidation,
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const userService = require('../services/user.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   GET /api/users
 * @desc    Get all users with filters
 * @access  Branch Admin+
 */
router.get(
  '/',
  authenticate,
  branchAdminOrAbove,
  paginationQuery,
  
  catchAsync(async (req, res) => {
    const { page, limit, sort, role, branch, batch, isActive, search } = req.query;

    // Branch admins can only see their branch users
    const filters = { role, batch, isActive, search };
    if (req.user.role === 'branch_admin') {
      filters.branch = req.user.branch;
    } else if (branch) {
      filters.branch = branch;
    }

    const result = await userService.getUsers(filters, { page, limit, sort });

    res.json({
      success: true,
      data: result.users,
      pagination: result.pagination,
    });
  })
);

/**
 * @route   GET /api/users/stats
 * @desc    Get user statistics
 * @access  Branch Admin+
 */
router.get(
  '/stats',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
    const stats = await userService.getUserStats(branchId);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/users/search
 * @desc    Search users
 * @access  Teacher+
 */
router.get(
  '/search',
  authenticate,
  authorize('super_admin', 'branch_admin', 'accounts', 'teacher'),
  catchAsync(async (req, res) => {
    const { q, role, limit } = req.query;

    if (!q || q.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Search term must be at least 2 characters',
      });
    }

    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
    const users = await userService.searchUsers(q, { role, branch: branchId, limit });

    res.json({
      success: true,
      data: users,
    });
  })
);

/**
 * @route   GET /api/users/teachers
 * @desc    Get all teachers
 * @access  Branch Admin+
 */
router.get(
  '/teachers',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
    const teachers = await userService.getTeachersByBranch(branchId);

    res.json({
      success: true,
      data: teachers,
    });
  })
);

/**
 * @route   GET /api/users/by-role/:role
 * @desc    Get users by role
 * @access  Branch Admin+
 */
router.get(
  '/by-role/:role',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const { role } = req.params;
    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
    const users = await userService.getUsersByRole(role, branchId);

    res.json({
      success: true,
      data: users,
    });
  })
);

/**
 * @route   GET /api/users/:id
 * @desc    Get user by ID
 * @access  Self or Admin
 */
router.get(
  '/:id',
  authenticate,
  mongoIdParam('id'),
    
  selfOrAdmin('id'),
  catchAsync(async (req, res) => {
    const user = await userService.getUserById(req.params.id);

    res.json({
      success: true,
      data: user,
    });
  })
);

/**
 * @route   POST /api/users
 * @desc    Create new user
 * @access  Admin only
 */
router.post(
  '/',
  authenticate,
  adminOnly,
  apiLimiter,
  createUserValidation,
    
  auditAction('user_created'),
  catchAsync(async (req, res) => {
    const user = await userService.createUser(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: user,
    });
  })
);

/**
 * @route   PUT /api/users/:id
 * @desc    Update user
 * @access  Self or Admin
 */
router.put(
  '/:id',
  authenticate,
  mongoIdParam('id'),
  updateUserValidation,
    
  selfOrAdmin('id'),
  auditAction('user_updated'),
  catchAsync(async (req, res) => {
    const user = await userService.updateUser(req.params.id, req.body, req.user.id);

    res.json({
      success: true,
      message: 'User updated successfully',
      data: user,
    });
  })
);

/**
 * @route   DELETE /api/users/:id
 * @desc    Deactivate user (soft delete)
 * @access  Admin only
 */
router.delete(
  '/:id',
  authenticate,
  adminOnly,
  mongoIdParam('id'),
    
  auditAction('user_deactivated'),
  catchAsync(async (req, res) => {
    await userService.deleteUser(req.params.id);

    res.json({
      success: true,
      message: 'User deactivated successfully',
    });
  })
);

/**
 * @route   POST /api/users/:id/activate
 * @desc    Activate user
 * @access  Admin only
 */
router.post(
  '/:id/activate',
  authenticate,
  adminOnly,
  mongoIdParam('id'),
    
  auditAction('user_activated'),
  catchAsync(async (req, res) => {
    const user = await userService.activateUser(req.params.id);

    res.json({
      success: true,
      message: 'User activated successfully',
      data: user,
    });
  })
);

/**
 * @route   POST /api/users/:id/unlock
 * @desc    Unlock user account
 * @access  Admin only
 */
router.post(
  '/:id/unlock',
  authenticate,
  adminOnly,
  mongoIdParam('id'),
    
  auditAction('account_unlocked'),
  catchAsync(async (req, res) => {
    const user = await userService.unlockAccount(req.params.id);

    res.json({
      success: true,
      message: 'Account unlocked successfully',
      data: user,
    });
  })
);

/**
 * @route   PATCH /api/users/:id/role
 * @desc    Update user role
 * @access  Super Admin only
 */
router.patch(
  '/:id/role',
  authenticate,
  authorize('super_admin'),
  mongoIdParam('id'),
    
  auditAction('role_changed'),
  catchAsync(async (req, res) => {
    const { role } = req.body;

    if (!role) {
      return res.status(400).json({
        success: false,
        message: 'Role is required',
      });
    }

    const user = await userService.updateUserRole(req.params.id, role);

    res.json({
      success: true,
      message: 'User role updated successfully',
      data: user,
    });
  })
);

/**
 * @route   PATCH /api/users/:id/branch
 * @desc    Update user branch
 * @access  Super Admin only
 */
router.patch(
  '/:id/branch',
  authenticate,
  authorize('super_admin'),
  mongoIdParam('id'),
    
  auditAction('branch_changed'),
  catchAsync(async (req, res) => {
    const { branch } = req.body;

    if (!branch) {
      return res.status(400).json({
        success: false,
        message: 'Branch is required',
      });
    }

    const user = await userService.updateUserBranch(req.params.id, branch);

    res.json({
      success: true,
      message: 'User branch updated successfully',
      data: user,
    });
  })
);

/**
 * @route   POST /api/users/:id/fcm-token
 * @desc    Add FCM token for push notifications
 * @access  Self only
 */
router.post(
  '/:id/fcm-token',
  authenticate,
  mongoIdParam('id'),
    
  catchAsync(async (req, res) => {
    if (req.params.id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own FCM token',
      });
    }

    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'FCM token is required',
      });
    }

    await userService.addFcmToken(req.params.id, token);

    res.json({
      success: true,
      message: 'FCM token added successfully',
    });
  })
);

/**
 * @route   DELETE /api/users/:id/fcm-token
 * @desc    Remove FCM token
 * @access  Self only
 */
router.delete(
  '/:id/fcm-token',
  authenticate,
  mongoIdParam('id'),
    
  catchAsync(async (req, res) => {
    if (req.params.id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You can only remove your own FCM token',
      });
    }

    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'FCM token is required',
      });
    }

    await userService.removeFcmToken(req.params.id, token);

    res.json({
      success: true,
      message: 'FCM token removed successfully',
    });
  })
);

module.exports = router;