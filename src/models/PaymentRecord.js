/**
 * Payment Record Model
 * Handles student payments with variable installments
 */

const mongoose = require('mongoose');
const { PAYMENT_STATUS, PAYMENT_METHODS } = require('../config/constants');

// Installment sub-schema
const installmentSchema = new mongoose.Schema(
  {
    installmentNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    amount: {
      type: Number,
      required: [true, 'Installment amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: [0, 'Paid amount cannot be negative'],
    },
    paidDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['pending', 'partial', 'paid', 'overdue'],
      default: 'pending',
    },
    lateFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    lateFeeApplied: {
      type: Boolean,
      default: false,
    },
    paymentMethod: {
      type: String,
      enum: Object.values(PAYMENT_METHODS),
    },
    transactionRef: {
      type: String,
      trim: true,
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    recordedAt: {
      type: Date,
    },
  },
  { _id: true },
);

const paymentRecordSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student is required'],
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: [true, 'Batch is required'],
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch is required'],
    },
    feeStructure: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FeeStructure',
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    installments: {
      type: [installmentSchema],
      validate: {
        validator: function (v) {
          return v && v.length >= 1 && v.length <= 24;
        },
        message: 'Must have between 1 and 24 installments',
      },
    },
    // Auto-calculated fields
    totalPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalLateFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    balance: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.PENDING,
    },
    // Discount/Adjustment
    discount: {
      amount: {
        type: Number,
        default: 0,
        min: 0,
      },
      reason: {
        type: String,
        trim: true,
      },
      approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  },
);

// ==================== Indexes ====================
paymentRecordSchema.index({ student: 1, batch: 1 }, { unique: true });
paymentRecordSchema.index({ branch: 1, status: 1 });
paymentRecordSchema.index({ batch: 1, status: 1 });
paymentRecordSchema.index({ 'installments.dueDate': 1 });
paymentRecordSchema.index({ 'installments.status': 1 });
paymentRecordSchema.index({ status: 1 });
paymentRecordSchema.index({ createdAt: -1 });

// ==================== Virtual Properties ====================

// Number of installments
paymentRecordSchema.virtual('installmentCount').get(function () {
  return this.installments?.length || 0;
});

// Paid installments count
paymentRecordSchema.virtual('paidInstallmentsCount').get(function () {
  return this.installments?.filter((i) => i.status === 'paid').length || 0;
});

// Next due installment
paymentRecordSchema.virtual('nextDueInstallment').get(function () {
  return this.installments?.find((i) => ['pending', 'partial', 'overdue'].includes(i.status));
});

// Payment progress percentage
paymentRecordSchema.virtual('progressPercentage').get(function () {
  if (!this.totalAmount) {return 0;}
  return Math.round((this.totalPaid / this.totalAmount) * 100);
});

// Effective total (with late fees, minus discount)
paymentRecordSchema.virtual('effectiveTotal').get(function () {
  return this.totalAmount + this.totalLateFee - (this.discount?.amount || 0);
});

// ==================== Pre-save Middleware ====================
paymentRecordSchema.pre('save', function (next) {
  // Recalculate totals
  this.recalculateTotals();
  next();
});

// ==================== Instance Methods ====================

/**
 * Recalculate payment totals and status
 */
paymentRecordSchema.methods.recalculateTotals = function () {
  // Calculate total paid
  this.totalPaid = this.installments.reduce((sum, inst) => sum + (inst.paidAmount || 0), 0);

  // Calculate total late fees
  this.totalLateFee = this.installments.reduce((sum, inst) => sum + (inst.lateFee || 0), 0);

  // Calculate balance (including late fees, minus discount)
  const effectiveTotal = this.totalAmount + this.totalLateFee - (this.discount?.amount || 0);
  this.balance = effectiveTotal - this.totalPaid;

  // Update overall status
  if (this.totalPaid === 0) {
    this.status = PAYMENT_STATUS.PENDING;
  } else if (this.balance <= 0) {
    this.status = PAYMENT_STATUS.COMPLETED;
  } else if (this.totalPaid > 0) {
    // Check if any installment is overdue
    const hasOverdue = this.installments.some((i) => i.status === 'overdue');
    this.status = hasOverdue ? PAYMENT_STATUS.OVERDUE : PAYMENT_STATUS.PARTIAL;
  }

  // Update installment statuses
  const now = new Date();
  this.installments.forEach((inst) => {
    if (inst.paidAmount >= inst.amount + (inst.lateFee || 0)) {
      inst.status = 'paid';
    } else if (inst.paidAmount > 0) {
      inst.status = 'partial';
    } else if (inst.dueDate < now) {
      inst.status = 'overdue';
    } else {
      inst.status = 'pending';
    }
  });
};

