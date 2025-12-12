/**
 * Leave Request Model
 * Handles student leave requests
 */

const mongoose = require('mongoose');
const { LEAVE_TYPES, LEAVE_STATUS } = require('../config/constants');

const leaveRequestSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student is required'],
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: [true, 'Batch is required'],
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch is required'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (value) {
          return value >= this.startDate;
        },
        message: 'End date must be on or after start date',
      },
    },
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },
    type: {
      type: String,
      enum: {
        values: Object.values(LEAVE_TYPES),
        message: 'Invalid leave type: {VALUE}',
      },
      default: LEAVE_TYPES.PERSONAL,
    },
    status: {
      type: String,
      enum: {
        values: Object.values(LEAVE_STATUS),
        message: 'Invalid status: {VALUE}',
      },
      default: LEAVE_STATUS.PENDING,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
    reviewRemarks: {
      type: String,
      trim: true,
      maxlength: [500, 'Review remarks cannot exceed 500 characters'],
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  },
);

// ==================== Indexes ====================
leaveRequestSchema.index({ student: 1, status: 1 });
leaveRequestSchema.index({ batch: 1, status: 1 });
leaveRequestSchema.index({ branch: 1, status: 1 });
leaveRequestSchema.index({ startDate: 1, endDate: 1 });
leaveRequestSchema.index({ createdAt: -1 });

// ==================== Virtual Properties ====================

// Calculate number of days
leaveRequestSchema.virtual('numberOfDays').get(function () {
  if (!this.startDate || !this.endDate) {return 0;}
  const diffTime = Math.abs(this.endDate - this.startDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays + 1; // Include both start and end dates
});

// Check if leave is currently active
leaveRequestSchema.virtual('isActive').get(function () {
  if (this.status !== LEAVE_STATUS.APPROVED) {return false;}
  const now = new Date();
  return now >= this.startDate && now <= this.endDate;
});

// Check if leave is upcoming
leaveRequestSchema.virtual('isUpcoming').get(function () {
  if (this.status !== LEAVE_STATUS.APPROVED) {return false;}
  const now = new Date();
  return now < this.startDate;
});

// ==================== Static Methods ====================

/**
 * Get leave requests for a student
 * @param {ObjectId} studentId - Student ID
 * @param {Object} options - Query options
 */
leaveRequestSchema.statics.getStudentLeaves = function (studentId, options = {}) {
  const query = { student: studentId };

  if (options.status) {
    query.status = options.status;
  }

  if (options.type) {
    query.type = options.type;
  }

  return this.find(query)
    .populate('batch', 'name code')
    .populate('reviewedBy', 'name')
    .sort({ createdAt: -1 });
};

/**
 * Get pending leave requests for a batch
 * @param {ObjectId} batchId - Batch ID
 */
leaveRequestSchema.statics.getPendingByBatch = function (batchId) {
  return this.find({
    batch: batchId,
    status: LEAVE_STATUS.PENDING,
  })
    .populate('student', 'name email enrollmentNumber phone')
    .sort({ startDate: 1 });
};

/**
 * Get pending leave requests for a branch
 * @param {ObjectId} branchId - Branch ID
 */
leaveRequestSchema.statics.getPendingByBranch = function (branchId) {
  return this.find({
    branch: branchId,
    status: LEAVE_STATUS.PENDING,
  })
    .populate('student', 'name email enrollmentNumber')
    .populate('batch', 'name code')
    .sort({ createdAt: 1 });
};

/**
 * Get leaves for a specific date range
 * @param {ObjectId} batchId - Batch ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 */
leaveRequestSchema.statics.getLeavesInRange = function (batchId, startDate, endDate) {
  return this.find({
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
    .sort({ startDate: 1 });
};

/**
 * Check for overlapping leave requests
 * @param {ObjectId} studentId - Student ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @param {ObjectId} excludeId - Exclude this leave request (for updates)
 */
leaveRequestSchema.statics.hasOverlappingLeave = async function (
  studentId,
  startDate,
  endDate,
  excludeId = null,
) {
  const query = {
    student: studentId,
    status: { $in: [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED] },
    $or: [
      { startDate: { $gte: startDate, $lte: endDate } },
      { endDate: { $gte: startDate, $lte: endDate } },
      {
        startDate: { $lte: startDate },
        endDate: { $gte: endDate },
      },
    ],
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const existing = await this.findOne(query);
  return !!existing;
};

/**
 * Get leave statistics for a student
 * @param {ObjectId} studentId - Student ID
 * @param {number} year - Optional year filter
 */
leaveRequestSchema.statics.getStudentStats = async function (studentId, year = null) {
  const matchQuery = { student: new mongoose.Types.ObjectId(studentId) };

  if (year) {
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year, 11, 31, 23, 59, 59);
    matchQuery.startDate = { $gte: startOfYear, $lte: endOfYear };
  }

  const stats = await this.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalDays: {
          $sum: {
            $add: [
              {
                $divide: [
                  { $subtract: ['$endDate', '$startDate'] },
                  1000 * 60 * 60 * 24,
                ],
              },
              1,
            ],
          },
        },
      },
    },
  ]);

  const result = {
    pending: { count: 0, days: 0 },
    approved: { count: 0, days: 0 },
    rejected: { count: 0, days: 0 },
    total: { count: 0, days: 0 },
  };

  stats.forEach((stat) => {
    result[stat._id] = {
      count: stat.count,
      days: Math.round(stat.totalDays),
    };
    result.total.count += stat.count;
    if (stat._id === 'approved') {
      result.total.days += Math.round(stat.totalDays);
    }
  });

  return result;
};

