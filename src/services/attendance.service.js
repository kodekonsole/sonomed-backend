/**
 * Attendance Service
 * Handles attendance marking and tracking
 */

const { Attendance, User, Batch, LeaveRequest } = require('../models');
const ApiError = require('../utils/ApiError');
const { ROLES, ATTENDANCE_STATUS } = require('../config/constants');
const { getDateRange } = require('../utils/helpers');

/**
 * Mark attendance for a batch
 * @param {Object} attendanceData - Attendance data
 * @param {string} markedBy - ID of user marking attendance
 */
const markBatchAttendance = async (attendanceData, markedBy) => {
  const { batch, date, attendance } = attendanceData;

  // Verify batch exists
  const batchDoc = await Batch.findById(batch);
  if (!batchDoc || !batchDoc.isActive) {
    throw ApiError.notFound('Batch not found or inactive');
  }

  // Check if date is not in future
  const attendanceDate = new Date(date);
  if (attendanceDate > new Date()) {
    throw ApiError.badRequest('Cannot mark attendance for future dates');
  }

  // Process each student's attendance
  const results = await Promise.all(
    attendance.map(async (record) => {
      const { studentId, status, remarks } = record;

      // Verify student exists and belongs to batch
      const student = await User.findOne({
        _id: studentId,
        batch,
        role: ROLES.STUDENT,
        isActive: true,
      });

      if (!student) {
        return { studentId, success: false, error: 'Student not found' };
      }

      // Check for approved leave
      const approvedLeave = await LeaveRequest.findOne({
        student: studentId,
        status: 'approved',
        startDate: { $lte: attendanceDate },
        endDate: { $gte: attendanceDate },
      });

      // Override with excused if on approved leave
      const finalStatus = approvedLeave ? ATTENDANCE_STATUS.EXCUSED : status;

      try {
        await Attendance.findOneAndUpdate(
          {
            student: studentId,
            batch,
            date: {
              $gte: new Date(attendanceDate.setHours(0, 0, 0, 0)),
              $lt: new Date(attendanceDate.setHours(23, 59, 59, 999)),
            },
          },
          {
            student: studentId,
            batch,
            branch: batchDoc.branch,
            date: attendanceDate,
            status: finalStatus,
            remarks: approvedLeave ? 'On approved leave' : remarks,
            markedBy,
          },
          { upsert: true, new: true }
        );

        return { studentId, success: true, status: finalStatus };
      } catch (error) {
        return { studentId, success: false, error: error.message };
      }
    })
  );

  return results;
};

/**
 * Get attendance for a batch on a specific date
 * @param {string} batchId - Batch ID
 * @param {Date} date - Date
 */
const getBatchAttendance = async (batchId, date) => {
  const attendanceDate = new Date(date);
  const startOfDay = new Date(attendanceDate.setHours(0, 0, 0, 0));
  const endOfDay = new Date(attendanceDate.setHours(23, 59, 59, 999));

  // Get all students in batch
  const students = await User.find({
    batch: batchId,
    role: ROLES.STUDENT,
    isActive: true,
  })
    .select('name email enrollmentNumber profilePicture')
    .sort('name')
    .lean();

  // Get attendance records
  const attendance = await Attendance.find({
    batch: batchId,
    date: { $gte: startOfDay, $lt: endOfDay },
  })
    .populate('markedBy', 'name')
    .lean();

  // Create a map for quick lookup
  const attendanceMap = new Map();
  attendance.forEach((record) => {
    attendanceMap.set(record.student.toString(), record);
  });

  // Combine students with attendance
  const result = students.map((student) => {
    const record = attendanceMap.get(student._id.toString());
    return {
      student,
      attendance: record || null,
      status: record?.status || 'not_marked',
    };
  });

  return {
    date: startOfDay,
    batch: batchId,
    records: result,
    summary: {
      total: students.length,
      present: attendance.filter((a) => a.status === ATTENDANCE_STATUS.PRESENT).length,
      absent: attendance.filter((a) => a.status === ATTENDANCE_STATUS.ABSENT).length,
      late: attendance.filter((a) => a.status === ATTENDANCE_STATUS.LATE).length,
      excused: attendance.filter((a) => a.status === ATTENDANCE_STATUS.EXCUSED).length,
      notMarked: students.length - attendance.length,
    },
  };
};

/**
 * Get student attendance history
 * @param {string} studentId - Student ID
 * @param {Object} options - Filter options
 */
const getStudentAttendance = async (studentId, options = {}) => {
  const { startDate, endDate, batchId } = options;

  const query = { student: studentId };

  if (batchId) {
    query.batch = batchId;
  }

  if (startDate || endDate) {
    query.date = {};
    if (startDate) query.date.$gte = new Date(startDate);
    if (endDate) query.date.$lte = new Date(endDate);
  }

  const attendance = await Attendance.find(query)
    .populate('batch', 'name code')
    .populate('markedBy', 'name')
    .sort('-date')
    .lean();

  return attendance;
};

