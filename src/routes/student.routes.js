/**
 * Student Routes
 * Routes for student-specific operations
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  branchAdminOrAbove,
  teacherOrAbove,
  studentsOnly,
  branchAccess,
} = require('../middleware/auth.middleware');

const { apiLimiter, registrationLimiter } = require('../middleware/rateLimiter.middleware');

const {
  studentRegistrationValidation,
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const studentService = require('../services/student.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   GET /api/students
 * @desc    Get all students with filters
 * @access  Teacher+
 */
router.get(
  '/',
  authenticate,
  teacherOrAbove,
  paginationQuery,
     
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/students/stats
 * @desc    Get student statistics
 * @access  Branch Admin+
 */
router.get(
  '/stats',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
    const stats = await studentService.getStudentStats(branchId);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/students/dashboard
 * @desc    Get student dashboard data
 * @access  Student only (self)
 */
router.get(
  '/dashboard',
  authenticate,
  studentsOnly,
  catchAsync(async (req, res) => {
    const dashboard = await studentService.getStudentDashboard(req.user.id);

    res.json({
      success: true,
      data: dashboard,
    });
  })
);

/**
 * @route   GET /api/students/by-batch/:batchId
 * @desc    Get students by batch
 * @access  Teacher+
 */
router.get(
  '/by-batch/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
     
  catchAsync(async (req, res) => {
    const students = await studentService.getStudentsByBatch(req.params.batchId);

    res.json({
      success: true,
      data: students,
    });
  })
);

/**
 * @route   GET /api/students/by-branch/:branchId
 * @desc    Get students by branch
 * @access  Branch Admin+
 */
router.get(
  '/by-branch/:branchId',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('branchId'),
     
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/students/low-attendance/:batchId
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
    const students = await studentService.getLowAttendanceStudents(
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
 * @route   GET /api/students/enrollment/:enrollmentNumber
 * @desc    Get student by enrollment number
 * @access  Teacher+
 */
router.get(
  '/enrollment/:enrollmentNumber',
  authenticate,
  teacherOrAbove,
  catchAsync(async (req, res) => {
    const student = await studentService.getStudentByEnrollment(req.params.enrollmentNumber);

    res.json({
      success: true,
      data: student,
    });
  })
);

/**
 * @route   GET /api/students/:id
 * @desc    Get student by ID
 * @access  Teacher+ or Self
 */
router.get(
  '/:id',
  authenticate,
  mongoIdParam('id'),
     
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/students
 * @desc    Register new student
 * @access  Branch Admin+
 */
router.post(
  '/',
  authenticate,
  branchAdminOrAbove,
  registrationLimiter,
  studentRegistrationValidation,
     
  auditAction('student_registered'),
  catchAsync(async (req, res) => {
    const student = await studentService.registerStudent(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'Student registered successfully',
      data: student,
    });
  })
);

/**
 * @route   PUT /api/students/:id
 * @desc    Update student details
 * @access  Branch Admin+ or Self (limited fields)
 */
router.put(
  '/:id',
  authenticate,
  mongoIdParam('id'),
     
  auditAction('student_updated'),
  catchAsync(async (req, res) => {
    // Students can only update limited fields
    if (req.user.role === 'student') {
      if (req.params.id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Access denied',
        });
      }

      // Limit fields students can update
      const allowedFields = ['phone', 'address', 'city', 'state', 'pincode', 'emergencyContactName', 'emergencyContactPhone'];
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
  })
);

/**
 * @route   PATCH /api/students/:id/course-status
 * @desc    Update student course status
 * @access  Branch Admin+
 */
router.patch(
  '/:id/course-status',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
     
  auditAction('course_status_updated'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/students/:id/transfer
 * @desc    Transfer student to another batch
 * @access  Branch Admin+
 */
router.post(
  '/:id/transfer',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
     
  auditAction('student_transferred'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/students/bulk-update
 * @desc    Bulk update students
 * @access  Branch Admin+
 */
router.post(
  '/bulk-update',
  authenticate,
  branchAdminOrAbove,
  auditAction('students_bulk_updated'),
  catchAsync(async (req, res) => {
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
  })
);

module.exports = router;