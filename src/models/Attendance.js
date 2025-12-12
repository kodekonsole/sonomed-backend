/**
 * Attendance Model
 * Tracks student attendance for batches
 */

const mongoose = require('mongoose');
const { ATTENDANCE_STATUS } = require('../config/constants');

const attendanceSchema = new mongoose.Schema(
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
    date: {
      type: Date,
      required: [true, 'Date is required'],
    },
    status: {
      type: String,
      enum: {
        values: Object.values(ATTENDANCE_STATUS),
        message: 'Invalid status: {VALUE}',
      },
      required: [true, 'Status is required'],
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: [500, 'Remarks cannot exceed 500 characters'],
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Marked by is required'],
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
// Compound unique index: one attendance record per student per batch per date
attendanceSchema.index({ student: 1, batch: 1, date: 1 }, { unique: true });
attendanceSchema.index({ branch: 1, date: 1 });
attendanceSchema.index({ batch: 1, date: 1 });
attendanceSchema.index({ student: 1, date: -1 });
attendanceSchema.index({ status: 1 });

// ==================== Static Methods ====================

/**
 * Mark attendance for multiple students
 * @param {ObjectId} batchId - Batch ID
 * @param {ObjectId} branchId - Branch ID
 * @param {Date} date - Attendance date
 * @param {Array} attendanceData - Array of { studentId, status, remarks }
 * @param {ObjectId} markedBy - User marking attendance
 */
attendanceSchema.statics.markBatchAttendance = async function (
  batchId,
  branchId,
  date,
  attendanceData,
  markedBy,
) {
  const bulkOps = attendanceData.map(({ studentId, status, remarks }) => ({
    updateOne: {
      filter: {
        student: studentId,
        batch: batchId,
        date: new Date(date).setHours(0, 0, 0, 0),
      },
      update: {
        $set: {
          student: studentId,
          batch: batchId,
          branch: branchId,
          date: new Date(date).setHours(0, 0, 0, 0),
          status,
          remarks: remarks || '',
          markedBy,
        },
      },
      upsert: true,
    },
  }));

  return this.bulkWrite(bulkOps);
};

/**
 * Get attendance for a batch on a specific date
 * @param {ObjectId} batchId - Batch ID
 * @param {Date} date - Date to get attendance for
 */
attendanceSchema.statics.getBatchAttendance = function (batchId, date) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  return this.find({
    batch: batchId,
    date: { $gte: startOfDay, $lte: endOfDay },
  })
    .populate('student', 'name email enrollmentNumber profilePicture')
    .populate('markedBy', 'name')
    .sort({ 'student.name': 1 });
};

/**
 * Get student attendance history
 * @param {ObjectId} studentId - Student ID
 * @param {Object} options - Query options
 */
attendanceSchema.statics.getStudentAttendance = function (studentId, options = {}) {
  const query = { student: studentId };

  if (options.batchId) {
    query.batch = options.batchId;
  }

  if (options.startDate || options.endDate) {
    query.date = {};
    if (options.startDate) {
      query.date.$gte = new Date(options.startDate);
    }
    if (options.endDate) {
      query.date.$lte = new Date(options.endDate);
    }
  }

  return this.find(query)
    .populate('batch', 'name code course')
    .populate('branch', 'name')
    .sort({ date: -1 });
};

/**
 * Get attendance statistics for a student
 * @param {ObjectId} studentId - Student ID
 * @param {ObjectId} batchId - Optional batch ID
 */
attendanceSchema.statics.getStudentStats = async function (studentId, batchId = null) {
  const matchQuery = { student: new mongoose.Types.ObjectId(studentId) };
  if (batchId) {
    matchQuery.batch = new mongoose.Types.ObjectId(batchId);
  }

  const stats = await this.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
      },
    },
  ]);

  const result = {
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    total: 0,
    presentPercentage: 0,
  };

  stats.forEach((stat) => {
    result[stat._id] = stat.count;
    result.total += stat.count;
  });

  if (result.total > 0) {
    // Count present and late as attended
    const attended = result.present + result.late;
    result.presentPercentage = Math.round((attended / result.total) * 100);
  }

  return result;
};

/**
 * Get monthly attendance chart data for a student
 * @param {ObjectId} studentId - Student ID
 * @param {number} year - Year
 * @param {number} month - Month (1-12)
 */
attendanceSchema.statics.getMonthlyChartData = async function (studentId, year, month) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59, 999);

  const attendance = await this.find({
    student: studentId,
    date: { $gte: startDate, $lte: endDate },
  }).sort({ date: 1 });

  // Create a map of dates to status
  const chartData = [];
  const daysInMonth = new Date(year, month, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const record = attendance.find(
      (a) => a.date.getDate() === day && a.date.getMonth() === month - 1,
    );

    chartData.push({
      date: date.toISOString().split('T')[0],
      day,
      dayOfWeek: date.toLocaleDateString('en-US', { weekday: 'short' }),
      status: record?.status || null,
    });
  }

  return chartData;
};

/**
 * Get students with low attendance
 * @param {ObjectId} batchId - Batch ID
 * @param {number} threshold - Minimum attendance percentage
 */
attendanceSchema.statics.getLowAttendanceStudents = async function (batchId, threshold = 75) {
  const stats = await this.aggregate([
    { $match: { batch: new mongoose.Types.ObjectId(batchId) } },
    {
      $group: {
        _id: '$student',
        total: { $sum: 1 },
        present: {
          $sum: {
            $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0],
          },
        },
      },
    },
    {
      $addFields: {
        percentage: {
          $multiply: [{ $divide: ['$present', '$total'] }, 100],
        },
      },
    },
    { $match: { percentage: { $lt: threshold } } },
    { $sort: { percentage: 1 } },
  ]);

  // Populate student details
  const studentIds = stats.map((s) => s._id);
  const students = await mongoose.model('User').find({
    _id: { $in: studentIds },
  }).select('name email enrollmentNumber phone');

  return stats.map((stat) => {
    const student = students.find((s) => s._id.equals(stat._id));
    return {
      student: student,
      total: stat.total,
      present: stat.present,
      percentage: Math.round(stat.percentage),
    };
  });
};

/**
 * Get today's attendance overview for a branch
 * @param {ObjectId} branchId - Branch ID
 */
attendanceSchema.statics.getTodayOverview = async function (branchId) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const overview = await this.aggregate([
    {
      $match: {
        branch: new mongoose.Types.ObjectId(branchId),
        date: { $gte: today, $lt: tomorrow },
      },
    },
    {
      $group: {
        _id: '$batch',
        total: { $sum: 1 },
        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
        absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
        late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
        excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
      },
    },
  ]);

  // Populate batch details
  const batchIds = overview.map((o) => o._id);
  const batches = await mongoose.model('Batch').find({
    _id: { $in: batchIds },
  }).select('name code course');

  return overview.map((item) => {
    const batch = batches.find((b) => b._id.equals(item._id));
    return {
      batch: batch,
      ...item,
      _id: undefined,
    };
  });
};

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = Attendance;
