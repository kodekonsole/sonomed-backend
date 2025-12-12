/**
 * Notification Model
 * Handles email and push notifications
 */

const mongoose = require('mongoose');
const { NOTIFICATION_TYPES, NOTIFICATION_TARGET_TYPES } = require('../config/constants');

const notificationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      maxlength: [2000, 'Message cannot exceed 2000 characters'],
    },
    type: {
      type: String,
      enum: {
        values: Object.values(NOTIFICATION_TYPES),
        message: 'Invalid notification type: {VALUE}',
      },
      default: NOTIFICATION_TYPES.GENERAL,
    },
    // Targeting
    targetType: {
      type: String,
      enum: {
        values: Object.values(NOTIFICATION_TARGET_TYPES),
        message: 'Invalid target type: {VALUE}',
      },
      required: [true, 'Target type is required'],
    },
    targetBranch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
    },
    targetBatch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
    },
    targetUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    // Delivery channels
    channels: {
      email: {
        type: Boolean,
        default: false,
      },
      push: {
        type: Boolean,
        default: true,
      },
      inApp: {
        type: Boolean,
        default: true,
      },
    },
    // Email specific
    emailSubject: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    emailTemplate: {
      type: String,
      trim: true,
    },
    // Delivery status
    deliveryStatus: {
      totalRecipients: {
        type: Number,
        default: 0,
      },
      delivered: {
        type: Number,
        default: 0,
      },
      failed: {
        type: Number,
        default: 0,
      },
      read: {
        type: Number,
        default: 0,
      },
    },
    // Individual read status (for in-app)
    readBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        readAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    // Scheduling
    scheduledFor: {
      type: Date,
    },
    sentAt: {
      type: Date,
    },
    isSent: {
      type: Boolean,
      default: false,
    },
    // Metadata
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Created by is required'],
    },
    isActive: {
      type: Boolean,
      default: true,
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
notificationSchema.index({ targetType: 1, isActive: 1 });
notificationSchema.index({ targetBranch: 1 });
notificationSchema.index({ targetBatch: 1 });
notificationSchema.index({ targetUsers: 1 });
notificationSchema.index({ type: 1 });
notificationSchema.index({ isSent: 1, scheduledFor: 1 });
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ 'readBy.user': 1 });

// ==================== Virtual Properties ====================

// Check if notification is scheduled for future
notificationSchema.virtual('isScheduled').get(function () {
  return this.scheduledFor && this.scheduledFor > new Date() && !this.isSent;
});

// Read percentage
notificationSchema.virtual('readPercentage').get(function () {
  if (!this.deliveryStatus.totalRecipients) {return 0;}
  return Math.round((this.deliveryStatus.read / this.deliveryStatus.totalRecipients) * 100);
});

// ==================== Static Methods ====================

/**
 * Get notifications for a user
 * @param {ObjectId} userId - User ID
 * @param {ObjectId} branchId - User's branch ID
 * @param {ObjectId} batchId - User's batch ID
 * @param {Object} options - Query options
 */
notificationSchema.statics.getForUser = function (userId, branchId, batchId, options = {}) {
  const query = {
    isActive: true,
    isSent: true,
    $or: [
      { targetType: NOTIFICATION_TARGET_TYPES.ALL },
      { targetType: NOTIFICATION_TARGET_TYPES.INDIVIDUAL, targetUsers: userId },
    ],
  };

  // Add branch targeting if user has a branch
  if (branchId) {
    query.$or.push({
      targetType: NOTIFICATION_TARGET_TYPES.BRANCH,
      targetBranch: branchId,
    });
  }

  // Add batch targeting if user has a batch
  if (batchId) {
    query.$or.push({
      targetType: NOTIFICATION_TARGET_TYPES.BATCH,
      targetBatch: batchId,
    });
  }

  let queryBuilder = this.find(query)
    .populate('createdBy', 'name')
    .sort({ createdAt: -1 });

  if (options.unreadOnly) {
    queryBuilder = queryBuilder.where('readBy.user').ne(userId);
  }

  if (options.limit) {
    queryBuilder = queryBuilder.limit(options.limit);
  }

  if (options.skip) {
    queryBuilder = queryBuilder.skip(options.skip);
  }

  return queryBuilder;
};

/**
 * Get unread count for a user
 * @param {ObjectId} userId - User ID
 * @param {ObjectId} branchId - User's branch ID
 * @param {ObjectId} batchId - User's batch ID
 */
notificationSchema.statics.getUnreadCount = async function (userId, branchId, batchId) {
  const query = {
    isActive: true,
    isSent: true,
    'readBy.user': { $ne: userId },
    $or: [
      { targetType: NOTIFICATION_TARGET_TYPES.ALL },
      { targetType: NOTIFICATION_TARGET_TYPES.INDIVIDUAL, targetUsers: userId },
    ],
  };

  if (branchId) {
    query.$or.push({
      targetType: NOTIFICATION_TARGET_TYPES.BRANCH,
      targetBranch: branchId,
    });
  }

  if (batchId) {
    query.$or.push({
      targetType: NOTIFICATION_TARGET_TYPES.BATCH,
      targetBatch: batchId,
    });
  }

  return this.countDocuments(query);
};

/**
 * Get scheduled notifications ready to send
 */
notificationSchema.statics.getReadyToSend = function () {
  const now = new Date();
  return this.find({
    isActive: true,
    isSent: false,
    scheduledFor: { $lte: now },
  }).populate('createdBy', 'name email');
};

/**
 * Get notifications created by a user
 * @param {ObjectId} userId - User ID
 */
