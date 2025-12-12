/**
 * User Controller
 * Handles user management operations
 */

const userService = require('../services/user.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Get all users with filters
 * @route   GET /api/users
 * @access  Branch Admin+
 */
const getUsers = catchAsync(async (req, res) => {
  const { page, limit, sort, role, branch, batch, isActive, search } = req.query;

  // Branch admins can only see their branch users
  const filters = { role, batch, isActive, search };
  if (req.user.role === 'branch_admin') {
    filters.branch = req.user.branch;
  } else if (branch) {
    filters.branch = branch;
  }

  const result = await userService.getUsers(filters, { page, limit, sort });

  res.json({
    success: true,
    data: result.users,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get user statistics
 * @route   GET /api/users/stats
 * @access  Branch Admin+
 */
const getUserStats = catchAsync(async (req, res) => {
  const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
  const stats = await userService.getUserStats(branchId);

  res.json({
    success: true,
    data: stats,
  });
});

/**
 * @desc    Search users
 * @route   GET /api/users/search
 * @access  Teacher+
 */
const searchUsers = catchAsync(async (req, res) => {
  const { q, role, limit } = req.query;

  if (!q || q.length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Search term must be at least 2 characters',
    });
  }

  const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
  const users = await userService.searchUsers(q, { role, branch: branchId, limit });

  res.json({
    success: true,
    data: users,
  });
});

/**
 * @desc    Get all teachers
 * @route   GET /api/users/teachers
 * @access  Branch Admin+
 */
const getTeachers = catchAsync(async (req, res) => {
  const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
  const teachers = await userService.getTeachersByBranch(branchId);

  res.json({
    success: true,
    data: teachers,
  });
});

/**
 * @desc    Get users by role
 * @route   GET /api/users/by-role/:role
 * @access  Branch Admin+
 */
const getUsersByRole = catchAsync(async (req, res) => {
  const { role } = req.params;
  const branchId = req.user.role === 'branch_admin' ? req.user.branch : req.query.branch;
  const users = await userService.getUsersByRole(role, branchId);

  res.json({
    success: true,
    data: users,
  });
});

/**
 * @desc    Get user by ID
 * @route   GET /api/users/:id
 * @access  Self or Admin
 */
const getUserById = catchAsync(async (req, res) => {
  const user = await userService.getUserById(req.params.id);

  res.json({
    success: true,
    data: user,
  });
});

/**
 * @desc    Create new user
 * @route   POST /api/users
 * @access  Admin only
 */
const createUser = catchAsync(async (req, res) => {
  const user = await userService.createUser(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: user,
  });
});

/**
 * @desc    Update user
 * @route   PUT /api/users/:id
 * @access  Self or Admin
 */
const updateUser = catchAsync(async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user.id);

  res.json({
    success: true,
    message: 'User updated successfully',
    data: user,
  });
});

/**
 * @desc    Delete user (soft delete)
 * @route   DELETE /api/users/:id
 * @access  Admin only
 */
const deleteUser = catchAsync(async (req, res) => {
  await userService.deleteUser(req.params.id);

  res.json({
    success: true,
    message: 'User deactivated successfully',
  });
});

/**
 * @desc    Activate user
 * @route   POST /api/users/:id/activate
 * @access  Admin only
 */
const activateUser = catchAsync(async (req, res) => {
  const user = await userService.activateUser(req.params.id);

  res.json({
    success: true,
    message: 'User activated successfully',
    data: user,
  });
});

/**
 * @desc    Deactivate user
 * @route   POST /api/users/:id/deactivate
 * @access  Admin only
 */
const deactivateUser = catchAsync(async (req, res) => {
  const user = await userService.deactivateUser(req.params.id);

  res.json({
    success: true,
    message: 'User deactivated successfully',
    data: user,
  });
});

/**
 * @desc    Unlock user account
 * @route   POST /api/users/:id/unlock
 * @access  Admin only
 */
const unlockAccount = catchAsync(async (req, res) => {
  const user = await userService.unlockAccount(req.params.id);

  res.json({
    success: true,
    message: 'Account unlocked successfully',
    data: user,
  });
});

/**
 * @desc    Update user role
 * @route   PATCH /api/users/:id/role
 * @access  Super Admin only
 */
const updateUserRole = catchAsync(async (req, res) => {
  const { role } = req.body;

  if (!role) {
    return res.status(400).json({
      success: false,
      message: 'Role is required',
    });
  }

  const user = await userService.updateUserRole(req.params.id, role);

  res.json({
    success: true,
    message: 'User role updated successfully',
    data: user,
  });
});

/**
 * @desc    Update user branch
 * @route   PATCH /api/users/:id/branch
 * @access  Super Admin only
 */
const updateUserBranch = catchAsync(async (req, res) => {
  const { branch } = req.body;

  if (!branch) {
    return res.status(400).json({
      success: false,
      message: 'Branch is required',
    });
  }

  const user = await userService.updateUserBranch(req.params.id, branch);

  res.json({
    success: true,
    message: 'User branch updated successfully',
    data: user,
  });
});

/**
 * @desc    Add FCM token
 * @route   POST /api/users/:id/fcm-token
 * @access  Self only
 */
const addFcmToken = catchAsync(async (req, res) => {
  if (req.params.id !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'You can only update your own FCM token',
    });
  }

  const { token } = req.body;

  if (!token) {
    return res.status(400).json({
      success: false,
      message: 'FCM token is required',
    });
  }

  await userService.addFcmToken(req.params.id, token);

  res.json({
    success: true,
    message: 'FCM token added successfully',
  });
});

/**
 * @desc    Remove FCM token
 * @route   DELETE /api/users/:id/fcm-token
 * @access  Self only
 */
const removeFcmToken = catchAsync(async (req, res) => {
  if (req.params.id !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'You can only remove your own FCM token',
    });
  }

  const { token } = req.body;

  if (!token) {
    return res.status(400).json({
      success: false,
      message: 'FCM token is required',
    });
  }

  await userService.removeFcmToken(req.params.id, token);

  res.json({
    success: true,
    message: 'FCM token removed successfully',
  });
});

/**
 * @desc    Update profile picture
 * @route   PATCH /api/users/:id/profile-picture
 * @access  Self or Admin
 */
const updateProfilePicture = catchAsync(async (req, res) => {
  const { profilePicture } = req.body;

  if (!profilePicture) {
    return res.status(400).json({
      success: false,
      message: 'Profile picture URL is required',
    });
  }

  const user = await userService.updateProfilePicture(req.params.id, profilePicture);

  res.json({
    success: true,
    message: 'Profile picture updated successfully',
    data: user,
  });
});

module.exports = {
  getUsers,
  getUserStats,
  searchUsers,
  getTeachers,
  getUsersByRole,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  activateUser,
  deactivateUser,
  unlockAccount,
  updateUserRole,
  updateUserBranch,
  addFcmToken,
  removeFcmToken,
  updateProfilePicture,
};