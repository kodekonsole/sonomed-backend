/**
 * Leave Controller
 * Handles leave request management operations
 */

const leaveService = require('../services/leave.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Get all leave requests with filters
 * @route   GET /api/leaves
 * @access  Teacher+
 */
const getLeaveRequests = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get pending leave requests
 * @route   GET /api/leaves/pending
 * @access  Teacher+
 */
const getPendingLeaves = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get current student's leave requests
 * @route   GET /api/leaves/my-leaves
 * @access  Student only
 */
const getMyLeaves = catchAsync(async (req, res) => {
  const { status, limit } = req.query;
  const leaves = await leaveService.getStudentLeaves(req.user.id, { status, limit });

  res.json({
    success: true,
    data: leaves,
  });
});

/**
 * @desc    Get current student's leave statistics
 * @route   GET /api/leaves/my-stats
 * @access  Student only
 */
const getMyLeaveStats = catchAsync(async (req, res) => {
  const stats = await leaveService.getStudentLeaveStats(req.user.id);

  res.json({
    success: true,
    data: stats,
  });
});

/**
 * @desc    Get upcoming approved leaves for a batch
 * @route   GET /api/leaves/upcoming/:batchId
 * @access  Teacher+
 */
const getUpcomingLeaves = catchAsync(async (req, res) => {
  const leaves = await leaveService.getUpcomingLeaves(req.params.batchId);

  res.json({
    success: true,
    data: leaves,
  });
});

/**
 * @desc    Get leave calendar for a batch
 * @route   GET /api/leaves/calendar/:batchId
 * @access  Teacher+
 */
const getLeaveCalendar = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get leaves in date range
 * @route   GET /api/leaves/in-range/:batchId
 * @access  Teacher+
 */
const getLeavesInRange = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get leave type statistics
 * @route   GET /api/leaves/type-stats
 * @access  Branch Admin+
 */
const getTypeStats = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get student's leave requests
 * @route   GET /api/leaves/student/:studentId
 * @access  Teacher+ or Self
 */
const getStudentLeaves = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get student's leave statistics
 * @route   GET /api/leaves/student/:studentId/stats
 * @access  Teacher+ or Self
 */
const getStudentLeaveStats = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Get leave request by ID
 * @route   GET /api/leaves/:id
 * @access  Teacher+ or Own student
 */
const getLeaveById = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Create leave request
 * @route   POST /api/leaves
 * @access  Student only
 */
const createLeaveRequest = catchAsync(async (req, res) => {
  const leave = await leaveService.createLeaveRequest(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Leave request submitted successfully',
    data: leave,
  });
});

/**
 * @desc    Approve leave request
 * @route   POST /api/leaves/:id/approve
 * @access  Teacher+
 */
const approveLeave = catchAsync(async (req, res) => {
  const { remarks } = req.body;
  const leave = await leaveService.approveLeave(req.params.id, req.user.id, remarks);

  res.json({
    success: true,
    message: 'Leave request approved',
    data: leave,
  });
});

/**
 * @desc    Reject leave request
 * @route   POST /api/leaves/:id/reject
 * @access  Teacher+
 */
const rejectLeave = catchAsync(async (req, res) => {
  const { remarks } = req.body;
  const leave = await leaveService.rejectLeave(req.params.id, req.user.id, remarks);

  res.json({
    success: true,
    message: 'Leave request rejected',
    data: leave,
  });
});

/**
 * @desc    Cancel leave request
 * @route   DELETE /api/leaves/:id
 * @access  Student (own) or Branch Admin+
 */
const cancelLeave = catchAsync(async (req, res) => {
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
});

/**
 * @desc    Bulk approve leave requests
 * @route   POST /api/leaves/bulk-approve
 * @access  Branch Admin+
 */
const bulkApproveLeaves = catchAsync(async (req, res) => {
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
});

module.exports = {
  getLeaveRequests,
  getPendingLeaves,
  getMyLeaves,
  getMyLeaveStats,
  getUpcomingLeaves,
  getLeaveCalendar,
  getLeavesInRange,
  getTypeStats,
  getStudentLeaves,
  getStudentLeaveStats,
  getLeaveById,
  createLeaveRequest,
  approveLeave,
  rejectLeave,
  cancelLeave,
  bulkApproveLeaves,
};