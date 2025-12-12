/**
 * File Controller
 * Handles file uploads and study materials
 */

const fileService = require('../services/file.service');
const notificationService = require('../services/notification.service');
const { catchAsync } = require('../utils/helpers');

// ==================== Study Materials Controllers ====================

/**
 * @desc    Get all study materials
 * @route   GET /api/files/materials
 * @access  Authenticated
 */
const getStudyMaterials = catchAsync(async (req, res) => {
  const { page, limit, sort, subject, topic, search, uploadedBy } = req.query;

  // Students get materials for their branch/batch
  const filters = { subject, topic, search, uploadedBy };
  if (req.user.role === 'student') {
    filters.branch = req.user.branch;
    filters.batch = req.user.batch;
  } else if (req.user.role !== 'super_admin') {
    filters.branch = req.user.branch;
  } else if (req.query.branch) {
    filters.branch = req.query.branch;
  }

  const result = await fileService.getStudyMaterials(filters, { page, limit, sort });

  res.json({
    success: true,
    data: result.materials,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get materials accessible by current student
 * @route   GET /api/files/materials/my-materials
 * @access  Student only
 */
const getMyMaterials = catchAsync(async (req, res) => {
  const { page, limit } = req.query;
  const result = await fileService.getStudentMaterials(req.user.id, { page, limit });

  res.json({
    success: true,
    data: result.materials,
    pagination: result.pagination,
  });
});

/**
 * @desc    Get popular materials
 * @route   GET /api/files/materials/popular
 * @access  Authenticated
 */
const getPopularMaterials = catchAsync(async (req, res) => {
  const { limit } = req.query;
  const materials = await fileService.getPopularMaterials(limit ? parseInt(limit) : 10);

  res.json({
    success: true,
    data: materials,
  });
});

/**
 * @desc    Get recent materials
 * @route   GET /api/files/materials/recent
 * @access  Authenticated
 */
const getRecentMaterials = catchAsync(async (req, res) => {
  const { limit } = req.query;
  const materials = await fileService.getRecentMaterials(limit ? parseInt(limit) : 10);

  res.json({
    success: true,
    data: materials,
  });
});

/**
 * @desc    Search materials
 * @route   GET /api/files/materials/search
 * @access  Authenticated
 */
const searchMaterials = catchAsync(async (req, res) => {
  const { q, subject, topic, limit } = req.query;

  if (!q || q.length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Search term must be at least 2 characters',
    });
  }

  const materials = await fileService.searchMaterials(q, {
    subject,
    topic,
    limit: limit ? parseInt(limit) : 20,
  });

  res.json({
    success: true,
    data: materials,
  });
});

/**
 * @desc    Get all subjects
 * @route   GET /api/files/subjects
 * @access  Authenticated
 */
const getSubjects = catchAsync(async (req, res) => {
  const subjects = await fileService.getSubjects();

  res.json({
    success: true,
    data: subjects,
  });
});

/**
 * @desc    Get topics by subject
 * @route   GET /api/files/topics/:subject
 * @access  Authenticated
 */
const getTopicsBySubject = catchAsync(async (req, res) => {
  const topics = await fileService.getTopicsBySubject(req.params.subject);

  res.json({
    success: true,
    data: topics,
  });
});

/**
 * @desc    Get all tags
 * @route   GET /api/files/tags
 * @access  Authenticated
 */
const getAllTags = catchAsync(async (req, res) => {
  const tags = await fileService.getAllTags();

  res.json({
    success: true,
    data: tags,
  });
});

/**
 * @desc    Get material by ID
 * @route   GET /api/files/materials/:id
 * @access  Authenticated
 */
const getMaterialById = catchAsync(async (req, res) => {
  const material = await fileService.getMaterialById(req.params.id);

  res.json({
    success: true,
    data: material,
  });
});

/**
 * @desc    Get download URL for material
 * @route   GET /api/files/materials/:id/download
 * @access  Authenticated
 */
const getMaterialDownloadUrl = catchAsync(async (req, res) => {
  const url = await fileService.getMaterialDownloadUrl(req.params.id, req.user.id);

  res.json({
    success: true,
    data: { url },
  });
});

/**
 * @desc    Upload study material
 * @route   POST /api/files/materials
 * @access  Teacher+
 */
const uploadStudyMaterial = catchAsync(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'File is required',
    });
  }

  const { title, description, branches, batches, isPublic, subject, topic, tags } = req.body;

  if (!title) {
    return res.status(400).json({
      success: false,
      message: 'Title is required',
    });
  }

  const metadata = {
    title,
    description,
    branches: branches ? JSON.parse(branches) : [],
    batches: batches ? JSON.parse(batches) : [],
    isPublic: isPublic === 'true',
    subject,
    topic,
    tags: tags ? JSON.parse(tags) : [],
  };

  const material = await fileService.uploadStudyMaterial(req.file, metadata, req.user.id);

  // Send notification about new material
  try {
    await notificationService.sendNewMaterialNotification(material, req.user.id);
  } catch (error) {
    console.error('Failed to send new material notification:', error.message);
  }

  res.status(201).json({
    success: true,
    message: 'Study material uploaded successfully',
    data: material,
  });
});

