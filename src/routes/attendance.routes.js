/**
 * Attendance Routes
 * Routes for attendance management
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
  attendanceValidation,
  mongoIdParam,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const attendanceService = require('../services/attendance.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   POST /api/attendance/mark
 * @desc    Mark attendance for a batch
 * @access  Teacher+
 */
router.post(
  '/mark',
  authenticate,
  teacherOrAbove,
  attendanceValidation,
         
  auditAction('attendance_marked'),
  catchAsync(async (req, res) => {
    const { batch, date, attendance } = req.body;

    const results = await attendanceService.markBatchAttendance(
      { batch, date, attendance },
      req.user.id
    );

    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    res.json({
      success: true,
      message: `Attendance marked: ${successful} successful, ${failed} failed`,
      data: results,
    });
  })
);

/**
 * @route   GET /api/attendance/batch/:batchId
 * @desc    Get batch attendance for a date
 * @access  Teacher+
 */
router.get(
  '/batch/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
         
  catchAsync(async (req, res) => {
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        message: 'Date is required',
      });
    }

    const attendance = await attendanceService.getBatchAttendance(req.params.batchId, date);

    res.json({
      success: true,
      data: attendance,
    });
  })
);

/**
 * @route   GET /api/attendance/student/:studentId
 * @desc    Get student attendance history
 * @access  Teacher+ or Self
 */
router.get(
  '/student/:studentId',
  authenticate,
  mongoIdParam('studentId'),
         
  catchAsync(async (req, res) => {
    // Students can only view their own attendance
    if (req.user.role === 'student' && req.params.studentId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const { startDate, endDate, batchId } = req.query;
    const attendance = await attendanceService.getStudentAttendance(req.params.studentId, {
      startDate,
      endDate,
      batchId,
    });

    res.json({
      success: true,
      data: attendance,
    });
  })
);

/**
 * @route   GET /api/attendance/student/:studentId/stats
 * @desc    Get student attendance statistics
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

    const { batchId } = req.query;

    if (!batchId) {
      return res.status(400).json({
        success: false,
        message: 'Batch ID is required',
      });
    }

    const stats = await attendanceService.getStudentStats(req.params.studentId, batchId);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/attendance/my-attendance
 * @desc    Get current student's attendance
 * @access  Student only
 */
router.get(
  '/my-attendance',
  authenticate,
  studentsOnly,
  catchAsync(async (req, res) => {
    const { startDate, endDate } = req.query;
    const attendance = await attendanceService.getStudentAttendance(req.user.id, {
      startDate,
      endDate,
      batchId: req.user.batch,
    });

    res.json({
      success: true,
      data: attendance,
    });
  })
);

/**
 * @route   GET /api/attendance/my-stats
 * @desc    Get current student's attendance stats
 * @access  Student only
 */
router.get(
  '/my-stats',
  authenticate,
  studentsOnly,
  catchAsync(async (req, res) => {
    const stats = await attendanceService.getStudentStats(req.user.id, req.user.batch);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/attendance/monthly-chart
 * @desc    Get monthly attendance chart data
 * @access  Teacher+ or Self
 */
router.get(
  '/monthly-chart/:studentId',
  authenticate,
  mongoIdParam('studentId'),
         
  catchAsync(async (req, res) => {
    // Students can only view their own data
    if (req.user.role === 'student' && req.params.studentId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    const { batchId, year, month } = req.query;

    if (!batchId || !year || !month) {
      return res.status(400).json({
        success: false,
        message: 'Batch ID, year, and month are required',
      });
    }

    const chartData = await attendanceService.getMonthlyChartData(
      req.params.studentId,
      batchId,
      parseInt(year),
      parseInt(month)
    );

    res.json({
      success: true,
      data: chartData,
    });
  })
);

/**
 * @route   GET /api/attendance/today-overview
 * @desc    Get today's attendance overview
 * @access  Branch Admin+
 */
router.get(
  '/today-overview',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
    const overview = await attendanceService.getTodayOverview(branchId);

    res.json({
      success: true,
      data: overview,
    });
  })
);

/**
 * @route   GET /api/attendance/low-attendance/:batchId
 * @desc    Get students with low attendance
 * @access  Teacher+
 */
router.get(
  '/low-attendance/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
         
  catchAsync(async (req, res) => {
    const { threshold } = req.query;
    const students = await attendanceService.getLowAttendanceStudents(
      req.params.batchId,
      threshold ? parseInt(threshold) : 75
    );

    res.json({
      success: true,
      data: students,
    });
  })
);

/**
 * @route   GET /api/attendance/report/:batchId
 * @desc    Get attendance report for date range
 * @access  Branch Admin+
 */
router.get(
  '/report/:batchId',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('batchId'),
         
  catchAsync(async (req, res) => {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required',
      });
    }

    const report = await attendanceService.getAttendanceReport(
      req.params.batchId,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: report,
    });
  })
);

/**
 * @route   GET /api/attendance/branch-summary/:branchId
 * @desc    Get branch attendance summary
 * @access  Branch Admin+
 */
router.get(
  '/branch-summary/:branchId',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('branchId'),
         
  catchAsync(async (req, res) => {
    // Branch admins can only view their own branch
    if (req.user.role === 'branch_admin' && req.params.branchId !== req.user.branch?.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this branch',
      });
    }

    const { date } = req.query;
    const summary = await attendanceService.getBranchAttendanceSummary(
      req.params.branchId,
      date || new Date()
    );

    res.json({
      success: true,
      data: summary,
    });
  })
);

/**
 * @route   PUT /api/attendance/:id
 * @desc    Update single attendance record
 * @access  Teacher+
 */
router.put(
  '/:id',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
         
  auditAction('attendance_updated'),
  catchAsync(async (req, res) => {
    const { status, remarks } = req.body;

    const attendance = await attendanceService.updateAttendance(
      req.params.id,
      { status, remarks },
      req.user.id
    );

    res.json({
      success: true,
      message: 'Attendance updated successfully',
      data: attendance,
    });
  })
);

/**
 * @route   DELETE /api/attendance/:id
 * @desc    Delete attendance record
 * @access  Branch Admin+
 */
router.delete(
  '/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
         
  auditAction('attendance_deleted'),
  catchAsync(async (req, res) => {
    await attendanceService.deleteAttendance(req.params.id);

    res.json({
      success: true,
      message: 'Attendance record deleted',
    });
  })
);

module.exports = router;