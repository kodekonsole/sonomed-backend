/**
 * Leave Service
 * Handles leave request management
 */

const { LeaveRequest, User, Batch } = require('../models');
const { emailService } = require('./email.service');
const ApiError = require('../utils/ApiError');
const { ROLES, LEAVE_STATUS, LEAVE_TYPES } = require('../config/constants');
const { calculatePagination } = require('../utils/helpers');

/**
 * Create leave request
 * @param {Object} leaveData - Leave request data
 * @param {string} studentId - Student ID
 */
const createLeaveRequest = async (leaveData, studentId) => {
  const { startDate, endDate, reason, type } = leaveData;

  // Get student info
  const student = await User.findById(studentId)
    .select('name email batch branch')
    .populate('batch', 'name');

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  // Check for overlapping leaves
  const hasOverlap = await LeaveRequest.hasOverlappingLeave(
    studentId,
    new Date(startDate),
    new Date(endDate)
  );

  if (hasOverlap) {
    throw ApiError.badRequest('You already have a leave request for these dates');
  }

  // Validate dates
  if (new Date(startDate) > new Date(endDate)) {
    throw ApiError.badRequest('End date must be on or after start date');
  }

  if (new Date(startDate) < new Date().setHours(0, 0, 0, 0)) {
    throw ApiError.badRequest('Cannot request leave for past dates');
  }

  const leave = await LeaveRequest.create({
    student: studentId,
    batch: student.batch._id,
    branch: student.branch,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    reason,
    type: type || LEAVE_TYPES.PERSONAL,
    status: LEAVE_STATUS.PENDING,
  });

  return leave.populate([
    { path: 'student', select: 'name email enrollmentNumber' },
    { path: 'batch', select: 'name code' },
  ]);
};

/**
 * Get all leave requests with filters
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getLeaveRequests = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const query = {};

  if (filters.student) {
    query.student = filters.student;
  }

  if (filters.batch) {
    query.batch = filters.batch;
  }

  if (filters.branch) {
    query.branch = filters.branch;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.type) {
    query.type = filters.type;
  }

  if (filters.startDate && filters.endDate) {
    query.$or = [
      {
        startDate: { $gte: new Date(filters.startDate), $lte: new Date(filters.endDate) },
      },
      {
        endDate: { $gte: new Date(filters.startDate), $lte: new Date(filters.endDate) },
      },
    ];
  }

  const [leaves, total] = await Promise.all([
    LeaveRequest.find(query)
      .populate('student', 'name email enrollmentNumber profilePicture')
      .populate('batch', 'name code')
      .populate('branch', 'name code')
      .populate('reviewedBy', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    LeaveRequest.countDocuments(query),
  ]);

  return {
    leaves,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get leave request by ID
 * @param {string} leaveId - Leave ID
 */
const getLeaveById = async (leaveId) => {
  const leave = await LeaveRequest.findById(leaveId)
    .populate('student', 'name email enrollmentNumber phone profilePicture')
    .populate('batch', 'name code')
    .populate('branch', 'name code')
    .populate('reviewedBy', 'name email');

  if (!leave) {
    throw ApiError.notFound('Leave request not found');
  }

  return leave;
};

/**
 * Get student leave requests
 * @param {string} studentId - Student ID
 * @param {Object} options - Filter options
 */
const getStudentLeaves = async (studentId, options = {}) => {
  const { status, limit = 20 } = options;

  const query = { student: studentId };

  if (status) {
    query.status = status;
  }

  const leaves = await LeaveRequest.find(query)
    .populate('batch', 'name code')
    .populate('reviewedBy', 'name')
    .sort('-createdAt')
    .limit(limit)
    .lean();

  return leaves;
};

/**
 * Get pending leaves for a batch
 * @param {string} batchId - Batch ID
 */
const getPendingByBatch = async (batchId) => {
  return LeaveRequest.getPendingByBatch(batchId);
};

/**
 * Get pending leaves for a branch
 * @param {string} branchId - Branch ID
 */
const getPendingByBranch = async (branchId) => {
  return LeaveRequest.getPendingByBranch(branchId);
};

/**
 * Approve leave request
 * @param {string} leaveId - Leave ID
 * @param {string} reviewerId - Reviewer user ID
 * @param {string} remarks - Review remarks
 */
const approveLeave = async (leaveId, reviewerId, remarks = '') => {
  const leave = await LeaveRequest.findById(leaveId)
    .populate('student', 'name email');

  if (!leave) {
    throw ApiError.notFound('Leave request not found');
  }

  if (leave.status !== LEAVE_STATUS.PENDING) {
    throw ApiError.badRequest('Leave request is not pending');
  }

  await leave.approve(reviewerId, remarks);

  // Send email notification
  try {
    await emailService.sendLeaveStatusEmail(leave.student, 'approved', remarks);
  } catch (error) {
    console.error('Failed to send leave approval email:', error.message);
  }

  return leave;
};

