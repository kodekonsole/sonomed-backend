/**
 * Branch Routes
 * Routes for branch management
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  adminOnly,
  branchAdminOrAbove,
} = require('../middleware/auth.middleware');

const { apiLimiter } = require('../middleware/rateLimiter.middleware');

const {
  branchValidation,
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const branchService = require('../services/branch.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   GET /api/branches
 * @desc    Get all branches with filters
 * @access  Branch Admin+
 */
router.get(
  '/',
  authenticate,
  branchAdminOrAbove,
  paginationQuery,
      
  catchAsync(async (req, res) => {
    const { page, limit, sort, isActive, search, city } = req.query;

    const result = await branchService.getBranches(
      { isActive, search, city },
      { page, limit, sort }
    );

    res.json({
      success: true,
      data: result.branches,
      pagination: result.pagination,
    });
  })
);

/**
 * @route   GET /api/branches/active
 * @desc    Get all active branches (dropdown)
 * @access  Authenticated
 */
router.get(
  '/active',
  authenticate,
  catchAsync(async (req, res) => {
    const branches = await branchService.getActiveBranches();

    res.json({
      success: true,
      data: branches,
    });
  })
);

/**
 * @route   GET /api/branches/stats
 * @desc    Get all branch statistics
 * @access  Super Admin
 */
router.get(
  '/stats',
  authenticate,
  authorize('super_admin'),
  catchAsync(async (req, res) => {
    const stats = await branchService.getAllBranchStats();

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/branches/:id
 * @desc    Get branch by ID
 * @access  Branch Admin+
 */
router.get(
  '/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  catchAsync(async (req, res) => {
    // Branch admins can only view their own branch
    if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this branch',
      });
    }

    const branch = await branchService.getBranchById(req.params.id);

    res.json({
      success: true,
      data: branch,
    });
  })
);

/**
 * @route   GET /api/branches/:id/stats
 * @desc    Get branch with statistics
 * @access  Branch Admin+
 */
router.get(
  '/:id/stats',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  catchAsync(async (req, res) => {
    // Branch admins can only view their own branch
    if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this branch',
      });
    }

    const branch = await branchService.getBranchWithStats(req.params.id);

    res.json({
      success: true,
      data: branch,
    });
  })
);

/**
 * @route   GET /api/branches/:id/staff
 * @desc    Get branch staff members
 * @access  Branch Admin+
 */
router.get(
  '/:id/staff',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  catchAsync(async (req, res) => {
    // Branch admins can only view their own branch
    if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this branch',
      });
    }

    const staff = await branchService.getBranchStaff(req.params.id);

    res.json({
      success: true,
      data: staff,
    });
  })
);

/**
 * @route   GET /api/branches/:id/students-by-batch
 * @desc    Get branch students count by batch
 * @access  Branch Admin+
 */
router.get(
  '/:id/students-by-batch',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  catchAsync(async (req, res) => {
    // Branch admins can only view their own branch
    if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this branch',
      });
    }

    const data = await branchService.getBranchStudentsByBatch(req.params.id);

    res.json({
      success: true,
      data,
    });
  })
);

/**
 * @route   POST /api/branches
 * @desc    Create new branch
 * @access  Super Admin only
 */
router.post(
  '/',
  authenticate,
  authorize('super_admin'),
  apiLimiter,
  branchValidation,
      
  auditAction('branch_created'),
  catchAsync(async (req, res) => {
    const branch = await branchService.createBranch(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'Branch created successfully',
      data: branch,
    });
  })
);

/**
 * @route   PUT /api/branches/:id
 * @desc    Update branch
 * @access  Super Admin or own Branch Admin
 */
router.put(
  '/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
  branchValidation,
      
  auditAction('branch_updated'),
  catchAsync(async (req, res) => {
    // Branch admins can only update their own branch
    if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this branch',
      });
    }

    // Branch admins cannot update certain fields
    if (req.user.role === 'branch_admin') {
      delete req.body.code;
      delete req.body.isActive;
    }

    const branch = await branchService.updateBranch(req.params.id, req.body);

    res.json({
      success: true,
      message: 'Branch updated successfully',
      data: branch,
    });
  })
);

/**
 * @route   DELETE /api/branches/:id
 * @desc    Deactivate branch (soft delete)
 * @access  Super Admin only
 */
router.delete(
  '/:id',
  authenticate,
  authorize('super_admin'),
  mongoIdParam('id'),
      
  auditAction('branch_deactivated'),
  catchAsync(async (req, res) => {
    await branchService.deleteBranch(req.params.id);

    res.json({
      success: true,
      message: 'Branch deactivated successfully',
    });
  })
);

/**
 * @route   POST /api/branches/:id/activate
 * @desc    Activate branch
 * @access  Super Admin only
 */
router.post(
  '/:id/activate',
  authenticate,
  authorize('super_admin'),
  mongoIdParam('id'),
      
  auditAction('branch_activated'),
  catchAsync(async (req, res) => {
    const branch = await branchService.activateBranch(req.params.id);

    res.json({
      success: true,
      message: 'Branch activated successfully',
      data: branch,
    });
  })
);

module.exports = router;