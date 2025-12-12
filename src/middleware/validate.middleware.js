/**
 * Validation Middleware
 * Input validation using express-validator
 */

const { body, param, query, validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');
const { ROLES, GENDERS, LEAVE_TYPES, PAYMENT_METHODS, ATTENDANCE_STATUS } = require('../config/constants');

/**
 * Handle validation errors
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(err => ({
      field: err.path,
      message: err.msg,
      value: err.value,
    }));

    return next(ApiError.validation(formattedErrors));
  }
  
  next();
};

// ==================== Auth Validations ====================

const loginValidation = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  body('password')
    .notEmpty().withMessage('Password is required'),
  validate,
];

const registerValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
    .withMessage('Password must contain uppercase, lowercase, number and special character'),
  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Invalid phone number'),
  body('role')
    .optional()
    .isIn(Object.values(ROLES))
    .withMessage('Invalid role'),
  validate,
];

const changePasswordValidation = [
  body('currentPassword')
    .notEmpty().withMessage('Current password is required'),
  body('newPassword')
    .notEmpty().withMessage('New password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
    .withMessage('Password must contain uppercase, lowercase, number and special character'),
  body('confirmPassword')
    .notEmpty().withMessage('Confirm password is required')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Passwords do not match');
      }
      return true;
    }),
  validate,
];

const forgotPasswordValidation = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  validate,
];

const resetPasswordValidation = [
  body('token')
    .notEmpty().withMessage('Reset token is required'),
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
    .withMessage('Password must contain uppercase, lowercase, number and special character'),
  validate,
];

const verify2FAValidation = [
  body('code')
    .notEmpty().withMessage('2FA code is required')
    .isLength({ min: 6, max: 6 }).withMessage('2FA code must be 6 digits')
    .isNumeric().withMessage('2FA code must be numeric'),
  validate,
];

// ==================== User Validations ====================

const createUserValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  body('role')
    .notEmpty().withMessage('Role is required')
    .isIn(Object.values(ROLES)).withMessage('Invalid role'),
  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Invalid phone number'),
  body('branch')
    .optional()
    .isMongoId().withMessage('Invalid branch ID'),
  body('batch')
    .optional()
    .isMongoId().withMessage('Invalid batch ID'),
  validate,
];

const updateUserValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('phone')
    .optional()
    .trim()
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Invalid phone number'),
  body('gender')
    .optional()
    .isIn(Object.values(GENDERS)).withMessage('Invalid gender'),
  body('dateOfBirth')
    .optional()
    .isISO8601().withMessage('Invalid date format'),
  body('address')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Address cannot exceed 500 characters'),
  validate,
];

// ==================== Student Validations ====================

const studentRegistrationValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Invalid email format')
    .normalizeEmail(),
  body('phone')
    .notEmpty().withMessage('Phone is required')
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Invalid phone number'),
  body('mbbsRegistrationNumber')
    .notEmpty().withMessage('MBBS registration number is required')
    .trim(),
  body('medicalInstitution')
    .notEmpty().withMessage('Medical institution is required')
    .trim()
    .isLength({ max: 200 }).withMessage('Institution name cannot exceed 200 characters'),
  body('branch')
    .notEmpty().withMessage('Branch is required')
    .isMongoId().withMessage('Invalid branch ID'),
  body('batch')
    .notEmpty().withMessage('Batch is required')
    .isMongoId().withMessage('Invalid batch ID'),
  validate,
];

// ==================== Branch Validations ====================

const branchValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Branch name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('code')
    .trim()
    .notEmpty().withMessage('Branch code is required')
    .isLength({ min: 2, max: 10 }).withMessage('Code must be 2-10 characters')
    .matches(/^[A-Za-z]+$/).withMessage('Code must contain only letters'),
  body('address.city')
    .optional()
    .trim()
    .isLength({ max: 100 }).withMessage('City cannot exceed 100 characters'),
  body('address.state')
    .optional()
    .trim()
    .isLength({ max: 100 }).withMessage('State cannot exceed 100 characters'),
  body('phone')
    .optional()
    .matches(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/)
    .withMessage('Invalid phone number'),
  body('email')
    .optional()
    .isEmail().withMessage('Invalid email format'),
  validate,
];

// ==================== Batch Validations ====================

const batchValidation = [
  body('name')
    .trim()
    .notEmpty().withMessage('Batch name is required')
    .isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('code')
    .trim()
    .notEmpty().withMessage('Batch code is required')
    .isLength({ min: 2, max: 20 }).withMessage('Code must be 2-20 characters'),
  body('branch')
    .notEmpty().withMessage('Branch is required')
    .isMongoId().withMessage('Invalid branch ID'),
  body('course')
    .trim()
    .notEmpty().withMessage('Course name is required')
    .isLength({ max: 100 }).withMessage('Course name cannot exceed 100 characters'),
  body('startDate')
    .notEmpty().withMessage('Start date is required')
    .isISO8601().withMessage('Invalid date format'),
  body('endDate')
    .optional()
    .isISO8601().withMessage('Invalid date format'),
  body('maxStudents')
    .optional()
    .isInt({ min: 1, max: 500 }).withMessage('Max students must be between 1 and 500'),
  body('teachers')
    .optional()
    .isArray().withMessage('Teachers must be an array'),
  body('teachers.*')
    .optional()
    .isMongoId().withMessage('Invalid teacher ID'),
  validate,
];

// ==================== Attendance Validations ====================

const attendanceValidation = [
  body('batch')
    .notEmpty().withMessage('Batch is required')
    .isMongoId().withMessage('Invalid batch ID'),
  body('date')
    .notEmpty().withMessage('Date is required')
    .isISO8601().withMessage('Invalid date format'),
  body('attendance')
    .isArray({ min: 1 }).withMessage('Attendance records required'),
  body('attendance.*.studentId')
    .notEmpty().withMessage('Student ID is required')
    .isMongoId().withMessage('Invalid student ID'),
  body('attendance.*.status')
    .notEmpty().withMessage('Status is required')
    .isIn(Object.values(ATTENDANCE_STATUS)).withMessage('Invalid attendance status'),
  body('attendance.*.remarks')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Remarks cannot exceed 500 characters'),
  validate,
];

// ==================== Leave Validations ====================

const leaveRequestValidation = [
  body('startDate')
    .notEmpty().withMessage('Start date is required')
    .isISO8601().withMessage('Invalid date format'),
  body('endDate')
    .notEmpty().withMessage('End date is required')
    .isISO8601().withMessage('Invalid date format')
    .custom((value, { req }) => {
      if (new Date(value) < new Date(req.body.startDate)) {
        throw new Error('End date must be on or after start date');
      }
      return true;
    }),
  body('reason')
    .trim()
    .notEmpty().withMessage('Reason is required')
    .isLength({ max: 500 }).withMessage('Reason cannot exceed 500 characters'),
  body('type')
    .optional()
    .isIn(Object.values(LEAVE_TYPES)).withMessage('Invalid leave type'),
  validate,
];

// ==================== Payment Validations ====================

const paymentRecordValidation = [
  body('installmentNumber')
    .notEmpty().withMessage('Installment number is required')
    .isInt({ min: 1 }).withMessage('Invalid installment number'),
  body('amount')
    .notEmpty().withMessage('Amount is required')
    .isFloat({ min: 0 }).withMessage('Amount must be positive'),
  body('paymentMethod')
    .notEmpty().withMessage('Payment method is required')
    .isIn(Object.values(PAYMENT_METHODS)).withMessage('Invalid payment method'),
  body('transactionRef')
    .optional()
    .trim()
    .isLength({ max: 100 }).withMessage('Transaction ref cannot exceed 100 characters'),
  body('remarks')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Remarks cannot exceed 500 characters'),
  validate,
];

// ==================== Common Param Validations ====================

const mongoIdParam = (paramName = 'id') => [
  param(paramName)
    .isMongoId().withMessage(`Invalid ${paramName}`),
  validate,
];

const paginationQuery = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('sort')
    .optional()
    .trim(),
  validate,
];

module.exports = {
  validate,
  // Auth
  loginValidation,
  registerValidation,
  changePasswordValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  verify2FAValidation,
  // User
  createUserValidation,
  updateUserValidation,
  // Student
  studentRegistrationValidation,
  // Branch
  branchValidation,
  // Batch
  batchValidation,
  // Attendance
  attendanceValidation,
  // Leave
  leaveRequestValidation,
  // Payment
  paymentRecordValidation,
  // Common
  mongoIdParam,
  paginationQuery,
};