/**
 * Record a payment for an installment
 * @param {number} installmentNumber - Installment number to pay
 * @param {number} amount - Payment amount
 * @param {Object} paymentDetails - Payment details
 */
paymentRecordSchema.methods.recordPayment = async function (
  installmentNumber,
  amount,
  paymentDetails = {},
) {
  const installment = this.installments.find((i) => i.installmentNumber === installmentNumber);

  if (!installment) {
    throw new Error(`Installment ${installmentNumber} not found`);
  }

  // Update installment
  installment.paidAmount = (installment.paidAmount || 0) + amount;
  installment.paidDate = new Date();
  installment.paymentMethod = paymentDetails.paymentMethod;
  installment.transactionRef = paymentDetails.transactionRef;
  installment.remarks = paymentDetails.remarks;
  installment.recordedBy = paymentDetails.recordedBy;
  installment.recordedAt = new Date();

  // Recalculate and save
  this.recalculateTotals();
  await this.save();

  return installment;
};

/**
 * Apply late fee to an installment
 * @param {number} installmentNumber - Installment number
 * @param {number} lateFeeAmount - Late fee amount
 */
paymentRecordSchema.methods.applyLateFee = async function (installmentNumber, lateFeeAmount) {
  const installment = this.installments.find((i) => i.installmentNumber === installmentNumber);

  if (!installment) {
    throw new Error(`Installment ${installmentNumber} not found`);
  }

  if (installment.lateFeeApplied) {
    throw new Error('Late fee already applied to this installment');
  }

  installment.lateFee = lateFeeAmount;
  installment.lateFeeApplied = true;

  this.recalculateTotals();
  await this.save();

  return installment;
};

/**
 * Update installment details (amount, due date)
 * @param {number} installmentNumber - Installment number
 * @param {Object} updates - Updates to apply
 */
paymentRecordSchema.methods.updateInstallment = async function (installmentNumber, updates) {
  const installment = this.installments.find((i) => i.installmentNumber === installmentNumber);

  if (!installment) {
    throw new Error(`Installment ${installmentNumber} not found`);
  }

  if (updates.amount !== undefined) {
    installment.amount = updates.amount;
  }
  if (updates.dueDate !== undefined) {
    installment.dueDate = updates.dueDate;
  }
  if (updates.remarks !== undefined) {
    installment.remarks = updates.remarks;
  }

  this.recalculateTotals();
  await this.save();

  return installment;
};

/**
 * Apply discount
 * @param {number} amount - Discount amount
 * @param {string} reason - Reason for discount
 * @param {ObjectId} approvedBy - User who approved
 */
paymentRecordSchema.methods.applyDiscount = async function (amount, reason, approvedBy) {
  this.discount = {
    amount,
    reason,
    approvedBy,
  };

  this.recalculateTotals();
  await this.save();
};

// ==================== Static Methods ====================

/**
 * Create payment record for a student
 * @param {Object} data - Payment record data
 * @param {Array} installmentSchedule - Array of installment details
 */
paymentRecordSchema.statics.createForStudent = async function (data, installmentSchedule) {
  // Check if record already exists
  const existing = await this.findOne({
    student: data.student,
    batch: data.batch,
  });

  if (existing) {
    throw new Error('Payment record already exists for this student in this batch');
  }

  // Format installments
  const installments = installmentSchedule.map((inst, index) => ({
    installmentNumber: index + 1,
    amount: inst.amount,
    dueDate: inst.dueDate,
    status: 'pending',
    paidAmount: 0,
  }));

  const paymentRecord = new this({
    ...data,
    installments,
  });

  return paymentRecord.save();
};

/**
 * Get payment record for a student
 * @param {ObjectId} studentId - Student ID
 * @param {ObjectId} batchId - Batch ID
 */
paymentRecordSchema.statics.getStudentPayment = function (studentId, batchId) {
  return this.findOne({
    student: studentId,
    batch: batchId,
  })
    .populate('student', 'name email enrollmentNumber phone')
    .populate('batch', 'name code')
    .populate('branch', 'name')
    .populate('feeStructure', 'name')
    .populate('installments.recordedBy', 'name')
    .populate('discount.approvedBy', 'name');
};

