/**
 * File Routes
 * Routes for file uploads and study materials
 */

const express = require('express');
const router = express.Router();
const multer = require('multer');

const {
  authenticate,
  authorize,
  branchAdminOrAbove,
  teacherOrAbove,
  studentsOnly,
} = require('../middleware/auth.middleware');

const { uploadLimiter } = require('../middleware/rateLimiter.middleware');

const {
  mongoIdParam,
  paginationQuery,
  validate,
} = require('../middleware/validate.middleware');

const { auditAction } = require('../middleware/audit.middleware');

const fileService = require('../services/file.service');
const { FILE_UPLOAD } = require('../config/constants');
const { catchAsync } = require('../utils/helpers');

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: FILE_UPLOAD.MAX_SIZE, // 10MB
  },
  fileFilter: (req, file, cb) => {
    // Check file extension
    const ext = file.originalname.split('.').pop().toLowerCase();
    if (FILE_UPLOAD.ALLOWED_TYPES.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type .${ext} not allowed`), false);
    }
  },
});

// ==================== Study Materials Routes ====================

/**
 * @route   GET /api/files/materials
 * @desc    Get all study materials
 * @access  Authenticated
 */
router.get(
  '/materials',
  authenticate,
  paginationQuery,
     
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/files/materials/my-materials
 * @desc    Get materials accessible by current student
 * @access  Student only
 */
router.get(
  '/materials/my-materials',
  authenticate,
  studentsOnly,
  paginationQuery,
     
  catchAsync(async (req, res) => {
    const { page, limit } = req.query;
    const result = await fileService.getStudentMaterials(req.user.id, { page, limit });

    res.json({
      success: true,
      data: result.materials,
      pagination: result.pagination,
    });
  })
);

/**
 * @route   GET /api/files/materials/popular
 * @desc    Get popular materials
 * @access  Authenticated
 */
router.get(
  '/materials/popular',
  authenticate,
  catchAsync(async (req, res) => {
    const { limit } = req.query;
    const materials = await fileService.getPopularMaterials(limit ? parseInt(limit) : 10);

    res.json({
      success: true,
      data: materials,
    });
  })
);

/**
 * @route   GET /api/files/materials/recent
 * @desc    Get recent materials
 * @access  Authenticated
 */
router.get(
  '/materials/recent',
  authenticate,
  catchAsync(async (req, res) => {
    const { limit } = req.query;
    const materials = await fileService.getRecentMaterials(limit ? parseInt(limit) : 10);

    res.json({
      success: true,
      data: materials,
    });
  })
);

/**
 * @route   GET /api/files/materials/search
 * @desc    Search materials
 * @access  Authenticated
 */
router.get(
  '/materials/search',
  authenticate,
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   GET /api/files/subjects
 * @desc    Get all subjects
 * @access  Authenticated
 */
router.get(
  '/subjects',
  authenticate,
  catchAsync(async (req, res) => {
    const subjects = await fileService.getSubjects();

    res.json({
      success: true,
      data: subjects,
    });
  })
);

/**
 * @route   GET /api/files/topics/:subject
 * @desc    Get topics by subject
 * @access  Authenticated
 */
router.get(
  '/topics/:subject',
  authenticate,
  catchAsync(async (req, res) => {
    const topics = await fileService.getTopicsBySubject(req.params.subject);

    res.json({
      success: true,
      data: topics,
    });
  })
);

/**
 * @route   GET /api/files/tags
 * @desc    Get all tags
 * @access  Authenticated
 */
router.get(
  '/tags',
  authenticate,
  catchAsync(async (req, res) => {
    const tags = await fileService.getAllTags();

    res.json({
      success: true,
      data: tags,
    });
  })
);

/**
 * @route   GET /api/files/materials/:id
 * @desc    Get material by ID
 * @access  Authenticated
 */
router.get(
  '/materials/:id',
  authenticate,
  mongoIdParam('id'),
     
  catchAsync(async (req, res) => {
    const material = await fileService.getMaterialById(req.params.id);

    res.json({
      success: true,
      data: material,
    });
  })
);

/**
 * @route   GET /api/files/materials/:id/download
 * @desc    Get download URL for material
 * @access  Authenticated
 */
router.get(
  '/materials/:id/download',
  authenticate,
  mongoIdParam('id'),
     
  catchAsync(async (req, res) => {
    const url = await fileService.getMaterialDownloadUrl(req.params.id, req.user.id);

    res.json({
      success: true,
      data: { url },
    });
  })
);

/**
 * @route   POST /api/files/materials
 * @desc    Upload study material
 * @access  Teacher+
 */
router.post(
  '/materials',
  authenticate,
  teacherOrAbove,
  uploadLimiter,
  upload.single('file'),
  auditAction('material_uploaded'),
  catchAsync(async (req, res) => {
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

    res.status(201).json({
      success: true,
      message: 'Study material uploaded successfully',
      data: material,
    });
  })
);

/**
 * @route   PUT /api/files/materials/:id
 * @desc    Update study material metadata
 * @access  Teacher+ (owner or admin)
 */
router.put(
  '/materials/:id',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
     
  auditAction('material_updated'),
  catchAsync(async (req, res) => {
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
  })
);

/**
 * @route   DELETE /api/files/materials/:id
 * @desc    Delete study material
 * @access  Teacher+ (owner or admin)
 */
router.delete(
  '/materials/:id',
  authenticate,
  teacherOrAbove,
  mongoIdParam('id'),
     
  auditAction('material_deleted'),
  catchAsync(async (req, res) => {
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
  })
);

// ==================== Profile Picture Routes ====================

/**
 * @route   POST /api/files/profile-picture
 * @desc    Upload profile picture
 * @access  Authenticated
 */
router.post(
  '/profile-picture',
  authenticate,
  uploadLimiter,
  upload.single('file'),
  auditAction('profile_picture_updated'),
  catchAsync(async (req, res) => {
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
  })
);

// ==================== Document Upload Routes ====================

/**
 * @route   POST /api/files/documents/:category
 * @desc    Upload a document
 * @access  Teacher+
 */
router.post(
  '/documents/:category',
  authenticate,
  teacherOrAbove,
  uploadLimiter,
  upload.single('file'),
  auditAction('document_uploaded'),
  catchAsync(async (req, res) => {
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
  })
);

// Error handler for multer
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: `File too large. Maximum size: ${FILE_UPLOAD.MAX_SIZE / (1024 * 1024)}MB`,
      });
    }
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error.message.includes('File type')) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
});

module.exports = router;