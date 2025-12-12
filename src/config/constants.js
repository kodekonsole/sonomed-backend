/**
 * Application Constants
 * Centralized constants used throughout the application
 */

// User Roles
const ROLES = {
  STUDENT: 'student',
  TEACHER: 'teacher',
  ACCOUNTS: 'accounts',
  BRANCH_ADMIN: 'branch_admin',
  SUPER_ADMIN: 'super_admin',
};

// Role hierarchy for permission checks
const ROLE_HIERARCHY = {
  [ROLES.SUPER_ADMIN]: 5,
  [ROLES.BRANCH_ADMIN]: 4,
  [ROLES.ACCOUNTS]: 3,
  [ROLES.TEACHER]: 2,
  [ROLES.STUDENT]: 1,
};

// Authentication providers
const AUTH_PROVIDERS = {
  LOCAL: 'local',
  GOOGLE: 'google',
};

// Attendance statuses
const ATTENDANCE_STATUS = {
  PRESENT: 'present',
  ABSENT: 'absent',
  LATE: 'late',
  EXCUSED: 'excused',
};

// Leave types
const LEAVE_TYPES = {
  SICK: 'sick',
  PERSONAL: 'personal',
  FAMILY: 'family',
  OTHER: 'other',
};

// Leave request statuses
const LEAVE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

// Course statuses for students
const COURSE_STATUS = {
  ONGOING: 'ongoing',
  COMPLETED: 'completed',
  CERTIFIED: 'certified',
  NOT_CERTIFIED: 'not_certified',
  DROPPED: 'dropped',
};

// Payment statuses
const PAYMENT_STATUS = {
  PENDING: 'pending',
  PARTIAL: 'partial',
  PAID: 'paid',
  COMPLETED: 'completed',
  OVERDUE: 'overdue',
};

// Payment methods
const PAYMENT_METHODS = {
  CASH: 'cash',
  UPI: 'upi',
  BANK_TRANSFER: 'bank_transfer',
  CHEQUE: 'cheque',
  OTHER: 'other',
};

// Notification types
const NOTIFICATION_TYPES = {
  CLASS_CANCELLED: 'class_cancelled',
  CLASS_RESCHEDULED: 'class_rescheduled',
  NEW_MATERIAL: 'new_material',
  PAYMENT_REMINDER: 'payment_reminder',
  PAYMENT_RECEIVED: 'payment_received',
  LEAVE_APPROVED: 'leave_approved',
  LEAVE_REJECTED: 'leave_rejected',
  GENERAL: 'general',
  ANNOUNCEMENT: 'announcement',
};

// Notification target types
const NOTIFICATION_TARGET_TYPES = {
  ALL: 'all',
  BRANCH: 'branch',
  BATCH: 'batch',
  INDIVIDUAL: 'individual',
};

// Audit log events
const AUDIT_EVENTS = {
  // Auth Events
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILED: 'LOGIN_FAILED',
  LOGOUT: 'LOGOUT',
  GOOGLE_LOGIN: 'GOOGLE_LOGIN',
  PASSWORD_CHANGE: 'PASSWORD_CHANGE',
  PASSWORD_RESET: 'PASSWORD_RESET',
  TWO_FA_SETUP: '2FA_SETUP',
  TWO_FA_VERIFIED: '2FA_VERIFIED',
  // Security Events
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  BRUTE_FORCE_ATTEMPT: 'BRUTE_FORCE_ATTEMPT',
  INVALID_TOKEN: 'INVALID_TOKEN',
  SESSION_HIJACK_ATTEMPT: 'SESSION_HIJACK_ATTEMPT',
  RATE_LIMITED: 'RATE_LIMITED',
  UNAUTHORIZED_ACCESS: 'UNAUTHORIZED_ACCESS',
  // Data Events
  USER_CREATED: 'USER_CREATED',
  USER_UPDATED: 'USER_UPDATED',
  PAYMENT_RECORDED: 'PAYMENT_RECORDED',
  ATTENDANCE_MARKED: 'ATTENDANCE_MARKED',
  STUDENT_CERTIFIED: 'STUDENT_CERTIFIED',
  FILE_UPLOADED: 'FILE_UPLOADED',
};

// Audit log severity levels
const AUDIT_SEVERITY = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical',
};

// Gender options
const GENDERS = {
  MALE: 'male',
  FEMALE: 'female',
  OTHER: 'other',
};

// Days of the week
const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

// MinIO buckets
const MINIO_BUCKETS = {
  STUDY_MATERIALS: process.env.MINIO_BUCKET_MATERIALS || 'study-materials',
  PROFILE_PICTURES: process.env.MINIO_BUCKET_PROFILES || 'profile-pictures',
  DOCUMENTS: process.env.MINIO_BUCKET_DOCUMENTS || 'documents',
};

// File upload constraints
const FILE_UPLOAD = {
  MAX_SIZE: parseInt(process.env.MAX_FILE_SIZE_MB || '10', 10) * 1024 * 1024, // Convert to bytes
  ALLOWED_MIME_TYPES: {
    // Documents
    'application/pdf': 'pdf',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    // Images
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
  },
  ALLOWED_EXTENSIONS: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'gif', 'webp'],
};

// Password requirements
const PASSWORD_REQUIREMENTS = {
  MIN_LENGTH: 8,
  MAX_LENGTH: 128,
  REQUIRE_UPPERCASE: true,
  REQUIRE_LOWERCASE: true,
  REQUIRE_NUMBER: true,
  REQUIRE_SPECIAL: true,
  HISTORY_COUNT: 5, // Prevent reuse of last 5 passwords
};

// Security settings
const SECURITY = {
  MAX_LOGIN_ATTEMPTS: 5,
  LOCK_TIME_MINUTES: 30,
  MAX_SESSIONS_PER_USER: parseInt(process.env.MAX_SESSIONS_PER_USER || '3', 10),
  BCRYPT_ROUNDS: 12,
  PRESIGNED_URL_EXPIRY: 3600, // 1 hour in seconds
};

// Pagination defaults
const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100,
};

// HTTP Status Codes (commonly used)
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

// Token types
const TOKEN_TYPES = {
  ACCESS: 'access',
  REFRESH: 'refresh',
  PASSWORD_RESET: 'password_reset',
  EMAIL_VERIFICATION: 'email_verification',
};

// Regex patterns
const REGEX_PATTERNS = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  PHONE: /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/,
  PASSWORD: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
  ENROLLMENT_NUMBER: /^STU\d{9}$/,
  BRANCH_CODE: /^[A-Z]{2,10}$/,
  TIME_24H: /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/,
};

module.exports = {
  ROLES,
  ROLE_HIERARCHY,
  AUTH_PROVIDERS,
  ATTENDANCE_STATUS,
  LEAVE_TYPES,
  LEAVE_STATUS,
  COURSE_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHODS,
  NOTIFICATION_TYPES,
  NOTIFICATION_TARGET_TYPES,
  AUDIT_EVENTS,
  AUDIT_SEVERITY,
  GENDERS,
  DAYS_OF_WEEK,
  MINIO_BUCKETS,
  FILE_UPLOAD,
  PASSWORD_REQUIREMENTS,
  SECURITY,
  PAGINATION,
  HTTP_STATUS,
  TOKEN_TYPES,
  REGEX_PATTERNS,
};
