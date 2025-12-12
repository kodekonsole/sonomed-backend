/**
 * Leave Routes
 * Routes for leave request management
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  branchAdminOrAbove,
  teacherOrAbove,
  studentsOnly,
} = require('../middleware/auth.middleware');

const { apiLimiter } = require('../middleware/rateLimiter.middleware');

const {
  leaveRequestValidation,
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const leaveService = require('../services/leave.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   GET /api/leaves
 * @desc    Get all leave requests with filters
 * @access  Teacher+
 */
router.get(
  '/',
  authenticate,
  teacherOrAbove,
  paginationQuery,
        
  catchAsync(async (req, res) => {
    const { page, limit, sort, student, batch, branch, status, type, startDate, endDate } = req.query;

    // Branch-level filtering
    const filters = { student, batch, status, type, startDate, endDate };
    if (req.user.role !== 'super_admin') {
      filters.branch = req.user.branch;
    } else if (branch) {
      filters.branch = branch;
    }

    const result = await leaveService.getLeaveRequests(filters, { page, limit, sort });

    res.json({
      success: true,
      data: result.leaves,
      pagination: result.pagination,
    });
  })
);

/**
 * @route   GET /api/leaves/pending
 * @desc    Get pending leave requests
 * @access  Teacher+
 */
router.get(
  '/pending',
  authenticate,
  teacherOrAbove,
  catchAsync(async (req, res) => {
    const { batchId } = req.query;

    let leaves;
    if (batchId) {
      leaves = await leaveService.getPendingByBatch(batchId);
    } else if (req.user.role !== 'super_admin') {
      leaves = await leaveService.getPendingByBranch(req.user.branch);
    } else {
      const result = await leaveService.getLeaveRequests({ status: 'pending' }, { limit: 50 });
      leaves = result.leaves;
    }

    res.json({
      success: true,
      data: leaves,
    });
  })
);

/**
 * @route   GET /api/leaves/my-leaves
 * @desc    Get current student's leave requests
 * @access  Student only
 */
router.get(
  '/my-leaves',
  authenticate,
  studentsOnly,
  catchAsync(async (req, res) => {
    const { status, limit } = req.query;
    const leaves = await leaveService.getStudentLeaves(req.user.id, { status, limit });

    res.json({
      success: true,
      data: leaves,
    });
  })
);

/**
 * @route   GET /api/leaves/my-stats
 * @desc    Get current student's leave statistics
 * @access  Student only
 */
router.get(
  '/my-stats',
  authenticate,
  studentsOnly,
  catchAsync(async (req, res) => {
    const stats = await leaveService.getStudentLeaveStats(req.user.id);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/leaves/upcoming/:batchId
 * @desc    Get upcoming approved leaves for a batch
 * @access  Teacher+
 */
router.get(
  '/upcoming/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
        
  catchAsync(async (req, res) => {
    const leaves = await leaveService.getUpcomingLeaves(req.params.batchId);

    res.json({
      success: true,
      data: leaves,
    });
  })
);

/**
 * @route   GET /api/leaves/calendar/:batchId
 * @desc    Get leave calendar for a batch
 * @access  Teacher+
 */
router.get(
  '/calendar/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
        
  catchAsync(async (req, res) => {
    const { year, month } = req.query;

    if (!year || !month) {
      return res.status(400).json({
        success: false,
        message: 'Year and month are required',
      });
    }

    const calendar = await leaveService.getLeaveCalendar(
      req.params.batchId,
      parseInt(year),
      parseInt(month)
    );

    res.json({
      success: true,
      data: calendar,
    });
  })
);

/**
 * @route   GET /api/leaves/in-range/:batchId
 * @desc    Get leaves in date range
 * @access  Teacher+
 */
router.get(
  '/in-range/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
        
  catchAsync(async (req, res) => {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required',
      });
    }

    const leaves = await leaveService.getLeavesInRange(req.params.batchId, startDate, endDate);

    res.json({
      success: true,
      data: leaves,
    });
  })
);

/**
 * @route   GET /api/leaves/type-stats
 * @desc    Get leave type statistics
 * @access  Branch Admin+
 */
router.get(
  '/type-stats',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const { startDate, endDate } = req.query;
    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required',
      });
    }

    const stats = await leaveService.getTypeStats(branchId, startDate, endDate);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/leaves/student/:studentId
 * @desc    Get student's leave requests
 * @access  Teacher+ or Self
 */
