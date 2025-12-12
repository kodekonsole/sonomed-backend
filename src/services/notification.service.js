/**
 * Notification Service
 * Handles in-app notifications and push notifications
 */

const { Notification, User } = require('../models');
const { emailService } = require('./email.service');
const ApiError = require('../utils/ApiError');
const { NOTIFICATION_TYPES, ROLES } = require('../config/constants');
const { calculatePagination } = require('../utils/helpers');

/**
 * Create notification
 * @param {Object} notificationData - Notification data
 * @param {string} senderId - Sender user ID
 */
const createNotification = async (notificationData, senderId) => {
  const {
    title,
    message,
    type,
    targetType,
    targetBranch,
    targetBatch,
    targetUsers,
    channels,
  } = notificationData;

  const notification = await Notification.create({
    title,
    message,
    type: type || NOTIFICATION_TYPES.GENERAL,
    targetType,
    targetBranch,
    targetBatch,
    targetUsers: targetUsers || [],
    sentBy: senderId,
    channels: channels || { email: false, push: false },
    isActive: true,
  });

  return notification;
};

/**
 * Send notification to all users
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {string} type - Notification type
 * @param {string} senderId - Sender user ID
 * @param {Object} channels - Channels to use (email, push)
 */
const sendToAll = async (title, message, type, senderId, channels = {}) => {
  const notification = await Notification.sendToAll(title, message, type, senderId, channels);

  if (channels.email) {
    // Get all active users
    const users = await User.find({ isActive: true }).select('email name');
    const emails = users.map((u) => u.email);

    // Send bulk email
    try {
      await emailService.sendBulkEmail(
        emails,
        title,
        message,
        `<p>${message}</p>`
      );
      notification.emailSent = true;
      await notification.save();
    } catch (error) {
      console.error('Failed to send bulk email:', error.message);
    }
  }

  return notification;
};

/**
 * Send notification to a branch
 * @param {string} branchId - Branch ID
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {string} type - Notification type
 * @param {string} senderId - Sender user ID
 * @param {Object} channels - Channels to use
 */
const sendToBranch = async (branchId, title, message, type, senderId, channels = {}) => {
  const notification = await Notification.sendToBranch(branchId, title, message, type, senderId, channels);

  if (channels.email) {
    const users = await User.find({ branch: branchId, isActive: true }).select('email');
    const emails = users.map((u) => u.email);

    try {
      await emailService.sendBulkEmail(emails, title, message, `<p>${message}</p>`);
      notification.emailSent = true;
      await notification.save();
    } catch (error) {
      console.error('Failed to send branch email:', error.message);
    }
  }

  return notification;
};

/**
 * Send notification to a batch
 * @param {string} batchId - Batch ID
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {string} type - Notification type
 * @param {string} senderId - Sender user ID
 * @param {Object} channels - Channels to use
 */
const sendToBatch = async (batchId, title, message, type, senderId, channels = {}) => {
  const notification = await Notification.sendToBatch(batchId, title, message, type, senderId, channels);

  if (channels.email) {
    const users = await User.find({
      batch: batchId,
      role: ROLES.STUDENT,
      isActive: true,
    }).select('email');
    const emails = users.map((u) => u.email);

    try {
      await emailService.sendBulkEmail(emails, title, message, `<p>${message}</p>`);
      notification.emailSent = true;
      await notification.save();
    } catch (error) {
      console.error('Failed to send batch email:', error.message);
    }
  }

  return notification;
};

/**
 * Send notification to specific users
 * @param {string[]} userIds - Array of user IDs
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {string} type - Notification type
 * @param {string} senderId - Sender user ID
 * @param {Object} channels - Channels to use
 */
const sendToUsers = async (userIds, title, message, type, senderId, channels = {}) => {
  const notification = await Notification.sendToUsers(userIds, title, message, type, senderId, channels);

  if (channels.email) {
    const users = await User.find({ _id: { $in: userIds }, isActive: true }).select('email');
    const emails = users.map((u) => u.email);

    try {
      await emailService.sendBulkEmail(emails, title, message, `<p>${message}</p>`);
      notification.emailSent = true;
      await notification.save();
    } catch (error) {
      console.error('Failed to send user email:', error.message);
    }
  }

  return notification;
};

/**
 * Get notifications for a user
 * @param {string} userId - User ID
 * @param {Object} options - Filter options
 */
