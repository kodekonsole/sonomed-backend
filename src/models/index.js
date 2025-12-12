/**
 * Models Index
 * Central export for all Mongoose models
 */

const User = require('./User');
const Branch = require('./Branch');
const Batch = require('./Batch');
const Attendance = require('./Attendance');
const LeaveRequest = require('./LeaveRequest');
const StudyMaterial = require('./StudyMaterial');
const FeeStructure = require('./FeeStructure');
const PaymentRecord = require('./PaymentRecord');
const Notification = require('./Notification');
const AuditLog = require('./AuditLog');
const RefreshToken = require('./RefreshToken');

module.exports = {
  User,
  Branch,
  Batch,
  Attendance,
  LeaveRequest,
  StudyMaterial,
  FeeStructure,
  PaymentRecord,
  Notification,
  AuditLog,
  RefreshToken,
};
