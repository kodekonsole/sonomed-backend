/**
 * User Service
 * Handles user CRUD operations and management
 */

const { User } = require('../models');
const { authService } = require('./auth.service');
const ApiError = require('../utils/ApiError');
const { ROLES, AUTH_PROVIDERS } = require('../config/constants');
const { calculatePagination, sanitizeObject } = require('../utils/helpers');

/**
 * Get all users with filters and pagination
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getUsers = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  // Build query
  const query = {};

  if (filters.role) {
    query.role = filters.role;
  }

  if (filters.branch) {
    query.branch = filters.branch;
  }

  if (filters.batch) {
    query.batch = filters.batch;
  }

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { email: { $regex: filters.search, $options: 'i' } },
      { enrollmentNumber: { $regex: filters.search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes')
      .populate('branch', 'name code')
      .populate('batch', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    User.countDocuments(query),
  ]);

  return {
    users,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get user by ID
 * @param {string} userId - User ID
 */
const getUserById = async (userId) => {
  const user = await User.findById(userId)
    .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes')
    .populate('branch', 'name code address')
    .populate('batch', 'name code course startDate endDate');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
};

/**
 * Get user by email
 * @param {string} email - User email
 */
const getUserByEmail = async (email) => {
  const user = await User.findOne({ email: email.toLowerCase() })
    .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes');

  return user;
};

/**
 * Create new user
 * @param {Object} userData - User data
 * @param {string} creatorId - ID of user creating this user
 */
const createUser = async (userData, creatorId = null) => {
  const { email, password, role, ...rest } = userData;

  // Check if email exists
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw ApiError.conflict('Email already registered');
  }

  // Validate password if provided
  if (password) {
    const validation = authService.validatePasswordStrength(password);
    if (!validation.valid) {
      throw ApiError.badRequest(validation.errors.join(', '));
    }
  }

  // Create user
  const user = await User.create({
    email: email.toLowerCase(),
    password,
    role,
    authProvider: AUTH_PROVIDERS.LOCAL,
    createdBy: creatorId,
    ...rest,
  });

  return sanitizeObject(user.toObject(), [
    'password',
    'passwordHistory',
    'twoFactorSecret',
    'twoFactorBackupCodes',
  ]);
};

/**
 * Update user
 * @param {string} userId - User ID
 * @param {Object} updateData - Data to update
 * @param {string} updaterId - ID of user making the update
 */
const updateUser = async (userId, updateData, updaterId = null) => {
  const user = await User.findById(userId);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Prevent updating sensitive fields directly
  const forbiddenFields = [
    'password',
    'passwordHistory',
    'twoFactorSecret',
    'twoFactorBackupCodes',
    'failedLoginAttempts',
    'lockUntil',
    'googleId',
    'authProvider',
  ];

  forbiddenFields.forEach((field) => {
    delete updateData[field];
  });

  // Update user
  Object.assign(user, updateData);
  user.updatedBy = updaterId;
  await user.save();

  return sanitizeObject(user.toObject(), [
    'password',
    'passwordHistory',
    'twoFactorSecret',
    'twoFactorBackupCodes',
  ]);
};

/**
 * Delete user (soft delete - deactivate)
 * @param {string} userId - User ID
 */
const deleteUser = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  user.isActive = false;
  await user.save();

  // Revoke all sessions
  await authService.revokeAllUserSessions(userId);

  return { message: 'User deactivated successfully' };
};

/**
 * Hard delete user (permanent)
 * @param {string} userId - User ID
 */
const hardDeleteUser = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Revoke all sessions first
  await authService.revokeAllUserSessions(userId);

  // Delete user
  await User.findByIdAndDelete(userId);

  return { message: 'User permanently deleted' };
};

/**
 * Activate user
 * @param {string} userId - User ID
 */
const activateUser = async (userId) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { isActive: true },
    { new: true }
  ).select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
};

/**
 * Deactivate user
 * @param {string} userId - User ID
 */
const deactivateUser = async (userId) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { isActive: false },
    { new: true }
  ).select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Revoke all sessions
  await authService.revokeAllUserSessions(userId);

  return user;
};

/**
 * Unlock user account
 * @param {string} userId - User ID
 */
const unlockAccount = async (userId) => {
  const user = await User.findByIdAndUpdate(
    userId,
    {
      failedLoginAttempts: 0,
      lockUntil: null,
    },
    { new: true }
  ).select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
};

