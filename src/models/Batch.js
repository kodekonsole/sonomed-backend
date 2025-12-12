/**
 * Batch Model
 * Represents course batches within branches
 */

const mongoose = require('mongoose');
const { DAYS_OF_WEEK } = require('../config/constants');

const batchSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Batch name is required'],
      trim: true,
      maxlength: [100, 'Batch name cannot exceed 100 characters'],
    },
    code: {
      type: String,
      required: [true, 'Batch code is required'],
      uppercase: true,
      trim: true,
      maxlength: [20, 'Batch code cannot exceed 20 characters'],
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch is required'],
    },
    course: {
      type: String,
      required: [true, 'Course name is required'],
      trim: true,
      maxlength: [100, 'Course name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      validate: {
        validator: function (value) {
          return !value || value > this.startDate;
        },
        message: 'End date must be after start date',
      },
    },
    timing: {
      days: {
        type: [String],
        enum: {
          values: DAYS_OF_WEEK,
          message: 'Invalid day: {VALUE}',
        },
        default: [],
      },
      startTime: {
        type: String,
        match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format. Use HH:MM'],
      },
      endTime: {
        type: String,
        match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format. Use HH:MM'],
        validate: {
          validator: function (value) {
            if (!value || !this.timing?.startTime) {return true;}
            return value > this.timing.startTime;
          },
          message: 'End time must be after start time',
        },
      },
    },
    maxStudents: {
      type: Number,
      default: 30,
      min: [1, 'Maximum students must be at least 1'],
      max: [500, 'Maximum students cannot exceed 500'],
    },
    teachers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
// Compound unique index: branch + code combination must be unique
batchSchema.index({ branch: 1, code: 1 }, { unique: true });
batchSchema.index({ branch: 1, isActive: 1 });
batchSchema.index({ startDate: 1 });
batchSchema.index({ teachers: 1 });
batchSchema.index({ course: 1 });

// ==================== Virtual Properties ====================

// Check if batch is currently active (within date range)
batchSchema.virtual('isCurrentlyActive').get(function () {
  const now = new Date();
  const started = this.startDate <= now;
  const notEnded = !this.endDate || this.endDate >= now;
  return this.isActive && started && notEnded;
});

// Get duration in weeks
batchSchema.virtual('durationWeeks').get(function () {
  if (!this.startDate || !this.endDate) {return null;}
  const diffTime = Math.abs(this.endDate - this.startDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.ceil(diffDays / 7);
});

// Virtual for students (populated separately)
batchSchema.virtual('students', {
  ref: 'User',
  localField: '_id',
  foreignField: 'batch',
  match: { role: 'student', isActive: true },
});

// Virtual for student count
batchSchema.virtual('studentCount', {
  ref: 'User',
  localField: '_id',
  foreignField: 'batch',
  count: true,
  match: { role: 'student', isActive: true },
});

// Format timing for display
batchSchema.virtual('timingDisplay').get(function () {
  if (!this.timing?.days?.length || !this.timing?.startTime || !this.timing?.endTime) {
    return null;
  }
  const days = this.timing.days.join(', ');
  return `${days} (${this.timing.startTime} - ${this.timing.endTime})`;
});

// ==================== Static Methods ====================

/**
 * Get batches by branch
 * @param {ObjectId} branchId - Branch ID
 * @param {boolean} activeOnly - Only return active batches
 */
batchSchema.statics.getByBranch = function (branchId, activeOnly = true) {
  const query = { branch: branchId };
  if (activeOnly) {
    query.isActive = true;
  }
  return this.find(query)
    .populate('teachers', 'name email phone')
    .populate('branch', 'name code')
    .sort({ startDate: -1 });
};

/**
 * Get batches by teacher
 * @param {ObjectId} teacherId - Teacher ID
 * @param {boolean} activeOnly - Only return active batches
 */
batchSchema.statics.getByTeacher = function (teacherId, activeOnly = true) {
  const query = { teachers: teacherId };
  if (activeOnly) {
    query.isActive = true;
  }
  return this.find(query)
    .populate('branch', 'name code')
    .sort({ startDate: -1 });
};

/**
 * Get batch with full details and statistics
 * @param {ObjectId} batchId - Batch ID
 */
batchSchema.statics.getBatchWithStats = async function (batchId) {
  const batch = await this.findById(batchId)
    .populate('branch', 'name code address')
    .populate('teachers', 'name email phone profilePicture')
    .populate('createdBy', 'name');

  if (!batch) {return null;}

  const [studentCount, attendanceStats] = await Promise.all([
    mongoose.model('User').countDocuments({
      batch: batchId,
      role: 'student',
      isActive: true,
    }),
    mongoose.model('Attendance').aggregate([
      { $match: { batch: new mongoose.Types.ObjectId(batchId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  // Format attendance stats
  const attendance = {
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  };
  attendanceStats.forEach((stat) => {
    attendance[stat._id] = stat.count;
  });

  return {
    ...batch.toObject(),
    statistics: {
      totalStudents: studentCount,
      availableSlots: batch.maxStudents - studentCount,
      attendance,
    },
  };
};

/**
 * Check if batch code is available within a branch
 * @param {string} code - Batch code
 * @param {ObjectId} branchId - Branch ID
 * @param {ObjectId} excludeId - Exclude this batch ID (for updates)
 */
batchSchema.statics.isCodeAvailable = async function (code, branchId, excludeId = null) {
  const query = {
    code: code.toUpperCase(),
    branch: branchId,
  };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  const existing = await this.findOne(query);
  return !existing;
};

/**
 * Get currently running batches
 */
batchSchema.statics.getCurrentBatches = function () {
  const now = new Date();
  return this.find({
    isActive: true,
    startDate: { $lte: now },
    $or: [{ endDate: { $gte: now } }, { endDate: null }],
  })
    .populate('branch', 'name code')
    .sort({ startDate: -1 });
};

// ==================== Pre-save Middleware ====================
batchSchema.pre('save', function (next) {
  // Ensure code is uppercase
  if (this.code) {
    this.code = this.code.toUpperCase();
  }
  next();
});

// ==================== Instance Methods ====================

/**
 * Check if batch has available slots
 */
batchSchema.methods.hasAvailableSlots = async function () {
  const studentCount = await mongoose.model('User').countDocuments({
    batch: this._id,
    role: 'student',
    isActive: true,
  });
  return studentCount < this.maxStudents;
};

/**
 * Add teacher to batch
 * @param {ObjectId} teacherId - Teacher ID
 */
batchSchema.methods.addTeacher = async function (teacherId) {
  if (!this.teachers.includes(teacherId)) {
    this.teachers.push(teacherId);
    await this.save();
  }
  return this;
};

/**
 * Remove teacher from batch
 * @param {ObjectId} teacherId - Teacher ID
 */
batchSchema.methods.removeTeacher = async function (teacherId) {
  this.teachers = this.teachers.filter(
    (t) => t.toString() !== teacherId.toString(),
  );
  await this.save();
  return this;
};

const Batch = mongoose.model('Batch', batchSchema);

module.exports = Batch;
