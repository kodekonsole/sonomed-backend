/**
 * User Model
 * Handles students (doctors), teachers, accounts staff, and admins
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const {
  ROLES,
  AUTH_PROVIDERS,
  COURSE_STATUS,
  GENDERS,
  SECURITY,
  PASSWORD_REQUIREMENTS,
} = require('../config/constants');

const userSchema = new mongoose.Schema(
  {
    // ==================== Basic Info ====================
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // Don't include in queries by default
    },
    phone: {
      type: String,
      trim: true,
      match: [/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/, 'Invalid phone number'],
    },
    role: {
      type: String,
      enum: {
        values: Object.values(ROLES),
        message: 'Invalid role: {VALUE}',
      },
      default: ROLES.STUDENT,
    },

    // ==================== Branch & Batch ====================
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
    },

    // ==================== Google OAuth (Students Only) ====================
    googleId: {
      type: String,
      unique: true,
      sparse: true, // Allow null/undefined, only enforce uniqueness when present
    },
    authProvider: {
      type: String,
      enum: Object.values(AUTH_PROVIDERS),
      default: AUTH_PROVIDERS.LOCAL,
    },

    // ==================== 2FA (Staff Only) ====================
    twoFactorSecret: {
      type: String,
      select: false, // Encrypted, never expose
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    twoFactorBackupCodes: {
      type: [String],
      select: false, // Hashed backup codes
    },

    // ==================== Student/Doctor Specific Fields ====================
    enrollmentNumber: {
      type: String,
      unique: true,
      sparse: true,
      match: [/^STU\d{9}$/, 'Invalid enrollment number format'],
    },
    enrollmentDate: {
      type: Date,
    },
    mbbsRegistrationNumber: {
      type: String,
      trim: true,
    },
    medicalInstitution: {
      type: String,
      trim: true,
      maxlength: [200, 'Institution name cannot exceed 200 characters'],
    },
    registrationYear: {
      type: Number,
      min: [1950, 'Invalid registration year'],
      max: [new Date().getFullYear(), 'Registration year cannot be in the future'],
    },
    qualification: {
      type: String,
      default: 'MBBS',
      trim: true,
    },
    specialization: {
      type: String,
      trim: true,
    },
    currentWorkplace: {
      type: String,
      trim: true,
      maxlength: [200, 'Workplace name cannot exceed 200 characters'],
    },
    designation: {
      type: String,
      trim: true,
      maxlength: [100, 'Designation cannot exceed 100 characters'],
    },

    // ==================== Personal Details ====================
    address: {
      type: String,
      trim: true,
      maxlength: [500, 'Address cannot exceed 500 characters'],
    },
    city: {
      type: String,
      trim: true,
    },
    state: {
      type: String,
      trim: true,
    },
    pincode: {
      type: String,
      trim: true,
    },
    dateOfBirth: {
      type: Date,
    },
    gender: {
      type: String,
      enum: Object.values(GENDERS),
    },
    profilePicture: {
      type: String, // MinIO URL
    },

    // ==================== Emergency Contact ====================
    emergencyContactName: {
      type: String,
      trim: true,
    },
    emergencyContactPhone: {
      type: String,
      trim: true,
    },

    // ==================== Course Status (Students) ====================
    courseStatus: {
      type: String,
      enum: Object.values(COURSE_STATUS),
      default: COURSE_STATUS.ONGOING,
    },
    certifiedDate: {
      type: Date,
    },
    certifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // ==================== Security Fields ====================
    passwordHistory: {
      type: [String],
      select: false,
      default: [],
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
    },
    lastLogin: {
      type: Date,
    },
    lastPasswordChange: {
      type: Date,
    },

    // ==================== FCM Tokens (Push Notifications) ====================
    fcmTokens: {
      type: [String],
      default: [],
    },

    // ==================== Status ====================
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        delete ret.password;
        delete ret.passwordHistory;
        delete ret.twoFactorSecret;
        delete ret.twoFactorBackupCodes;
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
// Note: email, googleId, enrollmentNumber already have unique/sparse via schema definition
userSchema.index({ mbbsRegistrationNumber: 1 }, { sparse: true });
userSchema.index({ branch: 1, role: 1 });
userSchema.index({ batch: 1, role: 1 });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ branch: 1, batch: 1, courseStatus: 1 });

// ==================== Virtual Properties ====================
userSchema.virtual('isLocked').get(function () {
  return this.lockUntil && this.lockUntil > Date.now();
});

userSchema.virtual('fullAddress').get(function () {
  const parts = [this.address, this.city, this.state, this.pincode].filter(Boolean);
  return parts.join(', ');
});

// ==================== Pre-save Middleware ====================
userSchema.pre('save', async function (next) {
  // Only hash password if it's modified
  if (!this.isModified('password')) {
    return next();
  }

  // Skip password hashing for Google OAuth users
  if (this.authProvider === AUTH_PROVIDERS.GOOGLE && !this.password) {
    return next();
  }

  try {
    // Hash password
    const salt = await bcrypt.genSalt(SECURITY.BCRYPT_ROUNDS);
    this.password = await bcrypt.hash(this.password, salt);

    // Add to password history
    if (!this.passwordHistory) {
      this.passwordHistory = [];
    }
    this.passwordHistory.unshift(this.password);

    // Keep only last N passwords
    if (this.passwordHistory.length > PASSWORD_REQUIREMENTS.HISTORY_COUNT) {
      this.passwordHistory = this.passwordHistory.slice(0, PASSWORD_REQUIREMENTS.HISTORY_COUNT);
    }

    this.lastPasswordChange = new Date();

    next();
  } catch (error) {
    next(error);
  }
});

// ==================== Instance Methods ====================

/**
 * Compare password with hashed password
 * @param {string} candidatePassword - Password to compare
 * @returns {Promise<boolean>}
 */
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.password);
};

