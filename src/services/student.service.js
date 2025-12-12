/**
 * Student Service
 * Handles student-specific operations
 */

const { User, Batch, Branch, Attendance, LeaveRequest, PaymentRecord } = require('../models');
const ApiError = require('../utils/ApiError');
const { ROLES, AUTH_PROVIDERS, COURSE_STATUS } = require('../config/constants');
const { calculatePagination } = require('../utils/helpers');

/**
 * Register new student
 * @param {Object} studentData - Student registration data
 * @param {string} creatorId - ID of user registering the student
 */
const registerStudent = async (studentData, creatorId = null) => {
  const {
    name,
    email,
    phone,
    branch,
    batch,
    mbbsRegistrationNumber,
    medicalInstitution,
    registrationYear,
    qualification,
    specialization,
    currentWorkplace,
    designation,
    dateOfBirth,
    gender,
    address,
    city,
    state,
    pincode,
    emergencyContactName,
    emergencyContactPhone,
  } = studentData;

  // Check if email exists
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw ApiError.conflict('Email already registered');
  }

  // Verify branch exists
  const branchDoc = await Branch.findById(branch);
  if (!branchDoc || !branchDoc.isActive) {
    throw ApiError.notFound('Branch not found or inactive');
  }

  // Verify batch exists and belongs to branch
  const batchDoc = await Batch.findById(batch);
  if (!batchDoc || !batchDoc.isActive) {
    throw ApiError.notFound('Batch not found or inactive');
  }

  if (batchDoc.branch.toString() !== branch) {
    throw ApiError.badRequest('Batch does not belong to selected branch');
  }

  // Check batch capacity
  const hasSlots = await batchDoc.hasAvailableSlots();
  if (!hasSlots) {
    throw ApiError.badRequest('Batch is full');
  }

  // Generate enrollment number
  const enrollmentNumber = await User.generateEnrollmentNumber();

  // Create student
  const student = await User.create({
    name,
    email: email.toLowerCase(),
    phone,
    role: ROLES.STUDENT,
    authProvider: AUTH_PROVIDERS.GOOGLE, // Students use Google OAuth
    branch,
    batch,
    enrollmentNumber,
    enrollmentDate: new Date(),
    mbbsRegistrationNumber,
    medicalInstitution,
    registrationYear,
    qualification,
    specialization,
    currentWorkplace,
    designation,
    dateOfBirth,
    gender,
    address,
    city,
    state,
    pincode,
    emergencyContactName,
    emergencyContactPhone,
    courseStatus: COURSE_STATUS.ONGOING,
    createdBy: creatorId,
    isActive: true,
  });

  return student;
};

/**
 * Get all students with filters
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getStudents = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const query = { role: ROLES.STUDENT };

  if (filters.branch) {
    query.branch = filters.branch;
  }

  if (filters.batch) {
    query.batch = filters.batch;
  }

  if (filters.courseStatus) {
    query.courseStatus = filters.courseStatus;
  }

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { email: { $regex: filters.search, $options: 'i' } },
      { enrollmentNumber: { $regex: filters.search, $options: 'i' } },
      { mbbsRegistrationNumber: { $regex: filters.search, $options: 'i' } },
    ];
  }

  const [students, total] = await Promise.all([
    User.find(query)
      .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes')
      .populate('branch', 'name code')
      .populate('batch', 'name code course')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    User.countDocuments(query),
  ]);

  return {
    students,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get student by ID with full details
 * @param {string} studentId - Student ID
 */
const getStudentById = async (studentId) => {
  const student = await User.findOne({
    _id: studentId,
    role: ROLES.STUDENT,
  })
    .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes')
    .populate('branch', 'name code address phone email')
    .populate('batch', 'name code course startDate endDate timing teachers')
    .populate('certifiedBy', 'name email');

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  return student;
};

/**
 * Get student by enrollment number
 * @param {string} enrollmentNumber - Enrollment number
 */
const getStudentByEnrollment = async (enrollmentNumber) => {
  const student = await User.findOne({
    enrollmentNumber,
    role: ROLES.STUDENT,
  })
    .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes')
    .populate('branch', 'name code')
    .populate('batch', 'name code course');

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  return student;
};

/**
 * Update student details
 * @param {string} studentId - Student ID
 * @param {Object} updateData - Data to update
 */
const updateStudent = async (studentId, updateData) => {
  const student = await User.findOne({
    _id: studentId,
    role: ROLES.STUDENT,
  });

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  // Prevent updating certain fields
  const forbiddenFields = [
    'password',
    'passwordHistory',
    'twoFactorSecret',
    'role',
    'authProvider',
    'googleId',
    'enrollmentNumber',
  ];

  forbiddenFields.forEach((field) => {
    delete updateData[field];
  });

  Object.assign(student, updateData);
  await student.save();

  return student;
};

/**
 * Get students by batch
 * @param {string} batchId - Batch ID
 */
const getStudentsByBatch = async (batchId) => {
  const students = await User.find({
    batch: batchId,
    role: ROLES.STUDENT,
    isActive: true,
  })
    .select('name email phone enrollmentNumber profilePicture courseStatus')
    .sort('name')
    .lean();

  return students;
};

/**
 * Get students by branch
 * @param {string} branchId - Branch ID
 */