/**
 * Update user role
 * @param {string} userId - User ID
 * @param {string} newRole - New role
 */
const updateUserRole = async (userId, newRole) => {
  if (!Object.values(ROLES).includes(newRole)) {
    throw ApiError.badRequest('Invalid role');
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { role: newRole },
    { new: true }
  ).select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
};

/**
 * Update user branch
 * @param {string} userId - User ID
 * @param {string} branchId - New branch ID
 */
const updateUserBranch = async (userId, branchId) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { branch: branchId },
    { new: true }
  )
    .select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes')
    .populate('branch', 'name code');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
};

/**
 * Get users by role
 * @param {string} role - User role
 * @param {string} branchId - Optional branch filter
 */
const getUsersByRole = async (role, branchId = null) => {
  const query = { role, isActive: true };

  if (branchId) {
    query.branch = branchId;
  }

  const users = await User.find(query)
    .select('name email phone profilePicture')
    .populate('branch', 'name code')
    .sort('name')
    .lean();

  return users;
};

/**
 * Get teachers by branch
 * @param {string} branchId - Branch ID
 */
const getTeachersByBranch = async (branchId) => {
  return getUsersByRole(ROLES.TEACHER, branchId);
};

/**
 * Search users
 * @param {string} searchTerm - Search term
 * @param {Object} options - Search options
 */
const searchUsers = async (searchTerm, options = {}) => {
  const { role, branch, limit = 10 } = options;

  const query = {
    isActive: true,
    $or: [
      { name: { $regex: searchTerm, $options: 'i' } },
      { email: { $regex: searchTerm, $options: 'i' } },
      { phone: { $regex: searchTerm, $options: 'i' } },
      { enrollmentNumber: { $regex: searchTerm, $options: 'i' } },
    ],
  };

  if (role) {
    query.role = role;
  }

  if (branch) {
    query.branch = branch;
  }

  const users = await User.find(query)
    .select('name email phone role profilePicture enrollmentNumber')
    .populate('branch', 'name code')
    .limit(limit)
    .lean();

  return users;
};

/**
 * Get user statistics
 * @param {string} branchId - Optional branch filter
 */
const getUserStats = async (branchId = null) => {
  const matchStage = branchId ? { branch: branchId } : {};

  const stats = await User.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$role',
        total: { $sum: 1 },
        active: {
          $sum: { $cond: ['$isActive', 1, 0] },
        },
        inactive: {
          $sum: { $cond: ['$isActive', 0, 1] },
        },
      },
    },
  ]);

  const result = {
    total: 0,
    active: 0,
    inactive: 0,
    byRole: {},
  };

  stats.forEach((stat) => {
    result.total += stat.total;
    result.active += stat.active;
    result.inactive += stat.inactive;
    result.byRole[stat._id] = {
      total: stat.total,
      active: stat.active,
      inactive: stat.inactive,
    };
  });

  return result;
};

/**
 * Update user profile picture
 * @param {string} userId - User ID
 * @param {string} pictureUrl - Profile picture URL
 */
const updateProfilePicture = async (userId, pictureUrl) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { profilePicture: pictureUrl },
    { new: true }
  ).select('-password -passwordHistory -twoFactorSecret -twoFactorBackupCodes');

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
};

/**
 * Add FCM token for push notifications
 * @param {string} userId - User ID
 * @param {string} token - FCM token
 */
const addFcmToken = async (userId, token) => {
  const user = await User.findById(userId);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  await user.addFcmToken(token);
  return { message: 'FCM token added' };
};

/**
 * Remove FCM token
 * @param {string} userId - User ID
 * @param {string} token - FCM token
 */
const removeFcmToken = async (userId, token) => {
  const user = await User.findById(userId);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  await user.removeFcmToken(token);
  return { message: 'FCM token removed' };
};

module.exports = {
  getUsers,
  getUserById,
  getUserByEmail,
  createUser,
  updateUser,
  deleteUser,
  hardDeleteUser,
  activateUser,
  deactivateUser,
  unlockAccount,
  updateUserRole,
  updateUserBranch,
  getUsersByRole,
  getTeachersByBranch,
  searchUsers,
  getUserStats,
  updateProfilePicture,
  addFcmToken,
  removeFcmToken,
};