/**
 * Get all payments for a batch
 * @param {ObjectId} batchId - Batch ID
 * @param {Object} options - Query options
 */
paymentRecordSchema.statics.getBatchPayments = function (batchId, options = {}) {
  const query = { batch: batchId };

  if (options.status) {
    query.status = options.status;
  }

  return this.find(query)
    .populate('student', 'name email enrollmentNumber phone')
    .sort({ 'student.name': 1 });
};

/**
 * Get payments by branch with filters
 * @param {ObjectId} branchId - Branch ID
 * @param {Object} filters - Filters
 */
paymentRecordSchema.statics.getBranchPayments = function (branchId, filters = {}) {
  const query = { branch: branchId };

  if (filters.status) {query.status = filters.status;}
  if (filters.batchId) {query.batch = filters.batchId;}

  return this.find(query)
    .populate('student', 'name email enrollmentNumber')
    .populate('batch', 'name code')
    .sort({ createdAt: -1 });
};

/**
 * Get overdue payments
 * @param {ObjectId} branchId - Optional branch filter
 */
paymentRecordSchema.statics.getOverduePayments = function (branchId = null) {
  const query = {
    'installments.status': 'overdue',
  };

  if (branchId) {
    query.branch = branchId;
  }

  return this.find(query)
    .populate('student', 'name email enrollmentNumber phone')
    .populate('batch', 'name code')
    .populate('branch', 'name')
    .sort({ 'installments.dueDate': 1 });
};

/**
 * Get upcoming due payments
 * @param {number} daysAhead - Days to look ahead
 * @param {ObjectId} branchId - Optional branch filter
 */
paymentRecordSchema.statics.getUpcomingDue = function (daysAhead = 7, branchId = null) {
  const now = new Date();
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + daysAhead);

  const query = {
    installments: {
      $elemMatch: {
        status: { $in: ['pending', 'partial'] },
        dueDate: { $gte: now, $lte: futureDate },
      },
    },
  };

  if (branchId) {
    query.branch = branchId;
  }

  return this.find(query)
    .populate('student', 'name email enrollmentNumber phone')
    .populate('batch', 'name code');
};

/**
 * Get collection summary for a branch
 * @param {ObjectId} branchId - Branch ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 */
paymentRecordSchema.statics.getCollectionSummary = async function (branchId, startDate, endDate) {
  const match = {
    branch: new mongoose.Types.ObjectId(branchId),
  };

  const summary = await this.aggregate([
    { $match: match },
    { $unwind: '$installments' },
    {
      $match: {
        'installments.paidDate': {
          $gte: new Date(startDate),
          $lte: new Date(endDate),
        },
      },
    },
    {
      $group: {
        _id: {
          method: '$installments.paymentMethod',
          date: { $dateToString: { format: '%Y-%m-%d', date: '$installments.paidDate' } },
        },
        totalCollected: { $sum: '$installments.paidAmount' },
        count: { $sum: 1 },
      },
    },
    {
      $group: {
        _id: '$_id.method',
        dailyCollections: {
          $push: {
            date: '$_id.date',
            amount: '$totalCollected',
            count: '$count',
          },
        },
        totalByMethod: { $sum: '$totalCollected' },
        totalCount: { $sum: '$count' },
      },
    },
  ]);

  // Calculate overall totals
  const overallTotal = summary.reduce((sum, s) => sum + s.totalByMethod, 0);
  const overallCount = summary.reduce((sum, s) => sum + s.totalCount, 0);

  return {
    byPaymentMethod: summary,
    total: overallTotal,
    totalTransactions: overallCount,
    period: { startDate, endDate },
  };
};

/**
 * Update overdue status for all records
 * Called by scheduled job
 */
paymentRecordSchema.statics.updateOverdueStatus = async function () {
  const now = new Date();

  const records = await this.find({
    'installments.status': { $in: ['pending', 'partial'] },
    'installments.dueDate': { $lt: now },
  });

  let updatedCount = 0;

  for (const record of records) {
    let changed = false;

    record.installments.forEach((inst) => {
      if (['pending', 'partial'].includes(inst.status) && inst.dueDate < now) {
        inst.status = 'overdue';
        changed = true;
      }
    });

    if (changed) {
      record.recalculateTotals();
      await record.save();
      updatedCount++;
    }
  }

  return updatedCount;
};

const PaymentRecord = mongoose.model('PaymentRecord', paymentRecordSchema);

module.exports = PaymentRecord;
