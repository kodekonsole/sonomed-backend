/**
 * Branch Model
 * Represents physical locations/branches of SONOMED
 */

const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Branch name is required'],
      unique: true,
      trim: true,
      maxlength: [100, 'Branch name cannot exceed 100 characters'],
    },
    code: {
      type: String,
      required: [true, 'Branch code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [2, 'Branch code must be at least 2 characters'],
      maxlength: [10, 'Branch code cannot exceed 10 characters'],
      match: [/^[A-Z]{2,10}$/, 'Branch code must contain only uppercase letters'],
    },
    address: {
      street: {
        type: String,
        trim: true,
        maxlength: [200, 'Street address cannot exceed 200 characters'],
      },
      city: {
        type: String,
        trim: true,
        maxlength: [100, 'City name cannot exceed 100 characters'],
      },
      state: {
        type: String,
        trim: true,
        maxlength: [100, 'State name cannot exceed 100 characters'],
      },
      pincode: {
        type: String,
        trim: true,
        match: [/^\d{4,10}$/, 'Invalid pincode format'],
      },
      district: {
        type: String,
        trim: true,
        default: 'Mymensingh',
      },
    },
    phone: {
      type: String,
      trim: true,
      match: [/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/, 'Invalid phone number'],
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format'],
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
// Note: name and code already have unique via schema definition
branchSchema.index({ isActive: 1 });
branchSchema.index({ 'address.city': 1 });

// ==================== Virtual Properties ====================
branchSchema.virtual('fullAddress').get(function () {
  const parts = [
    this.address?.street,
    this.address?.city,
    this.address?.district,
    this.address?.state,
    this.address?.pincode,
  ].filter(Boolean);
  return parts.join(', ');
});

// Virtual for batches count (populated separately)
branchSchema.virtual('batches', {
  ref: 'Batch',
  localField: '_id',
  foreignField: 'branch',
  count: true,
});

// Virtual for students count (populated separately)
branchSchema.virtual('studentsCount', {
  ref: 'User',
  localField: '_id',
  foreignField: 'branch',
  count: true,
  match: { role: 'student', isActive: true },
});

// ==================== Static Methods ====================

/**
 * Get all active branches
 */
branchSchema.statics.getActiveBranches = function () {
  return this.find({ isActive: true }).sort({ name: 1 });
};

/**
 * Get branch with statistics
 * @param {ObjectId} branchId - Branch ID
 */
branchSchema.statics.getBranchWithStats = async function (branchId) {
  const branch = await this.findById(branchId);
  if (!branch) {return null;}

  const [batchCount, studentCount, teacherCount] = await Promise.all([
    mongoose.model('Batch').countDocuments({ branch: branchId, isActive: true }),
    mongoose.model('User').countDocuments({ branch: branchId, role: 'student', isActive: true }),
    mongoose.model('User').countDocuments({ branch: branchId, role: 'teacher', isActive: true }),
  ]);

  return {
    ...branch.toObject(),
    statistics: {
      totalBatches: batchCount,
      totalStudents: studentCount,
      totalTeachers: teacherCount,
    },
  };
};

/**
 * Check if branch code is available
 * @param {string} code - Branch code to check
 * @param {ObjectId} excludeId - Exclude this branch ID (for updates)
 */
branchSchema.statics.isCodeAvailable = async function (code, excludeId = null) {
  const query = { code: code.toUpperCase() };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  const existing = await this.findOne(query);
  return !existing;
};

// ==================== Pre-save Middleware ====================
branchSchema.pre('save', function (next) {
  // Ensure code is uppercase
  if (this.code) {
    this.code = this.code.toUpperCase();
  }
  next();
});

const Branch = mongoose.model('Branch', branchSchema);

module.exports = Branch;
