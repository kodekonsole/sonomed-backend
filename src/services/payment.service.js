/**
 * Payment Service
 * Handles fee structures and payment records
 */

const { FeeStructure, PaymentRecord, User, Batch } = require('../models');
const { emailService } = require('./email.service');
const ApiError = require('../utils/ApiError');
const { ROLES, PAYMENT_STATUS, PAYMENT_METHODS } = require('../config/constants');
const { calculatePagination } = require('../utils/helpers');

// ==================== Fee Structure ====================

/**
 * Create fee structure
 * @param {Object} feeData - Fee structure data
 * @param {string} creatorId - Creator user ID
 */
const createFeeStructure = async (feeData, creatorId) => {
  const {
    name,
    branch,
    batch,
    totalAmount,
    description,
    defaultInstallments,
    lateFee,
  } = feeData;

  const feeStructure = await FeeStructure.create({
    name,
    branch,
    batch: batch || null,
    totalAmount,
    description,
    defaultInstallments: defaultInstallments || 1,
    lateFee: lateFee || { enabled: false },
    createdBy: creatorId,
    isActive: true,
  });

  return feeStructure.populate([
    { path: 'branch', select: 'name code' },
    { path: 'batch', select: 'name code' },
  ]);
};

/**
 * Get fee structures
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getFeeStructures = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const query = {};

  if (filters.branch) {
    query.branch = filters.branch;
  }

  if (filters.batch) {
    query.batch = filters.batch;
  }

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  const [feeStructures, total] = await Promise.all([
    FeeStructure.find(query)
      .populate('branch', 'name code')
      .populate('batch', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    FeeStructure.countDocuments(query),
  ]);

  return {
    feeStructures,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get applicable fee structure for a student
 * @param {string} branchId - Branch ID
 * @param {string} batchId - Batch ID
 */
const getApplicableFeeStructure = async (branchId, batchId) => {
  return FeeStructure.getApplicable(branchId, batchId);
};

/**
 * Update fee structure
 * @param {string} feeId - Fee structure ID
 * @param {Object} updateData - Update data
 */
const updateFeeStructure = async (feeId, updateData) => {
  const feeStructure = await FeeStructure.findByIdAndUpdate(
    feeId,
    updateData,
    { new: true, runValidators: true }
  ).populate([
    { path: 'branch', select: 'name code' },
    { path: 'batch', select: 'name code' },
  ]);

  if (!feeStructure) {
    throw ApiError.notFound('Fee structure not found');
  }

  return feeStructure;
};

/**
 * Delete fee structure
 * @param {string} feeId - Fee structure ID
 */
const deleteFeeStructure = async (feeId) => {
  // Check if any payment records use this fee structure
  const usageCount = await PaymentRecord.countDocuments({ feeStructure: feeId });

  if (usageCount > 0) {
    throw ApiError.badRequest('Cannot delete fee structure with existing payment records');
  }

  const feeStructure = await FeeStructure.findByIdAndDelete(feeId);

  if (!feeStructure) {
    throw ApiError.notFound('Fee structure not found');
  }

  return { message: 'Fee structure deleted' };
};

// ==================== Payment Records ====================

/**
 * Create payment record for a student
 * @param {Object} paymentData - Payment data
 * @param {string} creatorId - Creator user ID
 */