const getStudentsByBranch = async (branchId) => {
  const students = await User.find({
    branch: branchId,
    role: ROLES.STUDENT,
    isActive: true,
  })
    .select('name email phone enrollmentNumber batch profilePicture courseStatus')
    .populate('batch', 'name code')
    .sort('name')
    .lean();

  return students;
};

/**
 * Get student dashboard data
 * @param {string} studentId - Student ID
 */
const getStudentDashboard = async (studentId) => {
  const student = await User.findById(studentId)
    .populate('branch', 'name code')
    .populate('batch', 'name code course startDate endDate timing');

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  // Get attendance stats
  const attendanceStats = await Attendance.getStudentStats(studentId, student.batch);

  // Get payment info
  const payment = await PaymentRecord.findOne({
    student: studentId,
    batch: student.batch,
  }).select('totalAmount totalPaid balance status');

  // Get recent attendance
  const recentAttendance = await Attendance.find({
    student: studentId,
    batch: student.batch,
  })
    .sort('-date')
    .limit(10)
    .lean();

  // Get pending/approved leaves
  const leaves = await LeaveRequest.find({
    student: studentId,
    status: { $in: ['pending', 'approved'] },
  })
    .sort('-createdAt')
    .limit(5)
    .lean();

  return {
    student: {
      name: student.name,
      email: student.email,
      enrollmentNumber: student.enrollmentNumber,
      branch: student.branch,
      batch: student.batch,
      courseStatus: student.courseStatus,
      profilePicture: student.profilePicture,
    },
    attendance: {
      stats: attendanceStats,
      recent: recentAttendance,
    },
    payment: payment || { totalAmount: 0, totalPaid: 0, balance: 0, status: 'pending' },
    leaves,
  };
};

/**
 * Update student course status
 * @param {string} studentId - Student ID
 * @param {string} status - New course status
 * @param {string} certifiedBy - ID of certifying user (if certified)
 */
const updateCourseStatus = async (studentId, status, certifiedBy = null) => {
  const student = await User.findOne({
    _id: studentId,
    role: ROLES.STUDENT,
  });

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  student.courseStatus = status;

  if (status === COURSE_STATUS.CERTIFIED && certifiedBy) {
    student.certifiedDate = new Date();
    student.certifiedBy = certifiedBy;
  }

  await student.save();

  return student;
};

/**
 * Transfer student to another batch
 * @param {string} studentId - Student ID
 * @param {string} newBatchId - New batch ID
 * @param {string} transferredBy - ID of user making transfer
 */
const transferStudent = async (studentId, newBatchId, transferredBy) => {
  const student = await User.findOne({
    _id: studentId,
    role: ROLES.STUDENT,
  });

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  const newBatch = await Batch.findById(newBatchId);
  if (!newBatch || !newBatch.isActive) {
    throw ApiError.notFound('Target batch not found or inactive');
  }

  // Check capacity
  const hasSlots = await newBatch.hasAvailableSlots();
  if (!hasSlots) {
    throw ApiError.badRequest('Target batch is full');
  }

  // Update student
  const oldBatchId = student.batch;
  student.batch = newBatchId;
  student.branch = newBatch.branch;
  await student.save();

  return {
    student,
    transfer: {
      from: oldBatchId,
      to: newBatchId,
      transferredBy,
      transferredAt: new Date(),
    },
  };
};

/**
 * Get student statistics
 * @param {string} branchId - Optional branch filter
 */
const getStudentStats = async (branchId = null) => {
  const matchStage = { role: ROLES.STUDENT };

  if (branchId) {
    matchStage.branch = branchId;
  }

  const stats = await User.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$courseStatus',
        count: { $sum: 1 },
      },
    },
  ]);

  const result = {
    total: 0,
    byStatus: {},
  };

  stats.forEach((stat) => {
    result.total += stat.count;
    result.byStatus[stat._id] = stat.count;
  });

  // Add active/inactive counts
  const activeCount = await User.countDocuments({
    ...matchStage,
    isActive: true,
  });

  result.active = activeCount;
  result.inactive = result.total - activeCount;

  return result;
};

/**
 * Get low attendance students
 * @param {string} batchId - Batch ID
 * @param {number} threshold - Attendance threshold percentage
 */
const getLowAttendanceStudents = async (batchId, threshold = 75) => {
  return Attendance.getLowAttendanceStudents(batchId, threshold);
};

/**
 * Bulk update students
 * @param {string[]} studentIds - Array of student IDs
 * @param {Object} updateData - Data to update
 */
const bulkUpdateStudents = async (studentIds, updateData) => {
  // Prevent updating sensitive fields
  const forbiddenFields = [
    'password',
    'passwordHistory',
    'twoFactorSecret',
    'role',
    'authProvider',
    'googleId',
    'enrollmentNumber',
  ];

  forbiddenFields.forEach((field) => {
    delete updateData[field];
  });

  const result = await User.updateMany(
    {
      _id: { $in: studentIds },
      role: ROLES.STUDENT,
    },
    { $set: updateData }
  );

  return {
    matched: result.matchedCount,
    modified: result.modifiedCount,
  };
};

module.exports = {
  registerStudent,
  getStudents,
  getStudentById,
  getStudentByEnrollment,
  updateStudent,
  getStudentsByBatch,
  getStudentsByBranch,
  getStudentDashboard,
  updateCourseStatus,
  transferStudent,
  getStudentStats,
  getLowAttendanceStudents,
  bulkUpdateStudents,
};