/**
 * Audit Log Model
 * Tracks security and important system events
 * Uses TTL index for automatic expiration
 */

const mongoose = require('mongoose');
const { AUDIT_EVENTS, AUDIT_SEVERITY } = require('../config/constants');

const auditLogSchema = new mongoose.Schema(
  {
    event: {
      type: String,
      enum: {
        values: Object.values(AUDIT_EVENTS),
        message: 'Invalid event type: {VALUE}',
      },
      required: [true, 'Event type is required'],
    },
    severity: {
      type: String,
      enum: Object.values(AUDIT_SEVERITY),
      default: AUDIT_SEVERITY.LOW,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    userEmail: {
      type: String,
      lowercase: true,
      trim: true,
    },
    userRole: {
      type: String,
      trim: true,
    },
    ipAddress: {
      type: String,
      trim: true,
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    resource: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    action: {
      type: String,
      trim: true,
      maxlength: 50,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
    },
    success: {
      type: Boolean,
      default: true,
    },
    errorMessage: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    requestId: {
      type: String,
      trim: true,
    },
    sessionId: {
      type: String,
      trim: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
    // Using regular collection, TTL handles cleanup
    toJSON: {
      transform: function (doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

// ==================== Indexes ====================
auditLogSchema.index({ event: 1 });
auditLogSchema.index({ user: 1 });
auditLogSchema.index({ userEmail: 1 });
auditLogSchema.index({ ipAddress: 1 });
auditLogSchema.index({ severity: 1 });
auditLogSchema.index({ resource: 1, resourceId: 1 });
auditLogSchema.index({ branch: 1 });
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ success: 1 });

// TTL index - automatically delete logs after 90 days
const retentionDays = parseInt(process.env.AUDIT_LOG_RETENTION_DAYS || '90', 10);
auditLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: retentionDays * 24 * 60 * 60 },
);

// ==================== Static Methods ====================

/**
 * Log an event
 * @param {Object} data - Log data
 */
auditLogSchema.statics.log = async function (data) {
  try {
    // Sanitize sensitive data from details
    if (data.details) {
      data.details = sanitizeSensitiveData(data.details);
    }
    if (data.previousValue) {
      data.previousValue = sanitizeSensitiveData(data.previousValue);
    }
    if (data.newValue) {
      data.newValue = sanitizeSensitiveData(data.newValue);
    }

    const log = new this(data);
    await log.save();
    return log;
  } catch (error) {
    console.error('Audit log error:', error.message);
    // Don't throw - logging should never break the application
    return null;
  }
};

/**
 * Log authentication event
 * @param {Object} data - Event data
 */
auditLogSchema.statics.logAuth = function (data) {
  return this.log({
    ...data,
    severity: data.success ? AUDIT_SEVERITY.LOW : AUDIT_SEVERITY.HIGH,
    resource: 'auth',
  });
};

/**
 * Log security event (high severity)
 * @param {Object} data - Event data
 */
auditLogSchema.statics.logSecurity = function (data) {
  return this.log({
    ...data,
    severity: AUDIT_SEVERITY.CRITICAL,
    resource: 'security',
  });
};

/**
 * Log data change
 * @param {Object} data - Event data
 */
auditLogSchema.statics.logDataChange = function (data) {
  return this.log({
    ...data,
    severity: AUDIT_SEVERITY.MEDIUM,
  });
};

/**
 * Get logs for a user
 * @param {ObjectId} userId - User ID
 * @param {Object} options - Query options
 */
auditLogSchema.statics.getByUser = function (userId, options = {}) {
  const query = { user: userId };

  if (options.event) {query.event = options.event;}
  if (options.startDate || options.endDate) {
    query.createdAt = {};
    if (options.startDate) {query.createdAt.$gte = options.startDate;}
    if (options.endDate) {query.createdAt.$lte = options.endDate;}
  }

  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(options.limit || 100);
};

/**
 * Get logs by IP address
 * @param {string} ipAddress - IP address
 * @param {Object} options - Query options
 */
auditLogSchema.statics.getByIP = function (ipAddress, options = {}) {
  const query = { ipAddress };

  if (options.event) {query.event = options.event;}
  if (options.hours) {
    const since = new Date();
    since.setHours(since.getHours() - options.hours);
    query.createdAt = { $gte: since };
  }

  return this.find(query).sort({ createdAt: -1 });
};

/**
 * Get failed login attempts for an email
 * @param {string} email - Email address
 * @param {number} hours - Hours to look back
 */
auditLogSchema.statics.getFailedLogins = function (email, hours = 24) {
  const since = new Date();
  since.setHours(since.getHours() - hours);

  return this.find({
    userEmail: email.toLowerCase(),
    event: AUDIT_EVENTS.LOGIN_FAILED,
    createdAt: { $gte: since },
  }).sort({ createdAt: -1 });
};

/**
 * Count failed login attempts
 * @param {string} email - Email address
 * @param {number} minutes - Minutes to look back
 */
auditLogSchema.statics.countFailedLogins = function (email, minutes = 15) {
  const since = new Date();
  since.setMinutes(since.getMinutes() - minutes);

  return this.countDocuments({
    userEmail: email.toLowerCase(),
    event: AUDIT_EVENTS.LOGIN_FAILED,
    createdAt: { $gte: since },
  });
};

/**
 * Get security alerts (high/critical severity events)
 * @param {Object} options - Query options
 */
auditLogSchema.statics.getSecurityAlerts = function (options = {}) {
  const query = {
    severity: { $in: [AUDIT_SEVERITY.HIGH, AUDIT_SEVERITY.CRITICAL] },
  };

  if (options.hours) {
    const since = new Date();
    since.setHours(since.getHours() - options.hours);
    query.createdAt = { $gte: since };
  }

  if (options.branchId) {
    query.branch = options.branchId;
  }

  return this.find(query)
    .populate('user', 'name email')
    .sort({ createdAt: -1 })
    .limit(options.limit || 100);
};

/**
 * Get activity summary for a branch
 * @param {ObjectId} branchId - Branch ID
 * @param {number} days - Days to look back
 */
auditLogSchema.statics.getBranchActivitySummary = async function (branchId, days = 7) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const summary = await this.aggregate([
    {
      $match: {
        branch: new mongoose.Types.ObjectId(branchId),
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: {
          event: '$event',
          date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        },
        count: { $sum: 1 },
        successCount: { $sum: { $cond: ['$success', 1, 0] } },
        failCount: { $sum: { $cond: ['$success', 0, 1] } },
      },
    },
    {
      $group: {
        _id: '$_id.event',
        dailyStats: {
          $push: {
            date: '$_id.date',
            total: '$count',
            success: '$successCount',
            failed: '$failCount',
          },
        },
        totalCount: { $sum: '$count' },
      },
    },
    { $sort: { totalCount: -1 } },
  ]);

  return summary;
};

/**
 * Get login activity summary
 * @param {number} days - Days to look back
 */
auditLogSchema.statics.getLoginSummary = async function (days = 7) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  return this.aggregate([
    {
      $match: {
        event: { $in: [AUDIT_EVENTS.LOGIN_SUCCESS, AUDIT_EVENTS.LOGIN_FAILED] },
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          event: '$event',
        },
        count: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userEmail' },
      },
    },
    {
      $group: {
        _id: '$_id.date',
        successCount: {
          $sum: { $cond: [{ $eq: ['$_id.event', AUDIT_EVENTS.LOGIN_SUCCESS] }, '$count', 0] },
        },
        failedCount: {
          $sum: { $cond: [{ $eq: ['$_id.event', AUDIT_EVENTS.LOGIN_FAILED] }, '$count', 0] },
        },
        uniqueSuccessUsers: {
          $push: {
            $cond: [{ $eq: ['$_id.event', AUDIT_EVENTS.LOGIN_SUCCESS] }, '$uniqueUsers', []],
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);
};

/**
 * Detect potential brute force attacks
 * @param {number} threshold - Number of failed attempts to trigger
 * @param {number} windowMinutes - Time window in minutes
 */
auditLogSchema.statics.detectBruteForce = async function (threshold = 10, windowMinutes = 15) {
  const since = new Date();
  since.setMinutes(since.getMinutes() - windowMinutes);

  const suspects = await this.aggregate([
    {
      $match: {
        event: AUDIT_EVENTS.LOGIN_FAILED,
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: '$ipAddress',
        attempts: { $sum: 1 },
        targetEmails: { $addToSet: '$userEmail' },
        firstAttempt: { $min: '$createdAt' },
        lastAttempt: { $max: '$createdAt' },
      },
    },
    {
      $match: {
        attempts: { $gte: threshold },
      },
    },
    { $sort: { attempts: -1 } },
  ]);

  return suspects;
};

/**
 * Helper function to sanitize sensitive data
 */
function sanitizeSensitiveData(data) {
  if (!data || typeof data !== 'object') {return data;}

  const sensitiveFields = [
    'password',
    'passwordHash',
    'twoFactorSecret',
    'twoFactorBackupCodes',
    'refreshToken',
    'accessToken',
    'token',
    'secret',
    'apiKey',
    'creditCard',
    'ssn',
  ];

  const sanitized = { ...data };

  for (const field of sensitiveFields) {
    if (sanitized[field]) {
      sanitized[field] = '[REDACTED]';
    }
  }

  return sanitized;
}

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;