/**
 * @desc    Update study material metadata
 * @route   PUT /api/files/materials/:id
 * @access  Teacher+ (owner or admin)
 */
const updateMaterial = catchAsync(async (req, res) => {
  const material = await fileService.getMaterialById(req.params.id);

  // Only owner or admin can update
  if (
    material.uploadedBy._id.toString() !== req.user.id &&
    !['super_admin', 'branch_admin'].includes(req.user.role)
  ) {
    return res.status(403).json({
      success: false,
      message: 'Access denied',
    });
  }

  const updated = await fileService.updateMaterial(req.params.id, req.body);

  res.json({
    success: true,
    message: 'Study material updated successfully',
    data: updated,
  });
});

/**
 * @desc    Delete study material
 * @route   DELETE /api/files/materials/:id
 * @access  Teacher+ (owner or admin)
 */
const deleteMaterial = catchAsync(async (req, res) => {
  const material = await fileService.getMaterialById(req.params.id);

  // Only owner or admin can delete
  if (
    material.uploadedBy._id.toString() !== req.user.id &&
    !['super_admin', 'branch_admin'].includes(req.user.role)
  ) {
    return res.status(403).json({
      success: false,
      message: 'Access denied',
    });
  }

  const { permanent } = req.query;

  if (permanent === 'true' && ['super_admin', 'branch_admin'].includes(req.user.role)) {
    await fileService.deleteMaterial(req.params.id);
  } else {
    await fileService.deactivateMaterial(req.params.id);
  }

  res.json({
    success: true,
    message: 'Study material deleted successfully',
  });
});

// ==================== Profile Picture Controllers ====================

/**
 * @desc    Upload profile picture
 * @route   POST /api/files/profile-picture
 * @access  Authenticated
 */
const uploadProfilePicture = catchAsync(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'File is required',
    });
  }

  const result = await fileService.uploadProfilePicture(req.file, req.user.id);

  res.json({
    success: true,
    message: 'Profile picture uploaded successfully',
    data: result,
  });
});

// ==================== Document Upload Controllers ====================

/**
 * @desc    Upload a document
 * @route   POST /api/files/documents/:category
 * @access  Teacher+
 */
const uploadDocument = catchAsync(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'File is required',
    });
  }

  const { category } = req.params;
  const allowedCategories = ['certificates', 'reports', 'forms', 'other'];

  if (!allowedCategories.includes(category)) {
    return res.status(400).json({
      success: false,
      message: `Invalid category. Allowed: ${allowedCategories.join(', ')}`,
    });
  }

  const result = await fileService.uploadDocument(req.file, category, req.user.id);

  res.json({
    success: true,
    message: 'Document uploaded successfully',
    data: result,
  });
});

module.exports = {
  // Study Materials
  getStudyMaterials,
  getMyMaterials,
  getPopularMaterials,
  getRecentMaterials,
  searchMaterials,
  getSubjects,
  getTopicsBySubject,
  getAllTags,
  getMaterialById,
  getMaterialDownloadUrl,
  uploadStudyMaterial,
  updateMaterial,
  deleteMaterial,
  // Profile Picture
  uploadProfilePicture,
  // Documents
  uploadDocument,
};