const createPaymentRecord = async (paymentData, creatorId) => {
  const {
    student,
    batch,
    feeStructureId,
    discount,
    installmentCount,
    customInstallments,
  } = paymentData;

  // Get student info
  const studentDoc = await User.findById(student);
  if (!studentDoc || studentDoc.role !== ROLES.STUDENT) {
    throw ApiError.notFound('Student not found');
  }

  // Check if payment record already exists
  const existingRecord = await PaymentRecord.findOne({ student, batch });
  if (existingRecord) {
    throw ApiError.conflict('Payment record already exists for this student in this batch');
  }

  // Get fee structure
  const feeStructure = await FeeStructure.findById(feeStructureId);
  if (!feeStructure) {
    throw ApiError.notFound('Fee structure not found');
  }

  // Generate installment schedule
  const numInstallments = installmentCount || feeStructure.defaultInstallments;
  let installments;

  if (customInstallments && customInstallments.length > 0) {
    // Use custom installments
    installments = customInstallments.map((inst, index) => ({
      installmentNumber: index + 1,
      amount: inst.amount,
      dueDate: new Date(inst.dueDate),
      status: PAYMENT_STATUS.PENDING,
    }));
  } else {
    // Generate equal installments
    installments = feeStructure.generateSchedule(numInstallments);
  }

  // Calculate total after discount
  const discountAmount = discount?.amount || 0;
  const totalAmount = feeStructure.totalAmount - discountAmount;

  const paymentRecord = await PaymentRecord.create({
    student,
    batch,
    branch: studentDoc.branch,
    feeStructure: feeStructureId,
    totalAmount: feeStructure.totalAmount,
    discount: discount ? {
      amount: discountAmount,
      reason: discount.reason,
      approvedBy: discount.approvedBy || creatorId,
    } : undefined,
    installments,
    status: PAYMENT_STATUS.PENDING,
    createdBy: creatorId,
  });

  return paymentRecord.populate([
    { path: 'student', select: 'name email enrollmentNumber' },
    { path: 'batch', select: 'name code' },
    { path: 'feeStructure', select: 'name totalAmount' },
  ]);
};

/**
 * Get payment records
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getPaymentRecords = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const query = {};

  if (filters.student) {
    query.student = filters.student;
  }

  if (filters.batch) {
    query.batch = filters.batch;
  }

  if (filters.branch) {
    query.branch = filters.branch;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  const [payments, total] = await Promise.all([
    PaymentRecord.find(query)
      .populate('student', 'name email enrollmentNumber phone')
      .populate('batch', 'name code')
      .populate('branch', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    PaymentRecord.countDocuments(query),
  ]);

  return {
    payments,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get student payment record
 * @param {string} studentId - Student ID
 * @param {string} batchId - Batch ID
 */
const getStudentPayment = async (studentId, batchId) => {
  const payment = await PaymentRecord.findOne({
    student: studentId,
    batch: batchId,
  })
    .populate('student', 'name email enrollmentNumber phone')
    .populate('batch', 'name code')
    .populate('feeStructure', 'name totalAmount lateFee');

  if (!payment) {
    throw ApiError.notFound('Payment record not found');
  }

  return payment;
};

/**
 * Record a payment (installment)
 * @param {string} paymentId - Payment record ID
 * @param {Object} paymentData - Payment data
 * @param {string} recordedBy - User recording the payment
 */
const recordPayment = async (paymentId, paymentData, recordedBy) => {
  const { installmentNumber, amount, paymentMethod, transactionRef, remarks } = paymentData;

  const paymentRecord = await PaymentRecord.findById(paymentId)
    .populate('student', 'name email');

  if (!paymentRecord) {
    throw ApiError.notFound('Payment record not found');
  }

  await paymentRecord.recordPayment(
    installmentNumber,
    amount,
    paymentMethod,
    transactionRef,
    remarks,
    recordedBy
  );

  // Send confirmation email
  try {
    await emailService.sendPaymentReceivedEmail(
      paymentRecord.student,
      amount,
      transactionRef
    );
  } catch (error) {
    console.error('Failed to send payment confirmation email:', error.message);
  }

  return paymentRecord;
};

/**
 * Apply late fee to an installment
 * @param {string} paymentId - Payment record ID
 * @param {number} installmentNumber - Installment number
 * @param {number} lateFeeAmount - Late fee amount
 */
const applyLateFee = async (paymentId, installmentNumber, lateFeeAmount) => {
  const paymentRecord = await PaymentRecord.findById(paymentId);

  if (!paymentRecord) {
    throw ApiError.notFound('Payment record not found');
  }

  await paymentRecord.applyLateFee(installmentNumber, lateFeeAmount);

  return paymentRecord;
};

/**
 * Waive late fee for an installment
 * @param {string} paymentId - Payment record ID
 * @param {number} installmentNumber - Installment number
 */
const waiveLateFee = async (paymentId, installmentNumber) => {
  const paymentRecord = await PaymentRecord.findById(paymentId);

  if (!paymentRecord) {
    throw ApiError.notFound('Payment record not found');
  }

  await paymentRecord.waiveLateFee(installmentNumber);

  return paymentRecord;
};

/**
 * Apply discount to payment record
 * @param {string} paymentId - Payment record ID
 * @param {number} discountAmount - Discount amount
 * @param {string} reason - Discount reason
 * @param {string} approvedBy - Approver user ID
 */
