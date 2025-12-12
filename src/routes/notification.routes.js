/**
 * Notification Routes
 * Routes for notification management
 */

const express = require('express');
const router = express.Router();

const {
  authenticate,
  authorize,
  branchAdminOrAbove,
  teacherOrAbove,
} = require('../middleware/auth.middleware');

const { apiLimiter } = require('../middleware/rateLimiter.middleware');

const {
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const notificationService = require('../services/notification.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @route   GET /api/notifications
 * @desc    Get current user's notifications
 * @access  Authenticated
 */
router.get(
  '/',
  authenticate,
  paginationQuery,
       
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Get unread notification count
 * @access  Authenticated
 */
router.get(
  '/unread-count',
  authenticate,
  catchAsync(async (req, res) => {
    const count = await notificationService.getUnreadCount(req.user.id);

    res.json({
      success: true,
      data: { count },
    });
  })
);

/**
 * @route   GET /api/notifications/recent/:type
 * @desc    Get recent notifications by type
 * @access  Branch Admin+
 */
router.get(
  '/recent/:type',
  authenticate,
  branchAdminOrAbove,
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/notifications/:id
 * @desc    Get notification by ID
 * @access  Authenticated
 */
router.get(
  '/:id',
  authenticate,
  mongoIdParam('id'),
       
  catchAsync(async (req, res) => {
    const notification = await notificationService.getNotificationById(req.params.id);

    res.json({
      success: true,
      data: notification,
    });
  })
);

/**
 * @route   POST /api/notifications
 * @desc    Create notification
 * @access  Teacher+
 */
router.post(
  '/',
  authenticate,
  teacherOrAbove,
  apiLimiter,
  auditAction('notification_created'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/notifications/send-to-all
 * @desc    Send notification to all users
 * @access  Super Admin only
 */
router.post(
  '/send-to-all',
  authenticate,
  authorize('super_admin'),
  apiLimiter,
  auditAction('notification_sent_to_all'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/notifications/send-to-branch/:branchId
 * @desc    Send notification to a branch
 * @access  Branch Admin+
 */
router.post(
  '/send-to-branch/:branchId',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('branchId'),
       
  apiLimiter,
  auditAction('notification_sent_to_branch'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/notifications/send-to-batch/:batchId
 * @desc    Send notification to a batch
 * @access  Teacher+
 */
router.post(
  '/send-to-batch/:batchId',
  authenticate,
  teacherOrAbove,
  mongoIdParam('batchId'),
       
  apiLimiter,
  auditAction('notification_sent_to_batch'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/notifications/send-to-users
 * @desc    Send notification to specific users
 * @access  Teacher+
 */
router.post(
  '/send-to-users',
  authenticate,
  teacherOrAbove,
  apiLimiter,
  auditAction('notification_sent_to_users'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   POST /api/notifications/class-cancelled
 * @desc    Send class cancelled notification
 * @access  Teacher+
 */
router.post(
  '/class-cancelled',
  authenticate,
  teacherOrAbove,
  apiLimiter,
  auditAction('class_cancelled_notification'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   PUT /api/notifications/:id/read
 * @desc    Mark notification as read
 * @access  Authenticated
 */
router.put(
  '/:id/read',
  authenticate,
  mongoIdParam('id'),
       
  catchAsync(async (req, res) => {
    const notification = await notificationService.markAsRead(req.params.id, req.user.id);

    res.json({
      success: true,
      message: 'Notification marked as read',
      data: notification,
    });
  })
);

/**
 * @route   PUT /api/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Authenticated
 */
router.put(
  '/read-all',
  authenticate,
  catchAsync(async (req, res) => {
    await notificationService.markAllAsRead(req.user.id);

    res.json({
      success: true,
      message: 'All notifications marked as read',
    });
  })
);

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Delete notification
 * @access  Branch Admin+
 */
router.delete(
  '/:id',
  authenticate,
  branchAdminOrAbove,
  mongoIdParam('id'),
       
  auditAction('notification_deleted'),
  catchAsync(async (req, res) => {
    await notificationService.deleteNotification(req.params.id);

    res.json({
      success: true,
      message: 'Notification deleted',
    });
  })
);

module.exports = router;