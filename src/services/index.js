/**
 * Services Index
 * Central export for all services
 */

const authService = require('./auth.service');
const emailService = require('./email.service');
const userService = require('./user.service');
const studentService = require('./student.service');
const branchService = require('./branch.service');
const batchService = require('./batch.service');
const attendanceService = require('./attendance.service');
const leaveService = require('./leave.service');
const paymentService = require('./payment.service');
const fileService = require('./file.service');
const notificationService = require('./notification.service');

module.exports = {
  authService,
  emailService,
  userService,
  studentService,
  branchService,
  batchService,
  attendanceService,
  leaveService,
  paymentService,
  fileService,
  notificationService,
};