notificationSchema.statics.getByCreator = function (userId) {
  return this.find({ createdBy: userId })
    .sort({ createdAt: -1 })
    .populate('targetBranch', 'name')
    .populate('targetBatch', 'name code');
};

/**
 * Get notification statistics for a branch
 * @param {ObjectId} branchId - Branch ID
 * @param {number} days - Number of days to look back
 */
notificationSchema.statics.getBranchStats = async function (branchId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const stats = await this.aggregate([
    {
      $match: {
        $or: [
          { targetType: NOTIFICATION_TARGET_TYPES.ALL },
          { targetBranch: new mongoose.Types.ObjectId(branchId) },
        ],
        createdAt: { $gte: startDate },
        isSent: true,
      },
    },
    {
      $group: {
        _id: '$type',
        count: { $sum: 1 },
        totalRecipients: { $sum: '$deliveryStatus.totalRecipients' },
        totalRead: { $sum: '$deliveryStatus.read' },
      },
    },
  ]);

  return stats;
};

/**
 * Create quick notification templates
 */
notificationSchema.statics.quickTemplates = {
  classCancel: (batchId, date, reason) => ({
    title: 'Class Cancelled',
    message: `Class scheduled for ${date} has been cancelled. Reason: ${reason}`,
    type: NOTIFICATION_TYPES.CLASS_CANCELLED,
    targetType: NOTIFICATION_TARGET_TYPES.BATCH,
    targetBatch: batchId,
    channels: { email: true, push: true, inApp: true },
  }),

  paymentReminder: (userId, amount, dueDate) => ({
    title: 'Payment Reminder',
    message: `Your payment of ₹${amount.toLocaleString()} is due on ${dueDate}. Please ensure timely payment.`,
    type: NOTIFICATION_TYPES.PAYMENT_REMINDER,
    targetType: NOTIFICATION_TARGET_TYPES.INDIVIDUAL,
    targetUsers: [userId],
    channels: { email: true, push: true, inApp: true },
  }),

  newMaterial: (batchId, materialTitle) => ({
    title: 'New Study Material',
    message: `New study material "${materialTitle}" has been uploaded. Check your materials section.`,
    type: NOTIFICATION_TYPES.NEW_MATERIAL,
    targetType: NOTIFICATION_TARGET_TYPES.BATCH,
    targetBatch: batchId,
    channels: { push: true, inApp: true },
  }),

  leaveApproved: (userId, dates) => ({
    title: 'Leave Request Approved',
    message: `Your leave request for ${dates} has been approved.`,
    type: NOTIFICATION_TYPES.LEAVE_APPROVED,
    targetType: NOTIFICATION_TARGET_TYPES.INDIVIDUAL,
    targetUsers: [userId],
    channels: { email: true, push: true, inApp: true },
  }),

  leaveRejected: (userId, dates, reason) => ({
    title: 'Leave Request Rejected',
    message: `Your leave request for ${dates} has been rejected. Reason: ${reason}`,
    type: NOTIFICATION_TYPES.LEAVE_REJECTED,
    targetType: NOTIFICATION_TARGET_TYPES.INDIVIDUAL,
    targetUsers: [userId],
    channels: { email: true, push: true, inApp: true },
  }),
};

// ==================== Instance Methods ====================

/**
 * Mark as read by a user
 * @param {ObjectId} userId - User ID
 */
notificationSchema.methods.markAsRead = async function (userId) {
  // Check if already read
  const alreadyRead = this.readBy.some((r) => r.user.equals(userId));

  if (!alreadyRead) {
    this.readBy.push({
      user: userId,
      readAt: new Date(),
    });
    this.deliveryStatus.read = this.readBy.length;
    await this.save();
  }

  return this;
};

/**
 * Check if read by a user
 * @param {ObjectId} userId - User ID
 */
notificationSchema.methods.isReadBy = function (userId) {
  return this.readBy.some((r) => r.user.equals(userId));
};

/**
 * Mark as sent
 */
notificationSchema.methods.markAsSent = async function () {
  this.isSent = true;
  this.sentAt = new Date();
  await this.save();
  return this;
};

/**
 * Update delivery status
 * @param {Object} status - Status updates
 */
notificationSchema.methods.updateDeliveryStatus = async function (status) {
  if (status.totalRecipients !== undefined) {
    this.deliveryStatus.totalRecipients = status.totalRecipients;
  }
  if (status.delivered !== undefined) {
    this.deliveryStatus.delivered = status.delivered;
  }
  if (status.failed !== undefined) {
    this.deliveryStatus.failed = status.failed;
  }
  await this.save();
  return this;
};

/**
 * Get target user IDs based on targeting
 */
notificationSchema.methods.getTargetUserIds = async function () {
  const User = mongoose.model('User');

  switch (this.targetType) {
    case NOTIFICATION_TARGET_TYPES.ALL: {
      const allUsers = await User.find({ isActive: true }).select('_id');
      return allUsers.map((u) => u._id);
    }

    case NOTIFICATION_TARGET_TYPES.BRANCH: {
      const branchUsers = await User.find({
        branch: this.targetBranch,
        isActive: true,
      }).select('_id');
      return branchUsers.map((u) => u._id);
    }

    case NOTIFICATION_TARGET_TYPES.BATCH: {
      const batchUsers = await User.find({
        batch: this.targetBatch,
        isActive: true,
      }).select('_id');
      return batchUsers.map((u) => u._id);
    }

    case NOTIFICATION_TARGET_TYPES.INDIVIDUAL:
      return this.targetUsers;

    default:
      return [];
  }
};

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