/**
 * Get student attendance statistics
 * @param {string} studentId - Student ID
 * @param {string} batchId - Batch ID
 */
const getStudentStats = async (studentId, batchId) => {
  return Attendance.getStudentStats(studentId, batchId);
};

/**
 * Get monthly attendance chart data
 * @param {string} studentId - Student ID
 * @param {string} batchId - Batch ID
 * @param {number} year - Year
 * @param {number} month - Month (1-12)
 */
const getMonthlyChartData = async (studentId, batchId, year, month) => {
  return Attendance.getMonthlyChartData(studentId, batchId, year, month);
};

/**
 * Get attendance overview for today
 * @param {string} branchId - Branch ID
 */
const getTodayOverview = async (branchId) => {
  return Attendance.getTodayOverview(branchId);
};

/**
 * Get low attendance students
 * @param {string} batchId - Batch ID
 * @param {number} threshold - Threshold percentage
 */
const getLowAttendanceStudents = async (batchId, threshold = 75) => {
  return Attendance.getLowAttendanceStudents(batchId, threshold);
};

/**
 * Update single attendance record
 * @param {string} attendanceId - Attendance ID
 * @param {Object} updateData - Update data
 * @param {string} updatedBy - ID of user updating
 */
const updateAttendance = async (attendanceId, updateData, updatedBy) => {
  const attendance = await Attendance.findById(attendanceId);

  if (!attendance) {
    throw ApiError.notFound('Attendance record not found');
  }

  const { status, remarks } = updateData;

  if (status) attendance.status = status;
  if (remarks !== undefined) attendance.remarks = remarks;
  attendance.markedBy = updatedBy;

  await attendance.save();

  return attendance;
};

/**
 * Delete attendance record
 * @param {string} attendanceId - Attendance ID
 */
const deleteAttendance = async (attendanceId) => {
  const attendance = await Attendance.findByIdAndDelete(attendanceId);

  if (!attendance) {
    throw ApiError.notFound('Attendance record not found');
  }

  return { message: 'Attendance record deleted' };
};

/**
 * Get attendance report for date range
 * @param {string} batchId - Batch ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 */
const getAttendanceReport = async (batchId, startDate, endDate) => {
  // Get all students in batch
  const students = await User.find({
    batch: batchId,
    role: ROLES.STUDENT,
    isActive: true,
  })
    .select('name email enrollmentNumber')
    .sort('name')
    .lean();

  // Get attendance records
  const attendance = await Attendance.find({
    batch: batchId,
    date: { $gte: new Date(startDate), $lte: new Date(endDate) },
  }).lean();

  // Calculate stats for each student
  const report = students.map((student) => {
    const records = attendance.filter(
      (a) => a.student.toString() === student._id.toString()
    );

    const present = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const absent = records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
    const late = records.filter((r) => r.status === ATTENDANCE_STATUS.LATE).length;
    const excused = records.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const total = present + absent + late + excused;

    return {
      student,
      stats: {
        present,
        absent,
        late,
        excused,
        total,
        percentage: total > 0 ? ((present + late + excused) / total * 100).toFixed(1) : 0,
      },
    };
  });

  return {
    batch: batchId,
    period: { startDate, endDate },
    report,
    summary: {
      totalStudents: students.length,
      totalDays: new Set(attendance.map((a) => a.date.toDateString())).size,
    },
  };
};

/**
 * Get branch attendance summary
 * @param {string} branchId - Branch ID
 * @param {Date} date - Date
 */
const getBranchAttendanceSummary = async (branchId, date) => {
  const batches = await Batch.find({
    branch: branchId,
    isActive: true,
  }).select('name code');

  const summaries = await Promise.all(
    batches.map(async (batch) => {
      const attendance = await getBatchAttendance(batch._id, date);
      return {
        batch: {
          id: batch._id,
          name: batch.name,
          code: batch.code,
        },
        summary: attendance.summary,
      };
    })
  );

  return {
    date,
    branch: branchId,
    batches: summaries,
    overall: {
      totalStudents: summaries.reduce((sum, s) => sum + s.summary.total, 0),
      present: summaries.reduce((sum, s) => sum + s.summary.present, 0),
      absent: summaries.reduce((sum, s) => sum + s.summary.absent, 0),
      late: summaries.reduce((sum, s) => sum + s.summary.late, 0),
      excused: summaries.reduce((sum, s) => sum + s.summary.excused, 0),
    },
  };
};

module.exports = {
  markBatchAttendance,
  getBatchAttendance,
  getStudentAttendance,
  getStudentStats,
  getMonthlyChartData,
  getTodayOverview,
  getLowAttendanceStudents,
  updateAttendance,
  deleteAttendance,
  getAttendanceReport,
  getBranchAttendanceSummary,
};