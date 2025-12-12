/**
 * Controllers Index
 * Central export for all controllers
 */

const authController = require('./auth.controller');
const googleController = require('./google.controller');
const userController = require('./user.controller');
const studentController = require('./student.controller');
const branchController = require('./branch.controller');
const batchController = require('./batch.controller');
const attendanceController = require('./attendance.controller');
const leaveController = require('./leave.controller');
const paymentController = require('./payment.controller');
const fileController = require('./file.controller');
const notificationController = require('./notification.controller');

module.exports = {
  authController,
  googleController,
  userController,
  studentController,
  branchController,
  batchController,
  attendanceController,
  leaveController,
  paymentController,
  fileController,
  notificationController,
};