const getUserNotifications = async (userId, options = {}) => {
  const { page = 1, limit = 20, unreadOnly = false } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const user = await User.findById(userId).select('branch batch');
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Build query for notifications user can see
  const query = {
    isActive: true,
    $or: [
      { targetType: 'all' },
      { targetType: 'branch', targetBranch: user.branch },
      { targetType: 'batch', targetBatch: user.batch },
      { targetType: 'individual', targetUsers: userId },
    ],
  };

  if (unreadOnly) {
    query.readBy = { $ne: userId };
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .populate('sentBy', 'name')
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({ ...query, readBy: { $ne: userId } }),
  ]);

  // Add read status to each notification
  const notificationsWithReadStatus = notifications.map((n) => ({
    ...n,
    isRead: n.readBy?.includes(userId) || false,
  }));

  return {
    notifications: notificationsWithReadStatus,
    unreadCount,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get unread notification count for a user
 * @param {string} userId - User ID
 */
const getUnreadCount = async (userId) => {
  const user = await User.findById(userId).select('branch batch');
  if (!user) {
    return 0;
  }

  const query = {
    isActive: true,
    readBy: { $ne: userId },
    $or: [
      { targetType: 'all' },
      { targetType: 'branch', targetBranch: user.branch },
      { targetType: 'batch', targetBatch: user.batch },
      { targetType: 'individual', targetUsers: userId },
    ],
  };

  return Notification.countDocuments(query);
};

/**
 * Mark notification as read
 * @param {string} notificationId - Notification ID
 * @param {string} userId - User ID
 */
const markAsRead = async (notificationId, userId) => {
  const notification = await Notification.findById(notificationId);

  if (!notification) {
    throw ApiError.notFound('Notification not found');
  }

  if (!notification.readBy.includes(userId)) {
    notification.readBy.push(userId);
    await notification.save();
  }

  return notification;
};

/**
 * Mark all notifications as read for a user
 * @param {string} userId - User ID
 */
const markAllAsRead = async (userId) => {
  const user = await User.findById(userId).select('branch batch');
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const query = {
    isActive: true,
    readBy: { $ne: userId },
    $or: [
      { targetType: 'all' },
      { targetType: 'branch', targetBranch: user.branch },
      { targetType: 'batch', targetBatch: user.batch },
      { targetType: 'individual', targetUsers: userId },
    ],
  };

  await Notification.updateMany(query, { $addToSet: { readBy: userId } });

  return { message: 'All notifications marked as read' };
};

/**
 * Delete notification
 * @param {string} notificationId - Notification ID
 */
const deleteNotification = async (notificationId) => {
  const notification = await Notification.findByIdAndUpdate(
    notificationId,
    { isActive: false },
    { new: true }
  );

  if (!notification) {
    throw ApiError.notFound('Notification not found');
  }

  return { message: 'Notification deleted' };
};

/**
 * Get notification by ID
 * @param {string} notificationId - Notification ID
 */
const getNotificationById = async (notificationId) => {
  const notification = await Notification.findById(notificationId)
    .populate('sentBy', 'name email')
    .populate('targetBranch', 'name code')
    .populate('targetBatch', 'name code');

  if (!notification) {
    throw ApiError.notFound('Notification not found');
  }

  return notification;
};

/**
 * Send class cancelled notification
 * @param {string} batchId - Batch ID
 * @param {string} batchName - Batch name
 * @param {string} date - Cancelled date
 * @param {string} reason - Cancellation reason
 * @param {string} senderId - Sender user ID
 */
const sendClassCancelledNotification = async (batchId, batchName, date, reason, senderId) => {
  const title = 'Class Cancelled';
  const message = `Class for ${batchName} on ${date} has been cancelled. ${reason ? `Reason: ${reason}` : ''}`;

  const notification = await sendToBatch(
    batchId,
    title,
    message,
    NOTIFICATION_TYPES.CLASS_CANCELLED,
    senderId,
    { email: true, push: true }
  );

  return notification;
};

/**
 * Send new material notification
 * @param {Object} material - Study material object
 * @param {string} senderId - Sender user ID
 */
const sendNewMaterialNotification = async (material, senderId) => {
  const title = 'New Study Material';
  const message = `New study material "${material.title}" has been uploaded.`;

  // Send to target batches
  if (material.batches && material.batches.length > 0) {
    for (const batchId of material.batches) {
      await sendToBatch(
        batchId,
        title,
        message,
        NOTIFICATION_TYPES.NEW_MATERIAL,
        senderId,
        { email: true }
      );
    }
  }

  // Send to target branches
  if (material.branches && material.branches.length > 0 && !material.batches?.length) {
    for (const branchId of material.branches) {
      await sendToBranch(
        branchId,
        title,
        message,
        NOTIFICATION_TYPES.NEW_MATERIAL,
        senderId,
        { email: true }
      );
    }
  }

  // If public, send to all
  if (material.isPublic) {
    await sendToAll(title, message, NOTIFICATION_TYPES.NEW_MATERIAL, senderId, { email: false });
  }
};

/**
 * Send payment reminder notification
 * @param {string} studentId - Student ID
 * @param {number} amount - Amount due
 * @param {string} dueDate - Due date
 * @param {string} senderId - Sender user ID
 */
const sendPaymentReminderNotification = async (studentId, amount, dueDate, senderId) => {
  const title = 'Payment Reminder';
  const message = `Your payment of ₹${amount.toLocaleString()} is due on ${dueDate}. Please make the payment to avoid late fees.`;

  const notification = await sendToUsers(
    [studentId],
    title,
    message,
    NOTIFICATION_TYPES.PAYMENT_REMINDER,
    senderId,
    { email: true }
  );

  return notification;
};

/**
 * Get recent notifications by type
 * @param {string} type - Notification type
 * @param {number} limit - Number of notifications
 */
const getRecentByType = async (type, limit = 10) => {
  return Notification.getRecentByType(type, limit);
};

module.exports = {
  createNotification,
  sendToAll,
  sendToBranch,
  sendToBatch,
  sendToUsers,
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getNotificationById,
  // Specific notifications
  sendClassCancelledNotification,
  sendNewMaterialNotification,
  sendPaymentReminderNotification,
  getRecentByType,
};