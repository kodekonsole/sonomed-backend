/**
 * Batch Routes
 * Routes for batch management
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  branchAdminOrAbove,
  teacherOrAbove,
} = require('../middleware/auth.middleware');

const { apiLimiter } = require('../middleware/rateLimiter.middleware');

const {
  batchValidation,
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const batchService = require('../services/batch.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   GET /api/batches
 * @desc    Get all batches with filters
 * @access  Teacher+
 */
router.get(
  '/',
  authenticate,
  teacherOrAbove,
  paginationQuery,
       
  catchAsync(async (req, res) => {
    const { page, limit, sort, branch, isActive, teacher, course, status, search } = req.query;

    // Branch-level filtering for non-super-admins
    const filters = { isActive, teacher, course, status, search };
    if (req.user.role !== 'super_admin') {
      filters.branch = req.user.branch;
    } else if (branch) {
      filters.branch = branch;
    }

    const result = await batchService.getBatches(filters, { page, limit, sort });

    res.json({
      success: true,
      data: result.batches,
      pagination: result.pagination,
    });
  })
);

/**
 * @route   GET /api/batches/current
 * @desc    Get current active batches
 * @access  Teacher+
 */
router.get(
  '/current',
  authenticate,
  teacherOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
    const batches = await batchService.getCurrentBatches(branchId);

    res.json({
      success: true,
      data: batches,
    });
  })
);

/**
 * @route   GET /api/batches/by-branch/:branchId
 * @desc    Get batches by branch
 * @access  Teacher+
 */
router.get(
  '/by-branch/:branchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('branchId'),
       
  catchAsync(async (req, res) => {
    const { activeOnly } = req.query;
    const batches = await batchService.getBatchesByBranch(
      req.params.branchId,
      activeOnly !== 'false'
    );

    res.json({
      success: true,
      data: batches,
    });
  })
);

/**
 * @route   GET /api/batches/by-teacher/:teacherId
 * @desc    Get batches by teacher
 * @access  Teacher+ or Self
 */
router.get(
  '/by-teacher/:teacherId',
  authenticate,
  mongoIdParam('teacherId'),
       
  catchAsync(async (req, res) => {
    // Teachers can only view their own batches
    if (req.user.role === 'teacher' && req.params.teacherId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const batches = await batchService.getBatchesByTeacher(req.params.teacherId);

    res.json({
      success: true,
      data: batches,
    });
  })
);

/**
 * @route   GET /api/batches/my-batches
 * @desc    Get batches for current teacher
 * @access  Teacher only
 */
router.get(
  '/my-batches',
  authenticate,
  authorize('teacher'),
  catchAsync(async (req, res) => {
    const batches = await batchService.getBatchesByTeacher(req.user.id);

    res.json({
      success: true,
      data: batches,
    });
  })
);

/**
 * @route   GET /api/batches/:id
 * @desc    Get batch by ID
 * @access  Teacher+
 */
router.get(
  '/:id',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
       
  catchAsync(async (req, res) => {
    const batch = await batchService.getBatchById(req.params.id);

    res.json({
      success: true,
      data: batch,
    });
  })
);

/**
 * @route   GET /api/batches/:id/stats
 * @desc    Get batch with statistics
 * @access  Teacher+
 */
router.get(
  '/:id/stats',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
       
  catchAsync(async (req, res) => {
    const batch = await batchService.getBatchWithStats(req.params.id);

    res.json({
      success: true,
      data: batch,
    });
  })
);

/**
 * @route   GET /api/batches/:id/schedule
 * @desc    Get batch schedule
 * @access  Authenticated
 */
router.get(
  '/:id/schedule',
  authenticate,
  mongoIdParam('id'),
       
  catchAsync(async (req, res) => {
    const schedule = await batchService.getBatchSchedule(req.params.id);

    res.json({
      success: true,
      data: schedule,
    });
  })
);

/**
 * @route   POST /api/batches
 * @desc    Create new batch
 * @access  Branch Admin+
 */
router.post(
  '/',
  authenticate,
  branchAdminOrAbove,
  apiLimiter,
  batchValidation,
       
  auditAction('batch_created'),
  catchAsync(async (req, res) => {
    // Branch admins can only create batches in their branch
    if (req.user.role === 'branch_admin') {
      req.body.branch = req.user.branch;
    }

    const batch = await batchService.createBatch(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'Batch created successfully',
      data: batch,
    });
  })
);

/**
 * @route   PUT /api/batches/:id
 * @desc    Update batch
 * @access  Branch Admin+
 */
router.put(
  '/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
  batchValidation,
       
  auditAction('batch_updated'),
  catchAsync(async (req, res) => {
    // Branch admins cannot change branch
    if (req.user.role === 'branch_admin') {
      delete req.body.branch;
    }

    const batch = await batchService.updateBatch(req.params.id, req.body);

    res.json({
      success: true,
      message: 'Batch updated successfully',
      data: batch,
    });
  })
);

/**
 * @route   PATCH /api/batches/:id/schedule
 * @desc    Update batch schedule
 * @access  Branch Admin+
 */
router.patch(
  '/:id/schedule',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
       
  auditAction('schedule_updated'),
  catchAsync(async (req, res) => {
    const { timing } = req.body;

    if (!timing) {
      return res.status(400).json({
        success: false,
        message: 'Timing data is required',
      });
    }

    const schedule = await batchService.updateBatchSchedule(req.params.id, timing);

    res.json({
      success: true,
      message: 'Schedule updated successfully',
      data: schedule,
    });
  })
);

/**
 * @route   DELETE /api/batches/:id
 * @desc    Deactivate batch (soft delete)
 * @access  Branch Admin+
 */
router.delete(
  '/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
       
  auditAction('batch_deactivated'),
  catchAsync(async (req, res) => {
    await batchService.deleteBatch(req.params.id);

    res.json({
      success: true,
      message: 'Batch deactivated successfully',
    });
  })
);

/**
 * @route   POST /api/batches/:id/activate
 * @desc    Activate batch
 * @access  Branch Admin+
 */
router.post(
  '/:id/activate',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
       
  auditAction('batch_activated'),
  catchAsync(async (req, res) => {
    const batch = await batchService.activateBatch(req.params.id);

    res.json({
      success: true,
      message: 'Batch activated successfully',
      data: batch,
    });
  })
);

/**
 * @route   POST /api/batches/:id/teachers/:teacherId
 * @desc    Add teacher to batch
 * @access  Branch Admin+
 */
router.post(
  '/:id/teachers/:teacherId',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
  mongoIdParam('teacherId'),
       
  auditAction('teacher_added_to_batch'),
  catchAsync(async (req, res) => {
    const batch = await batchService.addTeacher(req.params.id, req.params.teacherId);

    res.json({
      success: true,
      message: 'Teacher added to batch successfully',
      data: batch,
    });
  })
);

/**
 * @route   DELETE /api/batches/:id/teachers/:teacherId
 * @desc    Remove teacher from batch
 * @access  Branch Admin+
 */
router.delete(
  '/:id/teachers/:teacherId',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
  mongoIdParam('teacherId'),
       
  auditAction('teacher_removed_from_batch'),
  catchAsync(async (req, res) => {
    const batch = await batchService.removeTeacher(req.params.id, req.params.teacherId);

    res.json({
      success: true,
      message: 'Teacher removed from batch successfully',
      data: batch,
    });
  })
);

module.exports = router;