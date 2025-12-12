/**
 * Fee Structure Model
 * Defines fee structures for branches/batches
 */

const mongoose = require('mongoose');

const feeStructureSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Fee structure name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch is required'],
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      // Optional - if null, applies to all batches in the branch
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    defaultInstallments: {
      type: Number,
      default: 1,
      min: [1, 'Minimum 1 installment'],
      max: [24, 'Maximum 24 installments'],
    },
    lateFee: {
      enabled: {
        type: Boolean,
        default: false,
      },
      amount: {
        type: Number,
        default: 0,
        min: [0, 'Late fee cannot be negative'],
      },
      gracePeriodDays: {
        type: Number,
        default: 7,
        min: [0, 'Grace period cannot be negative'],
      },
    },
    isActive: {
      type: Boolean,
      default: true,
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
feeStructureSchema.index({ branch: 1, isActive: 1 });
feeStructureSchema.index({ batch: 1 });
feeStructureSchema.index({ name: 1, branch: 1 });

// ==================== Virtual Properties ====================

// Calculate default installment amount
feeStructureSchema.virtual('defaultInstallmentAmount').get(function () {
  if (!this.totalAmount || !this.defaultInstallments) {return 0;}
  return Math.ceil(this.totalAmount / this.defaultInstallments);
});

// ==================== Static Methods ====================

/**
 * Get fee structures for a branch
 * @param {ObjectId} branchId - Branch ID
 * @param {boolean} activeOnly - Only return active structures
 */
feeStructureSchema.statics.getByBranch = function (branchId, activeOnly = true) {
  const query = { branch: branchId };
  if (activeOnly) {
    query.isActive = true;
  }
  return this.find(query)
    .populate('batch', 'name code')
    .populate('createdBy', 'name')
    .sort({ createdAt: -1 });
};

/**
 * Get fee structure for a specific batch
 * @param {ObjectId} batchId - Batch ID
 */
feeStructureSchema.statics.getByBatch = function (batchId) {
  return this.findOne({
    batch: batchId,
    isActive: true,
  }).populate('branch', 'name');
};

/**
 * Get applicable fee structure for a student
 * First checks for batch-specific, then branch-level
 * @param {ObjectId} branchId - Branch ID
 * @param {ObjectId} batchId - Batch ID
 */
feeStructureSchema.statics.getApplicable = async function (branchId, batchId) {
  // First try to find batch-specific fee structure
  let feeStructure = await this.findOne({
    branch: branchId,
    batch: batchId,
    isActive: true,
  });

  // If not found, look for branch-level (batch: null)
  if (!feeStructure) {
    feeStructure = await this.findOne({
      branch: branchId,
      batch: null,
      isActive: true,
    });
  }

  return feeStructure;
};

/**
 * Calculate installment schedule
 * @param {number} totalAmount - Total fee amount
 * @param {number} numInstallments - Number of installments
 * @param {Date} startDate - First installment date
 * @param {number} intervalDays - Days between installments (default: 30)
 */
feeStructureSchema.statics.calculateInstallmentSchedule = function (
  totalAmount,
  numInstallments,
  startDate = new Date(),
  intervalDays = 30,
) {
  const installments = [];
  const baseAmount = Math.floor(totalAmount / numInstallments);
  const remainder = totalAmount - (baseAmount * numInstallments);

  for (let i = 0; i < numInstallments; i++) {
    const dueDate = new Date(startDate);
    dueDate.setDate(dueDate.getDate() + (i * intervalDays));

    // Add remainder to first installment
    const amount = i === 0 ? baseAmount + remainder : baseAmount;

    installments.push({
      installmentNumber: i + 1,
      amount,
      dueDate,
      status: 'pending',
      paidAmount: 0,
    });
  }

  return installments;
};

/**
 * Get fee structure statistics for a branch
 * @param {ObjectId} branchId - Branch ID
 */
feeStructureSchema.statics.getBranchStats = async function (branchId) {
  const stats = await this.aggregate([
    { $match: { branch: new mongoose.Types.ObjectId(branchId), isActive: true } },
    {
      $group: {
        _id: null,
        totalStructures: { $sum: 1 },
        avgAmount: { $avg: '$totalAmount' },
        minAmount: { $min: '$totalAmount' },
        maxAmount: { $max: '$totalAmount' },
      },
    },
  ]);

  return stats[0] || {
    totalStructures: 0,
    avgAmount: 0,
    minAmount: 0,
    maxAmount: 0,
  };
};

// ==================== Instance Methods ====================

/**
 * Generate installment schedule for this fee structure
 * @param {Date} startDate - First installment date
 * @param {number} customInstallments - Custom number of installments
 */
feeStructureSchema.methods.generateSchedule = function (
  startDate = new Date(),
  customInstallments = null,
) {
  const numInstallments = customInstallments || this.defaultInstallments;
  return this.constructor.calculateInstallmentSchedule(
    this.totalAmount,
    numInstallments,
    startDate,
  );
};

/**
 * Check if late fee applies for a date
 * @param {Date} dueDate - Due date
 * @param {Date} currentDate - Current date (default: now)
 */
feeStructureSchema.methods.shouldApplyLateFee = function (dueDate, currentDate = new Date()) {
  if (!this.lateFee.enabled) {return false;}

  const gracePeriodEnd = new Date(dueDate);
  gracePeriodEnd.setDate(gracePeriodEnd.getDate() + this.lateFee.gracePeriodDays);

  return currentDate > gracePeriodEnd;
};

/**
 * Calculate late fee amount
 * @param {Date} dueDate - Due date
 * @param {Date} currentDate - Current date
 */
feeStructureSchema.methods.calculateLateFee = function (dueDate, currentDate = new Date()) {
  if (!this.shouldApplyLateFee(dueDate, currentDate)) {return 0;}
  return this.lateFee.amount;
};

const FeeStructure = mongoose.model('FeeStructure', feeStructureSchema);

module.exports = FeeStructure;
