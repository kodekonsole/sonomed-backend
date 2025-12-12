/**
 * Routes Index
 * Central export and mounting for all routes
 */

const express = require('express');
const router = express.Router();

// Import routes
const authRoutes = require('./auth.routes');
const googleRoutes = require('./google.routes');
const userRoutes = require('./user.routes');
const studentRoutes = require('./student.routes');
const branchRoutes = require('./branch.routes');
const batchRoutes = require('./batch.routes');
const attendanceRoutes = require('./attendance.routes');
const leaveRoutes = require('./leave.routes');
const paymentRoutes = require('./payment.routes');
const fileRoutes = require('./file.routes');
const notificationRoutes = require('./notification.routes');

// Mount routes
router.use('/auth', authRoutes);
router.use('/auth/google', googleRoutes);
router.use('/users', userRoutes);
router.use('/students', studentRoutes);
router.use('/branches', branchRoutes);
router.use('/batches', batchRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/leaves', leaveRoutes);
router.use('/payments', paymentRoutes);
router.use('/files', fileRoutes);
router.use('/notifications', notificationRoutes);

// Health check endpoint
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'SONOMED API is healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API info route
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'SONOMED Education Management System API',
    version: '1.0.0',
    documentation: '/api/docs',
    endpoints: {
      auth: {
        base: '/api/auth',
        routes: [
          'POST /api/auth/login',
          'POST /api/auth/logout',
          'POST /api/auth/logout-all',
          'POST /api/auth/refresh',
          'GET /api/auth/me',
          'POST /api/auth/change-password',
          'POST /api/auth/forgot-password',
          'POST /api/auth/reset-password',
          'POST /api/auth/register (Admin)',
          'POST /api/auth/2fa/setup',
          'POST /api/auth/2fa/enable',
          'POST /api/auth/2fa/disable',
          'POST /api/auth/2fa/verify',
          'POST /api/auth/2fa/backup-codes',
        ],
      },
      google: {
        base: '/api/auth/google',
        routes: [
          'GET /api/auth/google',
          'GET /api/auth/google/callback',
          'POST /api/auth/google/token',
        ],
      },
      users: {
        base: '/api/users',
        routes: [
          'GET /api/users',
          'GET /api/users/stats',
          'GET /api/users/search',
          'GET /api/users/teachers',
          'GET /api/users/by-role/:role',
          'GET /api/users/:id',
          'POST /api/users',
          'PUT /api/users/:id',
          'DELETE /api/users/:id',
          'POST /api/users/:id/activate',
          'POST /api/users/:id/unlock',
          'PATCH /api/users/:id/role',
          'PATCH /api/users/:id/branch',
        ],
      },
      students: {
        base: '/api/students',
        routes: [
          'GET /api/students',
          'GET /api/students/stats',
          'GET /api/students/dashboard',
          'GET /api/students/by-batch/:batchId',
          'GET /api/students/by-branch/:branchId',
          'GET /api/students/low-attendance/:batchId',
          'GET /api/students/enrollment/:enrollmentNumber',
          'GET /api/students/:id',
          'POST /api/students',
          'PUT /api/students/:id',
          'PATCH /api/students/:id/course-status',
          'POST /api/students/:id/transfer',
          'POST /api/students/bulk-update',
        ],
      },
      branches: {
        base: '/api/branches',
        routes: [
          'GET /api/branches',
          'GET /api/branches/active',
          'GET /api/branches/stats',
          'GET /api/branches/:id',
          'GET /api/branches/:id/stats',
          'GET /api/branches/:id/staff',
          'GET /api/branches/:id/students-by-batch',
          'POST /api/branches',
          'PUT /api/branches/:id',
          'DELETE /api/branches/:id',
          'POST /api/branches/:id/activate',
        ],
      },
      batches: {
        base: '/api/batches',
        routes: [
          'GET /api/batches',
          'GET /api/batches/current',
          'GET /api/batches/by-branch/:branchId',
          'GET /api/batches/by-teacher/:teacherId',
          'GET /api/batches/my-batches',
          'GET /api/batches/:id',
          'GET /api/batches/:id/stats',
          'GET /api/batches/:id/schedule',
          'POST /api/batches',
          'PUT /api/batches/:id',
          'PATCH /api/batches/:id/schedule',
          'DELETE /api/batches/:id',
          'POST /api/batches/:id/activate',
          'POST /api/batches/:id/teachers/:teacherId',
          'DELETE /api/batches/:id/teachers/:teacherId',
        ],
      },
      attendance: {
        base: '/api/attendance',
        routes: [
          'POST /api/attendance/mark',
          'GET /api/attendance/batch/:batchId',
          'GET /api/attendance/student/:studentId',
          'GET /api/attendance/student/:studentId/stats',
          'GET /api/attendance/my-attendance',
          'GET /api/attendance/my-stats',
          'GET /api/attendance/monthly-chart/:studentId',
          'GET /api/attendance/today-overview',
          'GET /api/attendance/low-attendance/:batchId',
          'GET /api/attendance/report/:batchId',
          'GET /api/attendance/branch-summary/:branchId',
          'PUT /api/attendance/:id',
          'DELETE /api/attendance/:id',
        ],
      },
      leaves: {
        base: '/api/leaves',
        routes: [
          'GET /api/leaves',
          'GET /api/leaves/pending',
          'GET /api/leaves/my-leaves',
          'GET /api/leaves/my-stats',
          'GET /api/leaves/upcoming/:batchId',
          'GET /api/leaves/calendar/:batchId',
          'GET /api/leaves/in-range/:batchId',
          'GET /api/leaves/type-stats',
          'GET /api/leaves/student/:studentId',
          'GET /api/leaves/student/:studentId/stats',
          'GET /api/leaves/:id',
          'POST /api/leaves',
          'POST /api/leaves/:id/approve',
          'POST /api/leaves/:id/reject',
          'DELETE /api/leaves/:id',
          'POST /api/leaves/bulk-approve',
        ],
      },
      payments: {
        base: '/api/payments',
        routes: [
          'GET /api/payments/fee-structures',
          'GET /api/payments/fee-structures/applicable',
          'POST /api/payments/fee-structures',
          'PUT /api/payments/fee-structures/:id',
          'DELETE /api/payments/fee-structures/:id',
          'GET /api/payments',
          'GET /api/payments/overdue',
          'GET /api/payments/pending-collections',
          'GET /api/payments/collection-summary',
          'GET /api/payments/stats',
          'GET /api/payments/my-payment',
          'GET /api/payments/student/:studentId',
          'POST /api/payments',
          'POST /api/payments/:id/record-payment',
          'POST /api/payments/:id/apply-late-fee',
          'POST /api/payments/:id/waive-late-fee',
          'POST /api/payments/:id/apply-discount',
          'POST /api/payments/:id/reconfigure-installments',
          'POST /api/payments/send-reminders',
          'POST /api/payments/update-overdue',
        ],
      },
      files: {
        base: '/api/files',
        routes: [
          'GET /api/files/materials',
          'GET /api/files/materials/my-materials',
          'GET /api/files/materials/popular',
          'GET /api/files/materials/recent',
          'GET /api/files/materials/search',
          'GET /api/files/subjects',
          'GET /api/files/topics/:subject',
          'GET /api/files/tags',
          'GET /api/files/materials/:id',
          'GET /api/files/materials/:id/download',
          'POST /api/files/materials',
          'PUT /api/files/materials/:id',
          'DELETE /api/files/materials/:id',
          'POST /api/files/profile-picture',
          'POST /api/files/documents/:category',
        ],
      },
      notifications: {
        base: '/api/notifications',
        routes: [
          'GET /api/notifications',
          'GET /api/notifications/unread-count',
          'GET /api/notifications/recent/:type',
          'GET /api/notifications/:id',
          'POST /api/notifications',
          'POST /api/notifications/send-to-all',
          'POST /api/notifications/send-to-branch/:branchId',
          'POST /api/notifications/send-to-batch/:batchId',
          'POST /api/notifications/send-to-users',
          'POST /api/notifications/class-cancelled',
          'PUT /api/notifications/:id/read',
          'PUT /api/notifications/read-all',
          'DELETE /api/notifications/:id',
        ],
      },
    },
  });
});

module.exports = router;