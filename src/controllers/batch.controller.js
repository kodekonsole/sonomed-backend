/**
 * Batch Controller
 * Handles batch management operations
 */

const batchService = require('../services/batch.service');
const { catchAsync } = require('../utils/helpers');

/**
 * @desc    Get all batches with filters
 * @route   GET /api/batches
 * @access  Teacher+
 */
const getBatches = catchAsync(async (req, res) => {
  const { page, limit, sort, branch, isActive, teacher, course, status, search } = req.query;

  // Branch-level filtering for non-super-admins
  const filters = { isActive, teacher, course, status, search };
  if (req.user.role !== 'super_admin') {
    filters.branch = req.user.branch;
  } else if (branch) {
    filters.branch = branch;
  }

  const result = await batchService.getBatches(filters, { page, limit, sort });

  res.json({
    success: true,
    data: result.batches,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get current active batches
 * @route   GET /api/batches/current
 * @access  Teacher+
 */
const getCurrentBatches = catchAsync(async (req, res) => {
  const branchId = req.user.role !== 'super_admin' ? req.user.branch : req.query.branch;
  const batches = await batchService.getCurrentBatches(branchId);

  res.json({
    success: true,
    data: batches,
  });
});

/**
 * @desc    Get batches by branch
 * @route   GET /api/batches/by-branch/:branchId
 * @access  Teacher+
 */
const getBatchesByBranch = catchAsync(async (req, res) => {
  const { activeOnly } = req.query;
  const batches = await batchService.getBatchesByBranch(
    req.params.branchId,
    activeOnly !== 'false'
  );

  res.json({
    success: true,
    data: batches,
  });
});

/**
 * @desc    Get batches by teacher
 * @route   GET /api/batches/by-teacher/:teacherId
 * @access  Teacher+ or Self
 */
const getBatchesByTeacher = catchAsync(async (req, res) => {
  // Teachers can only view their own batches
  if (req.user.role === 'teacher' && req.params.teacherId !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Access denied',
    });
  }

  const batches = await batchService.getBatchesByTeacher(req.params.teacherId);

  res.json({
    success: true,
    data: batches,
  });
});

/**
 * @desc    Get batches for current teacher
 * @route   GET /api/batches/my-batches
 * @access  Teacher only
 */
const getMyBatches = catchAsync(async (req, res) => {
  const batches = await batchService.getBatchesByTeacher(req.user.id);

  res.json({
    success: true,
    data: batches,
  });
});

/**
 * @desc    Get batch by ID
 * @route   GET /api/batches/:id
 * @access  Teacher+
 */
const getBatchById = catchAsync(async (req, res) => {
  const batch = await batchService.getBatchById(req.params.id);

  res.json({
    success: true,
    data: batch,
  });
});

/**
 * @desc    Get batch with statistics
 * @route   GET /api/batches/:id/stats
 * @access  Teacher+
 */
const getBatchWithStats = catchAsync(async (req, res) => {
  const batch = await batchService.getBatchWithStats(req.params.id);

  res.json({
    success: true,
    data: batch,
  });
});

/**
 * @desc    Get batch schedule
 * @route   GET /api/batches/:id/schedule
 * @access  Authenticated
 */
const getBatchSchedule = catchAsync(async (req, res) => {
  const schedule = await batchService.getBatchSchedule(req.params.id);

  res.json({
    success: true,
    data: schedule,
  });
});

/**
 * @desc    Create new batch
 * @route   POST /api/batches
 * @access  Branch Admin+
 */
const createBatch = catchAsync(async (req, res) => {
  // Branch admins can only create batches in their branch
  if (req.user.role === 'branch_admin') {
    req.body.branch = req.user.branch;
  }

  const batch = await batchService.createBatch(req.body, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Batch created successfully',
    data: batch,
  });
});

/**
 * @desc    Update batch
 * @route   PUT /api/batches/:id
 * @access  Branch Admin+
 */
const updateBatch = catchAsync(async (req, res) => {
  // Branch admins cannot change branch
  if (req.user.role === 'branch_admin') {
    delete req.body.branch;
  }

  const batch = await batchService.updateBatch(req.params.id, req.body);

  res.json({
    success: true,
    message: 'Batch updated successfully',
    data: batch,
  });
});

/**
 * @desc    Update batch schedule
 * @route   PATCH /api/batches/:id/schedule
 * @access  Branch Admin+
 */
const updateBatchSchedule = catchAsync(async (req, res) => {
  const { timing } = req.body;

  if (!timing) {
    return res.status(400).json({
      success: false,
      message: 'Timing data is required',
    });
  }

  const schedule = await batchService.updateBatchSchedule(req.params.id, timing);

  res.json({
    success: true,
    message: 'Schedule updated successfully',
    data: schedule,
  });
});

/**
 * @desc    Delete batch (soft delete)
 * @route   DELETE /api/batches/:id
 * @access  Branch Admin+
 */
const deleteBatch = catchAsync(async (req, res) => {
  await batchService.deleteBatch(req.params.id);

  res.json({
    success: true,
    message: 'Batch deactivated successfully',
  });
});

/**
 * @desc    Activate batch
 * @route   POST /api/batches/:id/activate
 * @access  Branch Admin+
 */
const activateBatch = catchAsync(async (req, res) => {
  const batch = await batchService.activateBatch(req.params.id);

  res.json({
    success: true,
    message: 'Batch activated successfully',
    data: batch,
  });
});

/**
 * @desc    Add teacher to batch
 * @route   POST /api/batches/:id/teachers/:teacherId
 * @access  Branch Admin+
 */
const addTeacher = catchAsync(async (req, res) => {
  const batch = await batchService.addTeacher(req.params.id, req.params.teacherId);

  res.json({
    success: true,
    message: 'Teacher added to batch successfully',
    data: batch,
  });
});

/**
 * @desc    Remove teacher from batch
 * @route   DELETE /api/batches/:id/teachers/:teacherId
 * @access  Branch Admin+
 */
const removeTeacher = catchAsync(async (req, res) => {
  const batch = await batchService.removeTeacher(req.params.id, req.params.teacherId);

  res.json({
    success: true,
    message: 'Teacher removed from batch successfully',
    data: batch,
  });
});

module.exports = {
  getBatches,
  getCurrentBatches,
  getBatchesByBranch,
  getBatchesByTeacher,
  getMyBatches,
  getBatchById,
  getBatchWithStats,
  getBatchSchedule,
  createBatch,
  updateBatch,
  updateBatchSchedule,
  deleteBatch,
  activateBatch,
  addTeacher,
  removeTeacher,
};