/**
 * Payment Routes
 * Routes for fee structures and payment records
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  branchAdminOrAbove,
  accountsOrAbove,
  studentsOnly,
} = require('../middleware/auth.middleware');

const { apiLimiter } = require('../middleware/rateLimiter.middleware');

const {
  paymentRecordValidation,
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const paymentService = require('../services/payment.service');
const { catchAsync } = require('../utils/helpers');

// ==================== Fee Structure Routes ====================

/**
 * @route   GET /api/payments/fee-structures
 * @desc    Get all fee structures
 * @access  Accounts+
 */
router.get(
  '/fee-structures',
  authenticate,
  accountsOrAbove,
  paginationQuery,
      
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/payments/fee-structures/applicable
 * @desc    Get applicable fee structure for a student
 * @access  Accounts+
 */
router.get(
  '/fee-structures/applicable',
  authenticate,
  accountsOrAbove,
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments/fee-structures
 * @desc    Create fee structure
 * @access  Branch Admin+
 */
router.post(
  '/fee-structures',
  authenticate,
  branchAdminOrAbove,
  apiLimiter,
  auditAction('fee_structure_created'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   PUT /api/payments/fee-structures/:id
 * @desc    Update fee structure
 * @access  Branch Admin+
 */
router.put(
  '/fee-structures/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  auditAction('fee_structure_updated'),
  catchAsync(async (req, res) => {
    const feeStructure = await paymentService.updateFeeStructure(req.params.id, req.body);

    res.json({
      success: true,
      message: 'Fee structure updated successfully',
      data: feeStructure,
    });
  })
);

/**
 * @route   DELETE /api/payments/fee-structures/:id
 * @desc    Delete fee structure
 * @access  Super Admin only
 */
router.delete(
  '/fee-structures/:id',
  authenticate,
  authorize('super_admin'),
  mongoIdParam('id'),
      
  auditAction('fee_structure_deleted'),
  catchAsync(async (req, res) => {
    await paymentService.deleteFeeStructure(req.params.id);

    res.json({
      success: true,
      message: 'Fee structure deleted successfully',
    });
  })
);

// ==================== Payment Records Routes ====================

/**
 * @route   GET /api/payments
 * @desc    Get all payment records
 * @access  Accounts+
 */
router.get(
  '/',
  authenticate,
  accountsOrAbove,
  paginationQuery,
      
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/payments/overdue
 * @desc    Get overdue payments
 * @access  Accounts+
 */
router.get(
  '/overdue',
  authenticate,
  accountsOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
    const payments = await paymentService.getOverduePayments(branchId);

    res.json({
      success: true,
      data: payments,
    });
  })
);

/**
 * @route   GET /api/payments/pending-collections
 * @desc    Get pending collections summary
 * @access  Accounts+
 */
router.get(
  '/pending-collections',
  authenticate,
  accountsOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
    const summary = await paymentService.getPendingCollections(branchId);

    res.json({
      success: true,
      data: summary,
    });
  })
);

/**
 * @route   GET /api/payments/collection-summary
 * @desc    Get collection summary for date range
 * @access  Branch Admin+
 */
router.get(
  '/collection-summary',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/payments/stats
 * @desc    Get payment statistics
 * @access  Branch Admin+
 */
router.get(
  '/stats',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
    const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
    const stats = await paymentService.getBranchPaymentStats(branchId);

    res.json({
      success: true,
      data: stats,
    });
  })
);

/**
 * @route   GET /api/payments/my-payment
 * @desc    Get current student's payment record
 * @access  Student only
 */
router.get(
  '/my-payment',
  authenticate,
  studentsOnly,
  catchAsync(async (req, res) => {
    const payment = await paymentService.getStudentPayment(req.user.id, req.user.batch);

    res.json({
      success: true,
      data: payment,
    });
  })
);

/**
 * @route   GET /api/payments/student/:studentId
 * @desc    Get student's payment record
 * @access  Accounts+ or Self
 */
router.get(
  '/student/:studentId',
  authenticate,
  mongoIdParam('studentId'),
      
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments
 * @desc    Create payment record for student
 * @access  Accounts+
 */
router.post(
  '/',
  authenticate,
  accountsOrAbove,
  apiLimiter,
  paymentRecordValidation,
      
  auditAction('payment_record_created'),
  catchAsync(async (req, res) => {
    const payment = await paymentService.createPaymentRecord(req.body, req.user.id);

    res.status(201).json({
      success: true,
      message: 'Payment record created successfully',
      data: payment,
    });
  })
);

/**
 * @route   POST /api/payments/:id/record-payment
 * @desc    Record a payment (installment)
 * @access  Accounts+
 */
router.post(
  '/:id/record-payment',
  authenticate,
  accountsOrAbove,
  mongoIdParam('id'),
      
  auditAction('payment_recorded'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments/:id/apply-late-fee
 * @desc    Apply late fee to installment
 * @access  Accounts+
 */
router.post(
  '/:id/apply-late-fee',
  authenticate,
  accountsOrAbove,
  mongoIdParam('id'),
      
  auditAction('late_fee_applied'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments/:id/waive-late-fee
 * @desc    Waive late fee for installment
 * @access  Branch Admin+
 */
router.post(
  '/:id/waive-late-fee',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  auditAction('late_fee_waived'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments/:id/apply-discount
 * @desc    Apply discount to payment record
 * @access  Branch Admin+
 */
router.post(
  '/:id/apply-discount',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  auditAction('discount_applied'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments/:id/reconfigure-installments
 * @desc    Reconfigure installments
 * @access  Branch Admin+
 */
router.post(
  '/:id/reconfigure-installments',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
      
  auditAction('installments_reconfigured'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/payments/send-reminders
 * @desc    Send payment reminders
 * @access  Branch Admin+
 */
router.post(
  '/send-reminders',
  authenticate,
  branchAdminOrAbove,
  auditAction('payment_reminders_sent'),
  catchAsync(async (req, res) => {
    const results = await paymentService.sendPaymentReminders();

    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    res.json({
      success: true,
      message: `Reminders sent: ${successful} successful, ${failed} failed`,
      data: results,
    });
  })
);

/**
 * @route   POST /api/payments/update-overdue
 * @desc    Update overdue statuses
 * @access  Branch Admin+
 */
router.post(
  '/update-overdue',
  authenticate,
  branchAdminOrAbove,
  auditAction('overdue_statuses_updated'),
  catchAsync(async (req, res) => {
    const result = await paymentService.updateOverdueStatuses();

    res.json({
      success: true,
      message: 'Overdue statuses updated',
      data: result,
    });
  })
);

module.exports = router;