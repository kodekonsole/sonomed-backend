/**
 * Attendance Controller
 * Handles attendance management operations
 */

const attendanceService = require('../services/attendance.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Mark attendance for a batch
 * @route   POST /api/attendance/mark
 * @access  Teacher+
 */
const markBatchAttendance = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get batch attendance for a date
 * @route   GET /api/attendance/batch/:batchId
 * @access  Teacher+
 */
const getBatchAttendance = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get student attendance history
 * @route   GET /api/attendance/student/:studentId
 * @access  Teacher+ or Self
 */
const getStudentAttendance = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get student attendance statistics
 * @route   GET /api/attendance/student/:studentId/stats
 * @access  Teacher+ or Self
 */
const getStudentStats = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get current student's attendance
 * @route   GET /api/attendance/my-attendance
 * @access  Student only
 */
const getMyAttendance = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get current student's attendance stats
 * @route   GET /api/attendance/my-stats
 * @access  Student only
 */
const getMyStats = catchAsync(async (req, res) => {
  const stats = await attendanceService.getStudentStats(req.user.id, req.user.batch);

  res.json({
    success: true,
    data: stats,
  });
});

/**
 * @desc    Get monthly attendance chart data
 * @route   GET /api/attendance/monthly-chart/:studentId
 * @access  Teacher+ or Self
 */
const getMonthlyChartData = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get today's attendance overview
 * @route   GET /api/attendance/today-overview
 * @access  Branch Admin+
 */
const getTodayOverview = catchAsync(async (req, res) => {
  const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
  const overview = await attendanceService.getTodayOverview(branchId);

  res.json({
    success: true,
    data: overview,
  });
});

/**
 * @desc    Get students with low attendance
 * @route   GET /api/attendance/low-attendance/:batchId
 * @access  Teacher+
 */
const getLowAttendanceStudents = catchAsync(async (req, res) => {
  const { threshold } = req.query;
  const students = await attendanceService.getLowAttendanceStudents(
    req.params.batchId,
    threshold ? parseInt(threshold) : 75
  );

  res.json({
    success: true,
    data: students,
  });
});

/**
 * @desc    Get attendance report for date range
 * @route   GET /api/attendance/report/:batchId
 * @access  Branch Admin+
 */
const getAttendanceReport = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get branch attendance summary
 * @route   GET /api/attendance/branch-summary/:branchId
 * @access  Branch Admin+
 */
const getBranchAttendanceSummary = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Update single attendance record
 * @route   PUT /api/attendance/:id
 * @access  Teacher+
 */
const updateAttendance = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Delete attendance record
 * @route   DELETE /api/attendance/:id
 * @access  Branch Admin+
 */
const deleteAttendance = catchAsync(async (req, res) => {
  await attendanceService.deleteAttendance(req.params.id);

  res.json({
    success: true,
    message: 'Attendance record deleted',
  });
});

module.exports = {
  markBatchAttendance,
  getBatchAttendance,
  getStudentAttendance,
  getStudentStats,
  getMyAttendance,
  getMyStats,
  getMonthlyChartData,
  getTodayOverview,
  getLowAttendanceStudents,
  getAttendanceReport,
  getBranchAttendanceSummary,
  updateAttendance,
  deleteAttendance,
};