router.get(
  '/student/:studentId',
  authenticate,
  mongoIdParam('studentId'),
        
  catchAsync(async (req, res) => {
    // Students can only view their own leaves
    if (req.user.role === 'student' && req.params.studentId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const { status, limit } = req.query;
    const leaves = await leaveService.getStudentLeaves(req.params.studentId, { status, limit });

    res.json({
      success: true,
      data: leaves,
    });
  })
);

/**
 * @route   GET /api/leaves/student/:studentId/stats
 * @desc    Get student's leave statistics
 * @access  Teacher+ or Self
 */
router.get(
  '/student/:studentId/stats',
  authenticate,
  mongoIdParam('studentId'),
        
  catchAsync(async (req, res) => {
    // Students can only view their own stats
    if (req.user.role === 'student' && req.params.studentId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const stats = await leaveService.getStudentLeaveStats(req.params.studentId);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/leaves/:id
 * @desc    Get leave request by ID
 * @access  Teacher+ or Own student
 */
router.get(
  '/:id',
  authenticate,
  mongoIdParam('id'),
        
  catchAsync(async (req, res) => {
    const leave = await leaveService.getLeaveById(req.params.id);

    // Students can only view their own leaves
    if (req.user.role === 'student' && leave.student._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    res.json({
      success: true,
      data: leave,
    });
  })
);

/**
 * @route   POST /api/leaves
 * @desc    Create leave request
 * @access  Student only
 */
router.post(
  '/',
  authenticate,
  studentsOnly,
  apiLimiter,
  leaveRequestValidation,
        
  auditAction('leave_requested'),
  catchAsync(async (req, res) => {
    const leave = await leaveService.createLeaveRequest(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'Leave request submitted successfully',
      data: leave,
    });
  })
);

/**
 * @route   POST /api/leaves/:id/approve
 * @desc    Approve leave request
 * @access  Teacher+
 */
router.post(
  '/:id/approve',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
        
  auditAction('leave_approved'),
  catchAsync(async (req, res) => {
    const { remarks } = req.body;
    const leave = await leaveService.approveLeave(req.params.id, req.user.id, remarks);

    res.json({
      success: true,
      message: 'Leave request approved',
      data: leave,
    });
  })
);

/**
 * @route   POST /api/leaves/:id/reject
 * @desc    Reject leave request
 * @access  Teacher+
 */
router.post(
  '/:id/reject',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
        
  auditAction('leave_rejected'),
  catchAsync(async (req, res) => {
    const { remarks } = req.body;
    const leave = await leaveService.rejectLeave(req.params.id, req.user.id, remarks);

    res.json({
      success: true,
      message: 'Leave request rejected',
      data: leave,
    });
  })
);

/**
 * @route   DELETE /api/leaves/:id
 * @desc    Cancel leave request
 * @access  Student (own) or Branch Admin+
 */
router.delete(
  '/:id',
  authenticate,
  mongoIdParam('id'),
        
  auditAction('leave_cancelled'),
  catchAsync(async (req, res) => {
    const leave = await leaveService.getLeaveById(req.params.id);

    // Check permissions
    if (req.user.role === 'student') {
      await leaveService.cancelLeave(req.params.id, req.user.id);
    } else if (['super_admin', 'branch_admin'].includes(req.user.role)) {
      await leaveService.cancelLeave(req.params.id, leave.student._id.toString());
    } else {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    res.json({
      success: true,
      message: 'Leave request cancelled',
    });
  })
);

/**
 * @route   POST /api/leaves/bulk-approve
 * @desc    Bulk approve leave requests
 * @access  Branch Admin+
 */
router.post(
  '/bulk-approve',
  authenticate,
  branchAdminOrAbove,
  auditAction('leaves_bulk_approved'),
  catchAsync(async (req, res) => {
    const { leaveIds, remarks } = req.body;

    if (!leaveIds || !Array.isArray(leaveIds) || leaveIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Leave IDs array is required',
      });
    }

    const results = await leaveService.bulkApproveLeaves(leaveIds, req.user.id, remarks);

    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    res.json({
      success: true,
      message: `Bulk approve: ${successful} successful, ${failed} failed`,
      data: results,
    });
  })
);

module.exports = router;