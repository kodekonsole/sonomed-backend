/**
 * Notification Controller
 * Handles notification management operations
 */

const notificationService = require('../services/notification.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Get current user's notifications
 * @route   GET /api/notifications
 * @access  Authenticated
 */
const getNotifications = catchAsync(async (req, res) => {
  const { page, limit, unreadOnly } = req.query;

  const result = await notificationService.getUserNotifications(req.user.id, {
    page,
    limit,
    unreadOnly: unreadOnly === 'true',
  });

  res.json({
    success: true,
    data: result.notifications,
    unreadCount: result.unreadCount,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get unread notification count
 * @route   GET /api/notifications/unread-count
 * @access  Authenticated
 */
const getUnreadCount = catchAsync(async (req, res) => {
  const count = await notificationService.getUnreadCount(req.user.id);

  res.json({
    success: true,
    data: { count },
  });
});

/**
 * @desc    Get recent notifications by type
 * @route   GET /api/notifications/recent/:type
 * @access  Branch Admin+
 */
const getRecentByType = catchAsync(async (req, res) => {
  const { type } = req.params;
  const { limit } = req.query;

  const notifications = await notificationService.getRecentByType(
    type,
    limit ? parseInt(limit) : 10
  );

  res.json({
    success: true,
    data: notifications,
  });
});

/**
 * @desc    Get notification by ID
 * @route   GET /api/notifications/:id
 * @access  Authenticated
 */
const getNotificationById = catchAsync(async (req, res) => {
  const notification = await notificationService.getNotificationById(req.params.id);

  res.json({
    success: true,
    data: notification,
  });
});

/**
 * @desc    Create notification
 * @route   POST /api/notifications
 * @access  Teacher+
 */
const createNotification = catchAsync(async (req, res) => {
  const { title, message, type, targetType, targetBranch, targetBatch, targetUsers, channels } = req.body;

  if (!title || !message || !targetType) {
    return res.status(400).json({
      success: false,
      message: 'Title, message, and target type are required',
    });
  }

  const notification = await notificationService.createNotification(
    { title, message, type, targetType, targetBranch, targetBatch, targetUsers, channels },
    req.user.id
  );

  res.status(201).json({
    success: true,
    message: 'Notification created successfully',
    data: notification,
  });
});

/**
 * @desc    Send notification to all users
 * @route   POST /api/notifications/send-to-all
 * @access  Super Admin only
 */
const sendToAll = catchAsync(async (req, res) => {
  const { title, message, type, channels } = req.body;

  if (!title || !message) {
    return res.status(400).json({
      success: false,
      message: 'Title and message are required',
    });
  }

  const notification = await notificationService.sendToAll(
    title,
    message,
    type || 'general',
    req.user.id,
    channels || {}
  );

  res.status(201).json({
    success: true,
    message: 'Notification sent to all users',
    data: notification,
  });
});

/**
 * @desc    Send notification to a branch
 * @route   POST /api/notifications/send-to-branch/:branchId
 * @access  Branch Admin+
 */
const sendToBranch = catchAsync(async (req, res) => {
  // Branch admins can only send to their own branch
  if (req.user.role === 'branch_admin' && req.params.branchId !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  const { title, message, type, channels } = req.body;

  if (!title || !message) {
    return res.status(400).json({
      success: false,
      message: 'Title and message are required',
    });
  }

  const notification = await notificationService.sendToBranch(
    req.params.branchId,
    title,
    message,
    type || 'general',
    req.user.id,
    channels || {}
  );

  res.status(201).json({
    success: true,
    message: 'Notification sent to branch',
    data: notification,
  });
});

/**
 * @desc    Send notification to a batch
 * @route   POST /api/notifications/send-to-batch/:batchId
 * @access  Teacher+
 */
const sendToBatch = catchAsync(async (req, res) => {
  const { title, message, type, channels } = req.body;

  if (!title || !message) {
    return res.status(400).json({
      success: false,
      message: 'Title and message are required',
    });
  }

  const notification = await notificationService.sendToBatch(
    req.params.batchId,
    title,
    message,
    type || 'general',
    req.user.id,
    channels || {}
  );

  res.status(201).json({
    success: true,
    message: 'Notification sent to batch',
    data: notification,
  });
});

/**
 * @desc    Send notification to specific users
 * @route   POST /api/notifications/send-to-users
 * @access  Teacher+
 */
const sendToUsers = catchAsync(async (req, res) => {
  const { userIds, title, message, type, channels } = req.body;

  if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'User IDs array is required',
    });
  }

  if (!title || !message) {
    return res.status(400).json({
      success: false,
      message: 'Title and message are required',
    });
  }

  const notification = await notificationService.sendToUsers(
    userIds,
    title,
    message,
    type || 'general',
    req.user.id,
    channels || {}
  );

  res.status(201).json({
    success: true,
    message: 'Notification sent to users',
    data: notification,
  });
});

/**
 * @desc    Send class cancelled notification
 * @route   POST /api/notifications/class-cancelled
 * @access  Teacher+
 */
const sendClassCancelledNotification = catchAsync(async (req, res) => {
  const { batchId, batchName, date, reason } = req.body;

  if (!batchId || !batchName || !date) {
    return res.status(400).json({
      success: false,
      message: 'Batch ID, batch name, and date are required',
    });
  }

  const notification = await notificationService.sendClassCancelledNotification(
    batchId,
    batchName,
    date,
    reason,
    req.user.id
  );

  res.status(201).json({
    success: true,
    message: 'Class cancelled notification sent',
    data: notification,
  });
});

/**
 * @desc    Mark notification as read
 * @route   PUT /api/notifications/:id/read
 * @access  Authenticated
 */
const markAsRead = catchAsync(async (req, res) => {
  const notification = await notificationService.markAsRead(req.params.id, req.user.id);

  res.json({
    success: true,
    message: 'Notification marked as read',
    data: notification,
  });
});

/**
 * @desc    Mark all notifications as read
 * @route   PUT /api/notifications/read-all
 * @access  Authenticated
 */
const markAllAsRead = catchAsync(async (req, res) => {
  await notificationService.markAllAsRead(req.user.id);

  res.json({
    success: true,
    message: 'All notifications marked as read',
  });
});

/**
 * @desc    Delete notification
 * @route   DELETE /api/notifications/:id
 * @access  Branch Admin+
 */
const deleteNotification = catchAsync(async (req, res) => {
  await notificationService.deleteNotification(req.params.id);

  res.json({
    success: true,
    message: 'Notification deleted',
  });
});

module.exports = {
  getNotifications,
  getUnreadCount,
  getRecentByType,
  getNotificationById,
  createNotification,
  sendToAll,
  sendToBranch,
  sendToBatch,
  sendToUsers,
  sendClassCancelledNotification,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};