/**
 * Check if password was used before
 * @param {string} newPassword - New password to check
 * @returns {Promise<boolean>}
 */
userSchema.methods.isPasswordReused = async function (newPassword) {
  if (!this.passwordHistory || this.passwordHistory.length === 0) {
    return false;
  }

  for (const oldPassword of this.passwordHistory) {
    const match = await bcrypt.compare(newPassword, oldPassword);
    if (match) {
      return true;
    }
  }
  return false;
};

/**
 * Increment failed login attempts
 */
userSchema.methods.incrementLoginAttempts = async function () {
  // Reset if lock has expired
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $set: { failedLoginAttempts: 1 },
      $unset: { lockUntil: 1 },
    });
  }

  const updates = { $inc: { failedLoginAttempts: 1 } };

  // Lock account after max attempts
  if (this.failedLoginAttempts + 1 >= SECURITY.MAX_LOGIN_ATTEMPTS) {
    updates.$set = {
      lockUntil: Date.now() + SECURITY.LOCK_TIME_MINUTES * 60 * 1000,
    };
  }

  return this.updateOne(updates);
};

/**
 * Reset failed login attempts
 */
userSchema.methods.resetLoginAttempts = function () {
  return this.updateOne({
    $set: { failedLoginAttempts: 0 },
    $unset: { lockUntil: 1 },
  });
};

/**
 * Update last login timestamp
 */
userSchema.methods.updateLastLogin = function () {
  return this.updateOne({
    $set: { lastLogin: new Date() },
  });
};

/**
 * Add FCM token
 * @param {string} token - FCM token to add
 */
userSchema.methods.addFcmToken = async function (token) {
  if (!this.fcmTokens.includes(token)) {
    this.fcmTokens.push(token);
    // Limit to 5 tokens per user (multiple devices)
    if (this.fcmTokens.length > 5) {
      this.fcmTokens = this.fcmTokens.slice(-5);
    }
    await this.save();
  }
};

/**
 * Remove FCM token
 * @param {string} token - FCM token to remove
 */
userSchema.methods.removeFcmToken = async function (token) {
  this.fcmTokens = this.fcmTokens.filter((t) => t !== token);
  await this.save();
};

// ==================== Static Methods ====================

/**
 * Find user by email and include password
 * @param {string} email - User email
 */
userSchema.statics.findByEmailWithPassword = function (email) {
  return this.findOne({ email: email.toLowerCase() }).select('+password +passwordHistory');
};

/**
 * Find user by Google ID
 * @param {string} googleId - Google ID
 */
userSchema.statics.findByGoogleId = function (googleId) {
  return this.findOne({ googleId });
};

/**
 * Generate enrollment number
 * @param {number} year - Year for enrollment
 */
userSchema.statics.generateEnrollmentNumber = async function (year = new Date().getFullYear()) {
  const prefix = `STU${year}`;

  // Find the last enrollment number for this year
  const lastStudent = await this.findOne({
    enrollmentNumber: { $regex: `^${prefix}` },
  })
    .sort({ enrollmentNumber: -1 })
    .select('enrollmentNumber');

  let sequence = 1;
  if (lastStudent && lastStudent.enrollmentNumber) {
    const lastSequence = parseInt(lastStudent.enrollmentNumber.slice(-5), 10);
    sequence = lastSequence + 1;
  }

  return `${prefix}${sequence.toString().padStart(5, '0')}`;
};

/**
 * Get students by batch with attendance summary
 * @param {ObjectId} batchId - Batch ID
 */
userSchema.statics.getStudentsByBatch = function (batchId) {
  return this.find({
    batch: batchId,
    role: ROLES.STUDENT,
    isActive: true,
  }).select('name email enrollmentNumber phone profilePicture courseStatus');
};

/**
 * Get teachers by branch
 * @param {ObjectId} branchId - Branch ID
 */
userSchema.statics.getTeachersByBranch = function (branchId) {
  return this.find({
    branch: branchId,
    role: ROLES.TEACHER,
    isActive: true,
  }).select('name email phone profilePicture');
};

const User = mongoose.model('User', userSchema);

module.exports = User;
