/**
 * Payment Controller
 * Handles fee structures and payment records
 */

const paymentService = require('../services/payment.service');
const { catchAsync } = require('../utils/helpers');

// ==================== Fee Structure Controllers ====================

/**
 * @desc    Get all fee structures
 * @route   GET /api/payments/fee-structures
 * @access  Accounts+
 */
const getFeeStructures = catchAsync(async (req, res) => {
  const { page, limit, sort, branch, batch, isActive } = req.query;

  const filters = { batch, isActive };
  if (req.user.role !== 'super_admin') {
    filters.branch = req.user.branch;
  } else if (branch) {
    filters.branch = branch;
  }

  const result = await paymentService.getFeeStructures(filters, { page, limit, sort });

  res.json({
    success: true,
    data: result.feeStructures,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get applicable fee structure for a student
 * @route   GET /api/payments/fee-structures/applicable
 * @access  Accounts+
 */
const getApplicableFeeStructure = catchAsync(async (req, res) => {
  const { branchId, batchId } = req.query;

  if (!branchId || !batchId) {
    return res.status(400).json({
      success: false,
      message: 'Branch ID and Batch ID are required',
    });
  }

  const feeStructure = await paymentService.getApplicableFeeStructure(branchId, batchId);

  res.json({
    success: true,
    data: feeStructure,
  });
});

/**
 * @desc    Create fee structure
 * @route   POST /api/payments/fee-structures
 * @access  Branch Admin+
 */
const createFeeStructure = catchAsync(async (req, res) => {
  // Branch admins can only create for their branch
  if (req.user.role === 'branch_admin') {
    req.body.branch = req.user.branch;
  }

  const feeStructure = await paymentService.createFeeStructure(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Fee structure created successfully',
    data: feeStructure,
  });
});

/**
 * @desc    Update fee structure
 * @route   PUT /api/payments/fee-structures/:id
 * @access  Branch Admin+
 */
const updateFeeStructure = catchAsync(async (req, res) => {
  const feeStructure = await paymentService.updateFeeStructure(req.params.id, req.body);

  res.json({
    success: true,
    message: 'Fee structure updated successfully',
    data: feeStructure,
  });
});

/**
 * @desc    Delete fee structure
 * @route   DELETE /api/payments/fee-structures/:id
 * @access  Super Admin only
 */
const deleteFeeStructure = catchAsync(async (req, res) => {
  await paymentService.deleteFeeStructure(req.params.id);

  res.json({
    success: true,
    message: 'Fee structure deleted successfully',
  });
});

// ==================== Payment Records Controllers ====================

/**
 * @desc    Get all payment records
 * @route   GET /api/payments
 * @access  Accounts+
 */
const getPaymentRecords = catchAsync(async (req, res) => {
  const { page, limit, sort, student, batch, branch, status } = req.query;

  const filters = { student, batch, status };
  if (req.user.role !== 'super_admin') {
    filters.branch = req.user.branch;
  } else if (branch) {
    filters.branch = branch;
  }

  const result = await paymentService.getPaymentRecords(filters, { page, limit, sort });

  res.json({
    success: true,
    data: result.payments,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get overdue payments
 * @route   GET /api/payments/overdue
 * @access  Accounts+
 */
const getOverduePayments = catchAsync(async (req, res) => {
  const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
  const payments = await paymentService.getOverduePayments(branchId);

  res.json({
    success: true,
    data: payments,
  });
});

/**
 * @desc    Get pending collections summary
 * @route   GET /api/payments/pending-collections
 * @access  Accounts+
 */
const getPendingCollections = catchAsync(async (req, res) => {
  const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
  const summary = await paymentService.getPendingCollections(branchId);

  res.json({
    success: true,
    data: summary,
  });
});

/**
 * @desc    Get collection summary for date range
 * @route   GET /api/payments/collection-summary
 * @access  Branch Admin+
 */
const getCollectionSummary = catchAsync(async (req, res) => {
  const { startDate, endDate } = req.query;
  const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;

  if (!startDate || !endDate) {
    return res.status(400).json({
      success: false,
      message: 'Start date and end date are required',
    });
  }

  const summary = await paymentService.getCollectionSummary(branchId, startDate, endDate);

  res.json({
    success: true,
    data: summary,
  });
});

/**
 * @desc    Get payment statistics
 * @route   GET /api/payments/stats
 * @access  Branch Admin+
 */
const getPaymentStats = catchAsync(async (req, res) => {
  const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
  const stats = await paymentService.getBranchPaymentStats(branchId);

  res.json({
    success: true,
    data: stats,
  });
});

/**
 * @desc    Get current student's payment record
 * @route   GET /api/payments/my-payment
 * @access  Student only
 */
const getMyPayment = catchAsync(async (req, res) => {
  const payment = await paymentService.getStudentPayment(req.user.id, req.user.batch);

  res.json({
    success: true,
    data: payment,
  });
});

/**
 * @desc    Get student's payment record
 * @route   GET /api/payments/student/:studentId
 * @access  Accounts+ or Self
 */
const getStudentPayment = catchAsync(async (req, res) => {
  // Students can only view their own payment
  if (req.user.role === 'student' && req.params.studentId !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Access denied',
    });
  }

  const { batchId } = req.query;

  if (!batchId) {
    return res.status(400).json({
      success: false,
      message: 'Batch ID is required',
    });
  }

  const payment = await paymentService.getStudentPayment(req.params.studentId, batchId);

  res.json({
    success: true,
    data: payment,
  });
});

/**
 * @desc    Create payment record for student
 * @route   POST /api/payments
 * @access  Accounts+
 */
const createPaymentRecord = catchAsync(async (req, res) => {
  const payment = await paymentService.createPaymentRecord(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Payment record created successfully',
    data: payment,
  });
});

/**
 * @desc    Record a payment (installment)
 * @route   POST /api/payments/:id/record-payment
 * @access  Accounts+
 */
const recordPayment = catchAsync(async (req, res) => {
  const { installmentNumber, amount, paymentMethod, transactionRef, remarks } = req.body;

  if (!installmentNumber || !amount || !paymentMethod) {
    return res.status(400).json({
      success: false,
      message: 'Installment number, amount, and payment method are required',
    });
  }

  const payment = await paymentService.recordPayment(
    req.params.id,
    { installmentNumber, amount, paymentMethod, transactionRef, remarks },
    req.user.id
  );

  res.json({
    success: true,
    message: 'Payment recorded successfully',
    data: payment,
  });
});

/**
 * @desc    Apply late fee to installment
 * @route   POST /api/payments/:id/apply-late-fee
 * @access  Accounts+
 */
const applyLateFee = catchAsync(async (req, res) => {
  const { installmentNumber, lateFeeAmount } = req.body;

  if (!installmentNumber || !lateFeeAmount) {
    return res.status(400).json({
      success: false,
      message: 'Installment number and late fee amount are required',
    });
  }

  const payment = await paymentService.applyLateFee(
    req.params.id,
    installmentNumber,
    lateFeeAmount
  );

  res.json({
    success: true,
    message: 'Late fee applied successfully',
    data: payment,
  });
});

/**
 * @desc    Waive late fee for installment
 * @route   POST /api/payments/:id/waive-late-fee
 * @access  Branch Admin+
 */
const waiveLateFee = catchAsync(async (req, res) => {
  const { installmentNumber } = req.body;

  if (!installmentNumber) {
    return res.status(400).json({
      success: false,
      message: 'Installment number is required',
    });
  }

  const payment = await paymentService.waiveLateFee(req.params.id, installmentNumber);

  res.json({
    success: true,
    message: 'Late fee waived successfully',
    data: payment,
  });
});

/**
 * @desc    Apply discount to payment record
 * @route   POST /api/payments/:id/apply-discount
 * @access  Branch Admin+
 */
const applyDiscount = catchAsync(async (req, res) => {
  const { amount, reason } = req.body;

  if (!amount || !reason) {
    return res.status(400).json({
      success: false,
      message: 'Discount amount and reason are required',
    });
  }

  const payment = await paymentService.applyDiscount(
    req.params.id,
    amount,
    reason,
    req.user.id
  );

  res.json({
    success: true,
    message: 'Discount applied successfully',
    data: payment,
  });
});

/**
 * @desc    Reconfigure installments
 * @route   POST /api/payments/:id/reconfigure-installments
 * @access  Branch Admin+
 */
const reconfigureInstallments = catchAsync(async (req, res) => {
  const { installments } = req.body;

  if (!installments || !Array.isArray(installments) || installments.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Installments array is required',
    });
  }

  const payment = await paymentService.reconfigureInstallments(req.params.id, installments);

  res.json({
    success: true,
    message: 'Installments reconfigured successfully',
    data: payment,
  });
});

/**
 * @desc    Send payment reminders
 * @route   POST /api/payments/send-reminders
 * @access  Branch Admin+
 */
const sendPaymentReminders = catchAsync(async (req, res) => {
  const results = await paymentService.sendPaymentReminders();

  const successful = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;

  res.json({
    success: true,
    message: `Reminders sent: ${successful} successful, ${failed} failed`,
    data: results,
  });
});

/**
 * @desc    Update overdue statuses
 * @route   POST /api/payments/update-overdue
 * @access  Branch Admin+
 */
const updateOverdueStatuses = catchAsync(async (req, res) => {
  const result = await paymentService.updateOverdueStatuses();

  res.json({
    success: true,
    message: 'Overdue statuses updated',
    data: result,
  });
});

module.exports = {
  // Fee Structure
  getFeeStructures,
  getApplicableFeeStructure,
  createFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
  // Payment Records
  getPaymentRecords,
  getOverduePayments,
  getPendingCollections,
  getCollectionSummary,
  getPaymentStats,
  getMyPayment,
  getStudentPayment,
  createPaymentRecord,
  recordPayment,
  applyLateFee,
  waiveLateFee,
  applyDiscount,
  reconfigureInstallments,
  sendPaymentReminders,
  updateOverdueStatuses,
};