/**
 * Branch Controller
 * Handles branch management operations
 */

const branchService = require('../services/branch.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Get all branches with filters
 * @route   GET /api/branches
 * @access  Branch Admin+
 */
const getBranches = catchAsync(async (req, res) => {
  const { page, limit, sort, isActive, search, city } = req.query;

  const result = await branchService.getBranches(
    { isActive, search, city },
    { page, limit, sort }
  );

  res.json({
    success: true,
    data: result.branches,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get all active branches (dropdown)
 * @route   GET /api/branches/active
 * @access  Authenticated
 */
const getActiveBranches = catchAsync(async (req, res) => {
  const branches = await branchService.getActiveBranches();

  res.json({
    success: true,
    data: branches,
  });
});

/**
 * @desc    Get all branch statistics
 * @route   GET /api/branches/stats
 * @access  Super Admin
 */
const getAllBranchStats = catchAsync(async (req, res) => {
  const stats = await branchService.getAllBranchStats();

  res.json({
    success: true,
    data: stats,
  });
});

/**
 * @desc    Get branch by ID
 * @route   GET /api/branches/:id
 * @access  Branch Admin+
 */
const getBranchById = catchAsync(async (req, res) => {
  // Branch admins can only view their own branch
  if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  const branch = await branchService.getBranchById(req.params.id);

  res.json({
    success: true,
    data: branch,
  });
});

/**
 * @desc    Get branch with statistics
 * @route   GET /api/branches/:id/stats
 * @access  Branch Admin+
 */
const getBranchWithStats = catchAsync(async (req, res) => {
  // Branch admins can only view their own branch
  if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  const branch = await branchService.getBranchWithStats(req.params.id);

  res.json({
    success: true,
    data: branch,
  });
});

/**
 * @desc    Get branch staff members
 * @route   GET /api/branches/:id/staff
 * @access  Branch Admin+
 */
const getBranchStaff = catchAsync(async (req, res) => {
  // Branch admins can only view their own branch
  if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  const staff = await branchService.getBranchStaff(req.params.id);

  res.json({
    success: true,
    data: staff,
  });
});

/**
 * @desc    Get branch students count by batch
 * @route   GET /api/branches/:id/students-by-batch
 * @access  Branch Admin+
 */
const getBranchStudentsByBatch = catchAsync(async (req, res) => {
  // Branch admins can only view their own branch
  if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  const data = await branchService.getBranchStudentsByBatch(req.params.id);

  res.json({
    success: true,
    data,
  });
});

/**
 * @desc    Create new branch
 * @route   POST /api/branches
 * @access  Super Admin only
 */
const createBranch = catchAsync(async (req, res) => {
  const branch = await branchService.createBranch(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Branch created successfully',
    data: branch,
  });
});

/**
 * @desc    Update branch
 * @route   PUT /api/branches/:id
 * @access  Super Admin or own Branch Admin
 */
const updateBranch = catchAsync(async (req, res) => {
  // Branch admins can only update their own branch
  if (req.user.role === 'branch_admin' && req.params.id !== req.user.branch?.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this branch',
    });
  }

  // Branch admins cannot update certain fields
  if (req.user.role === 'branch_admin') {
    delete req.body.code;
    delete req.body.isActive;
  }

  const branch = await branchService.updateBranch(req.params.id, req.body);

  res.json({
    success: true,
    message: 'Branch updated successfully',
    data: branch,
  });
});

/**
 * @desc    Delete branch (soft delete)
 * @route   DELETE /api/branches/:id
 * @access  Super Admin only
 */
const deleteBranch = catchAsync(async (req, res) => {
  await branchService.deleteBranch(req.params.id);

  res.json({
    success: true,
    message: 'Branch deactivated successfully',
  });
});

/**
 * @desc    Activate branch
 * @route   POST /api/branches/:id/activate
 * @access  Super Admin only
 */
const activateBranch = catchAsync(async (req, res) => {
  const branch = await branchService.activateBranch(req.params.id);

  res.json({
    success: true,
    message: 'Branch activated successfully',
    data: branch,
  });
});

module.exports = {
  getBranches,
  getActiveBranches,
  getAllBranchStats,
  getBranchById,
  getBranchWithStats,
  getBranchStaff,
  getBranchStudentsByBatch,
  createBranch,
  updateBranch,
  deleteBranch,
  activateBranch,
};