/**
 * Reject leave request
 * @param {string} leaveId - Leave ID
 * @param {string} reviewerId - Reviewer user ID
 * @param {string} remarks - Rejection reason
 */
const rejectLeave = async (leaveId, reviewerId, remarks = '') => {
  const leave = await LeaveRequest.findById(leaveId)
    .populate('student', 'name email');

  if (!leave) {
    throw ApiError.notFound('Leave request not found');
  }

  if (leave.status !== LEAVE_STATUS.PENDING) {
    throw ApiError.badRequest('Leave request is not pending');
  }

  await leave.reject(reviewerId, remarks);

  // Send email notification
  try {
    await emailService.sendLeaveStatusEmail(leave.student, 'rejected', remarks);
  } catch (error) {
    console.error('Failed to send leave rejection email:', error.message);
  }

  return leave;
};

/**
 * Cancel leave request (by student)
 * @param {string} leaveId - Leave ID
 * @param {string} studentId - Student ID
 */
const cancelLeave = async (leaveId, studentId) => {
  const leave = await LeaveRequest.findById(leaveId);

  if (!leave) {
    throw ApiError.notFound('Leave request not found');
  }

  if (leave.student.toString() !== studentId) {
    throw ApiError.forbidden('You can only cancel your own leave requests');
  }

  if (!leave.canBeCancelled()) {
    throw ApiError.badRequest('This leave request cannot be cancelled');
  }

  await LeaveRequest.findByIdAndDelete(leaveId);

  return { message: 'Leave request cancelled' };
};

/**
 * Get student leave statistics
 * @param {string} studentId - Student ID
 */
const getStudentLeaveStats = async (studentId) => {
  return LeaveRequest.getStudentStats(studentId);
};

/**
 * Get leave type statistics for a branch
 * @param {string} branchId - Branch ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 */
const getTypeStats = async (branchId, startDate, endDate) => {
  return LeaveRequest.getTypeStats(branchId, startDate, endDate);
};

/**
 * Get leaves in date range
 * @param {string} batchId - Batch ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 */
const getLeavesInRange = async (batchId, startDate, endDate) => {
  return LeaveRequest.getLeavesInRange(batchId, new Date(startDate), new Date(endDate));
};

/**
 * Get upcoming approved leaves
 * @param {string} batchId - Batch ID
 */
const getUpcomingLeaves = async (batchId) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const leaves = await LeaveRequest.find({
    batch: batchId,
    status: LEAVE_STATUS.APPROVED,
    endDate: { $gte: today },
  })
    .populate('student', 'name enrollmentNumber')
    .sort('startDate')
    .lean();

  return leaves;
};

/**
 * Get leave calendar data
 * @param {string} batchId - Batch ID
 * @param {number} year - Year
 * @param {number} month - Month (1-12)
 */
const getLeaveCalendar = async (batchId, year, month) => {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);

  const leaves = await LeaveRequest.find({
    batch: batchId,
    status: LEAVE_STATUS.APPROVED,
    $or: [
      { startDate: { $gte: startDate, $lte: endDate } },
      { endDate: { $gte: startDate, $lte: endDate } },
      {
        startDate: { $lte: startDate },
        endDate: { $gte: endDate },
      },
    ],
  })
    .populate('student', 'name enrollmentNumber')
    .lean();

  // Create calendar data
  const calendar = {};
  leaves.forEach((leave) => {
    let current = new Date(Math.max(leave.startDate, startDate));
    const end = new Date(Math.min(leave.endDate, endDate));

    while (current <= end) {
      const dateKey = current.toISOString().split('T')[0];
      if (!calendar[dateKey]) {
        calendar[dateKey] = [];
      }
      calendar[dateKey].push({
        studentId: leave.student._id,
        studentName: leave.student.name,
        enrollmentNumber: leave.student.enrollmentNumber,
        type: leave.type,
      });
      current.setDate(current.getDate() + 1);
    }
  });

  return calendar;
};

/**
 * Bulk approve leaves
 * @param {string[]} leaveIds - Array of leave IDs
 * @param {string} reviewerId - Reviewer ID
 * @param {string} remarks - Common remarks
 */
const bulkApproveLeaves = async (leaveIds, reviewerId, remarks = '') => {
  const results = await Promise.all(
    leaveIds.map(async (leaveId) => {
      try {
        await approveLeave(leaveId, reviewerId, remarks);
        return { leaveId, success: true };
      } catch (error) {
        return { leaveId, success: false, error: error.message };
      }
    })
  );

  return results;
};

module.exports = {
  createLeaveRequest,
  getLeaveRequests,
  getLeaveById,
  getStudentLeaves,
  getPendingByBatch,
  getPendingByBranch,
  approveLeave,
  rejectLeave,
  cancelLeave,
  getStudentLeaveStats,
  getTypeStats,
  getLeavesInRange,
  getUpcomingLeaves,
  getLeaveCalendar,
  bulkApproveLeaves,
};