const applyDiscount = async (paymentId, discountAmount, reason, approvedBy) => {
  const paymentRecord = await PaymentRecord.findById(paymentId);

  if (!paymentRecord) {
    throw ApiError.notFound('Payment record not found');
  }

  await paymentRecord.applyDiscount(discountAmount, reason, approvedBy);

  return paymentRecord;
};

/**
 * Reconfigure installments
 * @param {string} paymentId - Payment record ID
 * @param {Array} newInstallments - New installment configuration
 */
const reconfigureInstallments = async (paymentId, newInstallments) => {
  const paymentRecord = await PaymentRecord.findById(paymentId);

  if (!paymentRecord) {
    throw ApiError.notFound('Payment record not found');
  }

  await paymentRecord.reconfigureInstallments(newInstallments);

  return paymentRecord;
};

/**
 * Get overdue payments
 * @param {string} branchId - Optional branch filter
 */
const getOverduePayments = async (branchId = null) => {
  return PaymentRecord.getOverduePayments(branchId);
};

/**
 * Update overdue statuses
 * Updates all installments that are past due date
 */
const updateOverdueStatuses = async () => {
  return PaymentRecord.updateOverdueStatus();
};

/**
 * Get collection summary
 * @param {string} branchId - Branch ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 */
const getCollectionSummary = async (branchId, startDate, endDate) => {
  return PaymentRecord.getCollectionSummary(branchId, startDate, endDate);
};

/**
 * Get pending collections summary
 * @param {string} branchId - Branch ID
 */
const getPendingCollections = async (branchId) => {
  return PaymentRecord.getPendingCollectionsSummary(branchId);
};

/**
 * Send payment reminders
 * Sends reminders for upcoming due dates
 */
const sendPaymentReminders = async () => {
  const today = new Date();
  const reminderDate = new Date();
  reminderDate.setDate(reminderDate.getDate() + 7); // 7 days ahead

  // Find payments with upcoming due dates
  const payments = await PaymentRecord.find({
    'installments': {
      $elemMatch: {
        status: PAYMENT_STATUS.PENDING,
        dueDate: { $lte: reminderDate, $gte: today },
      },
    },
  }).populate('student', 'name email');

  const results = [];

  for (const payment of payments) {
    const pendingInstallment = payment.installments.find(
      (inst) => inst.status === PAYMENT_STATUS.PENDING && new Date(inst.dueDate) <= reminderDate
    );

    if (pendingInstallment) {
      try {
        await emailService.sendPaymentReminderEmail(
          payment.student,
          pendingInstallment.amount,
          pendingInstallment.dueDate.toLocaleDateString()
        );
        results.push({ studentId: payment.student._id, success: true });
      } catch (error) {
        results.push({ studentId: payment.student._id, success: false, error: error.message });
      }
    }
  }

  return results;
};

/**
 * Get payment statistics for a branch
 * @param {string} branchId - Branch ID
 */
const getBranchPaymentStats = async (branchId) => {
  const query = branchId ? { branch: branchId } : {};

  const stats = await PaymentRecord.aggregate([
    { $match: query },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalAmount: { $sum: '$totalAmount' },
        totalPaid: { $sum: '$totalPaid' },
        totalBalance: { $sum: '$balance' },
      },
    },
  ]);

  const result = {
    total: 0,
    totalAmount: 0,
    totalCollected: 0,
    totalPending: 0,
    byStatus: {},
  };

  stats.forEach((stat) => {
    result.total += stat.count;
    result.totalAmount += stat.totalAmount;
    result.totalCollected += stat.totalPaid;
    result.totalPending += stat.totalBalance;
    result.byStatus[stat._id] = {
      count: stat.count,
      amount: stat.totalAmount,
      paid: stat.totalPaid,
      balance: stat.totalBalance,
    };
  });

  return result;
};

module.exports = {
  // Fee Structure
  createFeeStructure,
  getFeeStructures,
  getApplicableFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
  // Payment Records
  createPaymentRecord,
  getPaymentRecords,
  getStudentPayment,
  recordPayment,
  applyLateFee,
  waiveLateFee,
  applyDiscount,
  reconfigureInstallments,
  getOverduePayments,
  updateOverdueStatuses,
  getCollectionSummary,
  getPendingCollections,
  sendPaymentReminders,
  getBranchPaymentStats,
};