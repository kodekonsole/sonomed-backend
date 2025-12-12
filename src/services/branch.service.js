/**
 * Branch Service
 * Handles branch CRUD operations
 */

const { Branch, User, Batch } = require('../models');
const ApiError = require('../utils/ApiError');
const { ROLES } = require('../config/constants');
const { calculatePagination } = require('../utils/helpers');

/**
 * Create new branch
 * @param {Object} branchData - Branch data
 * @param {string} creatorId - ID of user creating the branch
 */
const createBranch = async (branchData, creatorId) => {
  const { name, code, address, phone, email } = branchData;

  // Check if code is available
  const isAvailable = await Branch.isCodeAvailable(code);
  if (!isAvailable) {
    throw ApiError.conflict('Branch code already exists');
  }

  // Check if name exists
  const existingName = await Branch.findOne({ name: { $regex: `^${name}$`, $options: 'i' } });
  if (existingName) {
    throw ApiError.conflict('Branch name already exists');
  }

  const branch = await Branch.create({
    name,
    code: code.toUpperCase(),
    address,
    phone,
    email,
    createdBy: creatorId,
    isActive: true,
  });

  return branch;
};

/**
 * Get all branches with filters
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getBranches = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = 'name' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const query = {};

  if (filters.isActive !== undefined) {
    query.isActive = filters.isActive;
  }

  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { code: { $regex: filters.search, $options: 'i' } },
      { 'address.city': { $regex: filters.search, $options: 'i' } },
    ];
  }

  if (filters.city) {
    query['address.city'] = { $regex: filters.city, $options: 'i' };
  }

  const [branches, total] = await Promise.all([
    Branch.find(query)
      .populate('createdBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Branch.countDocuments(query),
  ]);

  return {
    branches,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get active branches
 */
const getActiveBranches = async () => {
  return Branch.getActiveBranches();
};

/**
 * Get branch by ID
 * @param {string} branchId - Branch ID
 */
const getBranchById = async (branchId) => {
  const branch = await Branch.findById(branchId)
    .populate('createdBy', 'name email');

  if (!branch) {
    throw ApiError.notFound('Branch not found');
  }

  return branch;
};

/**
 * Get branch with statistics
 * @param {string} branchId - Branch ID
 */
const getBranchWithStats = async (branchId) => {
  const branch = await Branch.getBranchWithStats(branchId);

  if (!branch) {
    throw ApiError.notFound('Branch not found');
  }

  return branch;
};

/**
 * Update branch
 * @param {string} branchId - Branch ID
 * @param {Object} updateData - Data to update
 */
const updateBranch = async (branchId, updateData) => {
  const branch = await Branch.findById(branchId);

  if (!branch) {
    throw ApiError.notFound('Branch not found');
  }

  // If updating code, check availability
  if (updateData.code && updateData.code !== branch.code) {
    const isAvailable = await Branch.isCodeAvailable(updateData.code, branchId);
    if (!isAvailable) {
      throw ApiError.conflict('Branch code already exists');
    }
    updateData.code = updateData.code.toUpperCase();
  }

  // If updating name, check uniqueness
  if (updateData.name && updateData.name !== branch.name) {
    const existingName = await Branch.findOne({
      name: { $regex: `^${updateData.name}$`, $options: 'i' },
      _id: { $ne: branchId },
    });
    if (existingName) {
      throw ApiError.conflict('Branch name already exists');
    }
  }

  Object.assign(branch, updateData);
  await branch.save();

  return branch;
};

/**
 * Delete branch (soft delete)
 * @param {string} branchId - Branch ID
 */
const deleteBranch = async (branchId) => {
  const branch = await Branch.findById(branchId);

  if (!branch) {
    throw ApiError.notFound('Branch not found');
  }

  // Check if branch has active batches
  const activeBatches = await Batch.countDocuments({
    branch: branchId,
    isActive: true,
  });

  if (activeBatches > 0) {
    throw ApiError.badRequest('Cannot delete branch with active batches');
  }

  // Check if branch has active users
  const activeUsers = await User.countDocuments({
    branch: branchId,
    isActive: true,
  });

  if (activeUsers > 0) {
    throw ApiError.badRequest('Cannot delete branch with active users');
  }

  branch.isActive = false;
  await branch.save();

  return { message: 'Branch deactivated successfully' };
};

/**
 * Activate branch
 * @param {string} branchId - Branch ID
 */
const activateBranch = async (branchId) => {
  const branch = await Branch.findByIdAndUpdate(
    branchId,
    { isActive: true },
    { new: true }
  );

  if (!branch) {
    throw ApiError.notFound('Branch not found');
  }

  return branch;
};

/**
 * Get branch staff
 * @param {string} branchId - Branch ID
 */
const getBranchStaff = async (branchId) => {
  const staff = await User.find({
    branch: branchId,
    role: { $in: [ROLES.TEACHER, ROLES.ACCOUNTS, ROLES.BRANCH_ADMIN] },
    isActive: true,
  })
    .select('name email phone role profilePicture')
    .sort('role name')
    .lean();

  return staff;
};

/**
 * Get branch students count by batch
 * @param {string} branchId - Branch ID
 */
const getBranchStudentsByBatch = async (branchId) => {
  const batches = await Batch.find({
    branch: branchId,
    isActive: true,
  }).select('name code');

  const result = await Promise.all(
    batches.map(async (batch) => {
      const count = await User.countDocuments({
        batch: batch._id,
        role: ROLES.STUDENT,
        isActive: true,
      });

      return {
        batch: {
          id: batch._id,
          name: batch.name,
          code: batch.code,
        },
        studentCount: count,
      };
    })
  );

  return result;
};

/**
 * Get all branch statistics
 */
const getAllBranchStats = async () => {
  const branches = await Branch.find({ isActive: true }).lean();

  const stats = await Promise.all(
    branches.map(async (branch) => {
      const [studentCount, teacherCount, batchCount] = await Promise.all([
        User.countDocuments({
          branch: branch._id,
          role: ROLES.STUDENT,
          isActive: true,
        }),
        User.countDocuments({
          branch: branch._id,
          role: ROLES.TEACHER,
          isActive: true,
        }),
        Batch.countDocuments({
          branch: branch._id,
          isActive: true,
        }),
      ]);

      return {
        branch: {
          id: branch._id,
          name: branch.name,
          code: branch.code,
          city: branch.address?.city,
        },
        students: studentCount,
        teachers: teacherCount,
        batches: batchCount,
      };
    })
  );

  return stats;
};

module.exports = {
  createBranch,
  getBranches,
  getActiveBranches,
  getBranchById,
  getBranchWithStats,
  updateBranch,
  deleteBranch,
  activateBranch,
  getBranchStaff,
  getBranchStudentsByBatch,
  getAllBranchStats,
};