/**
 * Student Controller
 * Handles student-specific operations
 */

const studentService = require('../services/student.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Get all students with filters
 * @route   GET /api/students
 * @access  Teacher+
 */
const getStudents = catchAsync(async (req, res) => {
  const { page, limit, sort, branch, batch, courseStatus, isActive, search } = req.query;

  // Branch-level filtering
  const filters = { batch, courseStatus, isActive, search };
  if (req.user.role === 'branch_admin' || req.user.role === 'teacher') {
    filters.branch = req.user.branch;
  } else if (branch) {
    filters.branch = branch;
  }

  const result = await studentService.getStudents(filters, { page, limit, sort });

  res.json({
    success: true,
    data: result.students,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get student statistics
 * @route   GET /api/students/stats
 * @access  Branch Admin+
 */
const getStudentStats = catchAsync(async (req, res) => {
  const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
  const stats = await studentService.getStudentStats(branchId);

  res.json({
    success: true,
    data: stats,
  });
});

/**
 * @desc    Get student dashboard data
 * @route   GET /api/students/dashboard
 * @access  Student only (self)
 */
const getStudentDashboard = catchAsync(async (req, res) => {
  const dashboard = await studentService.getStudentDashboard(req.user.id);

  res.json({
    success: true,
    data: dashboard,
  });
});

/**
 * @desc    Get students by batch
 * @route   GET /api/students/by-batch/:batchId
 * @access  Teacher+
 */
const getStudentsByBatch = catchAsync(async (req, res) => {
  const students = await studentService.getStudentsByBatch(req.params.batchId);

  res.json({
    success: true,
    data: students,
  });
});

/**
 * @desc    Get students by branch
 * @route   GET /api/students/by-branch/:branchId
 * @access  Branch Admin+
 */
const getStudentsByBranch = catchAsync(async (req, res) => {
  // Branch admins can only see their own branch
  if (req.user.role === 'branch_admin' && req.params.branchId !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  const students = await studentService.getStudentsByBranch(req.params.branchId);

  res.json({
    success: true,
    data: students,
  });
});

/**
 * @desc    Get students with low attendance
 * @route   GET /api/students/low-attendance/:batchId
 * @access  Teacher+
 */
const getLowAttendanceStudents = catchAsync(async (req, res) => {
  const { threshold } = req.query;
  const students = await studentService.getLowAttendanceStudents(
    req.params.batchId,
    threshold ? parseInt(threshold) : 75
  );

  res.json({
    success: true,
    data: students,
  });
});

/**
 * @desc    Get student by enrollment number
 * @route   GET /api/students/enrollment/:enrollmentNumber
 * @access  Teacher+
 */
const getStudentByEnrollment = catchAsync(async (req, res) => {
  const student = await studentService.getStudentByEnrollment(req.params.enrollmentNumber);

  res.json({
    success: true,
    data: student,
  });
});

/**
 * @desc    Get student by ID
 * @route   GET /api/students/:id
 * @access  Teacher+ or Self
 */
const getStudentById = catchAsync(async (req, res) => {
  // Students can only view their own profile
  if (req.user.role === 'student' && req.params.id !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Access denied',
    });
  }

  const student = await studentService.getStudentById(req.params.id);

  res.json({
    success: true,
    data: student,
  });
});

/**
 * @desc    Register new student
 * @route   POST /api/students
 * @access  Branch Admin+
 */
const registerStudent = catchAsync(async (req, res) => {
  const student = await studentService.registerStudent(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Student registered successfully',
    data: student,
  });
});

/**
 * @desc    Update student details
 * @route   PUT /api/students/:id
 * @access  Branch Admin+ or Self (limited fields)
 */
const updateStudent = catchAsync(async (req, res) => {
  // Students can only update limited fields
  if (req.user.role === 'student') {
    if (req.params.id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }

    // Limit fields students can update
    const allowedFields = [
      'phone',
      'address',
      'city',
      'state',
      'pincode',
      'emergencyContactName',
      'emergencyContactPhone',
    ];
    const updateData = {};
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });

    const student = await studentService.updateStudent(req.params.id, updateData);
    return res.json({
      success: true,
      message: 'Profile updated successfully',
      data: student,
    });
  }

  // Staff can update all fields
  const student = await studentService.updateStudent(req.params.id, req.body);

  res.json({
    success: true,
    message: 'Student updated successfully',
    data: student,
  });
});

/**
 * @desc    Update student course status
 * @route   PATCH /api/students/:id/course-status
 * @access  Branch Admin+
 */
const updateCourseStatus = catchAsync(async (req, res) => {
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({
      success: false,
      message: 'Status is required',
    });
  }

  const student = await studentService.updateCourseStatus(
    req.params.id,
    status,
    status === 'certified' ? req.user.id : null
  );

  res.json({
    success: true,
    message: 'Course status updated successfully',
    data: student,
  });
});

/**
 * @desc    Transfer student to another batch
 * @route   POST /api/students/:id/transfer
 * @access  Branch Admin+
 */
const transferStudent = catchAsync(async (req, res) => {
  const { batchId } = req.body;

  if (!batchId) {
    return res.status(400).json({
      success: false,
      message: 'Target batch ID is required',
    });
  }

  const result = await studentService.transferStudent(req.params.id, batchId, req.user.id);

  res.json({
    success: true,
    message: 'Student transferred successfully',
    data: result,
  });
});

/**
 * @desc    Bulk update students
 * @route   POST /api/students/bulk-update
 * @access  Branch Admin+
 */
const bulkUpdateStudents = catchAsync(async (req, res) => {
  const { studentIds, updateData } = req.body;

  if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Student IDs array is required',
    });
  }

  if (!updateData || Object.keys(updateData).length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Update data is required',
    });
  }

  const result = await studentService.bulkUpdateStudents(studentIds, updateData);

  res.json({
    success: true,
    message: `${result.modified} students updated successfully`,
    data: result,
  });
});

module.exports = {
  getStudents,
  getStudentStats,
  getStudentDashboard,
  getStudentsByBatch,
  getStudentsByBranch,
  getLowAttendanceStudents,
  getStudentByEnrollment,
  getStudentById,
  registerStudent,
  updateStudent,
  updateCourseStatus,
  transferStudent,
  bulkUpdateStudents,
};