/**
 * Get leave requests by type statistics
 * @param {ObjectId} branchId - Branch ID
 * @param {number} year - Year
 */
leaveRequestSchema.statics.getTypeStats = async function (branchId, year) {
  const startOfYear = new Date(year, 0, 1);
  const endOfYear = new Date(year, 11, 31, 23, 59, 59);

  return this.aggregate([
    {
      $match: {
        branch: new mongoose.Types.ObjectId(branchId),
        startDate: { $gte: startOfYear, $lte: endOfYear },
        status: LEAVE_STATUS.APPROVED,
      },
    },
    {
      $group: {
        _id: '$type',
        count: { $sum: 1 },
        totalDays: {
          $sum: {
            $add: [
              {
                $divide: [
                  { $subtract: ['$endDate', '$startDate'] },
                  1000 * 60 * 60 * 24,
                ],
              },
              1,
            ],
          },
        },
      },
    },
  ]);
};

// ==================== Instance Methods ====================

/**
 * Approve leave request
 * @param {ObjectId} reviewerId - User approving the request
 * @param {string} remarks - Optional remarks
 */
leaveRequestSchema.methods.approve = async function (reviewerId, remarks = '') {
  this.status = LEAVE_STATUS.APPROVED;
  this.reviewedBy = reviewerId;
  this.reviewedAt = new Date();
  this.reviewRemarks = remarks;
  return this.save();
};

/**
 * Reject leave request
 * @param {ObjectId} reviewerId - User rejecting the request
 * @param {string} remarks - Reason for rejection
 */
leaveRequestSchema.methods.reject = async function (reviewerId, remarks = '') {
  this.status = LEAVE_STATUS.REJECTED;
  this.reviewedBy = reviewerId;
  this.reviewedAt = new Date();
  this.reviewRemarks = remarks;
  return this.save();
};

/**
 * Check if leave can be cancelled
 */
leaveRequestSchema.methods.canBeCancelled = function () {
  // Can only cancel pending requests or future approved requests
  if (this.status === LEAVE_STATUS.PENDING) {
    return true;
  }
  if (this.status === LEAVE_STATUS.APPROVED) {
    const now = new Date();
    return this.startDate > now;
  }
  return false;
};

const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);

module.exports = LeaveRequest;
