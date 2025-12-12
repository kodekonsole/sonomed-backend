/**
 * File Service
 * Handles file uploads and management with MinIO
 */

const path = require('path');
const { v4: uuidv4 } = require('uuid');
const {
  uploadFile,
  deleteFile,
  getPresignedDownloadUrl,
  getPresignedUploadUrl,
  fileExists,
  getFileInfo,
  listFiles,
} = require('../config/minio');
const { StudyMaterial, User } = require('../models');
const ApiError = require('../utils/ApiError');
const { MINIO_BUCKETS, FILE_UPLOAD } = require('../config/constants');
const { calculatePagination } = require('../utils/helpers');

/**
 * Validate file type
 * @param {string} mimeType - File MIME type
 * @param {string} originalName - Original file name
 */
const validateFileType = (mimeType, originalName) => {
  const allowedMimeTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'video/mp4',
    'video/webm',
    'audio/mpeg',
    'audio/wav',
  ];

  const allowedExtensions = FILE_UPLOAD.ALLOWED_TYPES;
  const ext = path.extname(originalName).toLowerCase().replace('.', '');

  if (!allowedMimeTypes.includes(mimeType) && !allowedExtensions.includes(ext)) {
    throw ApiError.badRequest(`File type not allowed. Allowed types: ${allowedExtensions.join(', ')}`);
  }

  return true;
};

/**
 * Validate file size
 * @param {number} size - File size in bytes
 */
const validateFileSize = (size) => {
  const maxSize = FILE_UPLOAD.MAX_SIZE; // 10MB default

  if (size > maxSize) {
    throw ApiError.badRequest(`File too large. Maximum size: ${maxSize / (1024 * 1024)}MB`);
  }

  return true;
};

/**
 * Generate unique file name
 * @param {string} originalName - Original file name
 */
const generateFileName = (originalName) => {
  const ext = path.extname(originalName);
  const timestamp = Date.now();
  const uuid = uuidv4().split('-')[0];
  return `${timestamp}-${uuid}${ext}`;
};

/**
 * Upload study material
 * @param {Object} fileData - File data
 * @param {Object} metadata - Material metadata
 * @param {string} uploaderId - Uploader user ID
 */
const uploadStudyMaterial = async (fileData, metadata, uploaderId) => {
  const { buffer, originalname, mimetype, size } = fileData;

  // Validate file
  validateFileType(mimetype, originalname);
  validateFileSize(size);

  // Generate unique filename
  const fileName = generateFileName(originalname);

  // Upload to MinIO
  await uploadFile(
    MINIO_BUCKETS.STUDY_MATERIALS,
    fileName,
    buffer,
    {
      'Content-Type': mimetype,
      'X-Uploaded-By': uploaderId,
      'X-Original-Name': originalname,
    }
  );

  // Create study material record
  const material = await StudyMaterial.create({
    title: metadata.title,
    description: metadata.description,
    fileName,
    originalName: originalname,
    fileSize: size,
    mimeType: mimetype,
    bucket: MINIO_BUCKETS.STUDY_MATERIALS,
    branches: metadata.branches || [],
    batches: metadata.batches || [],
    isPublic: metadata.isPublic || false,
    subject: metadata.subject,
    topic: metadata.topic,
    tags: metadata.tags || [],
    uploadedBy: uploaderId,
  });

  return material;
};

/**
 * Get study materials with filters
 * @param {Object} filters - Query filters
 * @param {Object} options - Pagination options
 */
const getStudyMaterials = async (filters = {}, options = {}) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = options;
  const { skip, limit: limitNum } = calculatePagination(page, limit);

  const query = { isActive: true };

  if (filters.branch) {
    query.$or = [
      { branches: filters.branch },
      { isPublic: true },
    ];
  }

  if (filters.batch) {
    query.$or = [
      { batches: filters.batch },
      { isPublic: true },
    ];
  }

  if (filters.subject) {
    query.subject = filters.subject;
  }

  if (filters.topic) {
    query.topic = filters.topic;
  }

  if (filters.uploadedBy) {
    query.uploadedBy = filters.uploadedBy;
  }

  if (filters.search) {
    query.$text = { $search: filters.search };
  }

  const [materials, total] = await Promise.all([
    StudyMaterial.find(query)
      .populate('uploadedBy', 'name')
      .populate('branches', 'name code')
      .populate('batches', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    StudyMaterial.countDocuments(query),
  ]);

  return {
    materials,
    pagination: {
      page: parseInt(page),
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
};

/**
 * Get materials accessible by student
 * @param {string} studentId - Student ID
 * @param {Object} options - Pagination options
 */
const getStudentMaterials = async (studentId, options = {}) => {
  const student = await User.findById(studentId).select('branch batch');

  if (!student) {
    throw ApiError.notFound('Student not found');
  }

  return StudyMaterial.getStudentMaterials(student.branch, student.batch, options);
};

/**
 * Get study material by ID
 * @param {string} materialId - Material ID
 */
const getMaterialById = async (materialId) => {
  const material = await StudyMaterial.findById(materialId)
    .populate('uploadedBy', 'name email')
    .populate('branches', 'name code')
    .populate('batches', 'name code');

  if (!material || !material.isActive) {
    throw ApiError.notFound('Study material not found');
  }

  return material;
};

/**
 * Get download URL for material
 * @param {string} materialId - Material ID
 * @param {string} userId - User requesting download
 */
const getMaterialDownloadUrl = async (materialId, userId) => {
  const material = await StudyMaterial.findById(materialId);

  if (!material || !material.isActive) {
    throw ApiError.notFound('Study material not found');
  }

  // Check access
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.unauthorized('User not found');
  }

  const hasAccess = await material.canAccess(user);
  if (!hasAccess) {
    throw ApiError.forbidden('You do not have access to this material');
  }

  // Increment download count
  await StudyMaterial.incrementDownload(materialId);

  // Generate presigned URL (1 hour expiry)
  const url = await getPresignedDownloadUrl(
    material.bucket,
    material.fileName,
    3600,
    material.originalName
  );

  return url;
};

/**
 * Update study material metadata
 * @param {string} materialId - Material ID
 * @param {Object} updateData - Update data
 */
const updateMaterial = async (materialId, updateData) => {
  const material = await StudyMaterial.findById(materialId);

  if (!material) {
    throw ApiError.notFound('Study material not found');
  }

  // Only allow updating metadata, not file
  const allowedUpdates = [
    'title',
    'description',
    'branches',
    'batches',
    'isPublic',
    'subject',
    'topic',
    'tags',
  ];

  Object.keys(updateData).forEach((key) => {
    if (allowedUpdates.includes(key)) {
      material[key] = updateData[key];
    }
  });

  await material.save();

  return material;
};

/**
 * Delete study material
 * @param {string} materialId - Material ID
 */
const deleteMaterial = async (materialId) => {
  const material = await StudyMaterial.findById(materialId);

  if (!material) {
    throw ApiError.notFound('Study material not found');
  }

  // Delete file from MinIO
  try {
    await deleteFile(material.bucket, material.fileName);
  } catch (error) {
    console.error('Failed to delete file from MinIO:', error.message);
  }

  // Delete record
  await StudyMaterial.findByIdAndDelete(materialId);

  return { message: 'Study material deleted' };
};

/**
 * Soft delete (deactivate) material
 * @param {string} materialId - Material ID
 */
const deactivateMaterial = async (materialId) => {
  const material = await StudyMaterial.findByIdAndUpdate(
    materialId,
    { isActive: false },
    { new: true }
  );

  if (!material) {
    throw ApiError.notFound('Study material not found');
  }

  return material;
};

/**
 * Upload profile picture
 * @param {Object} fileData - File data
 * @param {string} userId - User ID
 */
const uploadProfilePicture = async (fileData, userId) => {
  const { buffer, originalname, mimetype, size } = fileData;

  // Validate - only images allowed
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!allowedTypes.includes(mimetype)) {
    throw ApiError.badRequest('Only image files are allowed for profile pictures');
  }

  // Validate size (max 2MB for profile pictures)
  if (size > 2 * 1024 * 1024) {
    throw ApiError.badRequest('Profile picture must be less than 2MB');
  }

  // Generate filename
  const ext = path.extname(originalname);
  const fileName = `${userId}${ext}`;

  // Delete old profile picture if exists
  const user = await User.findById(userId);
  if (user && user.profilePicture) {
    try {
      const oldFileName = user.profilePicture.split('/').pop();
      await deleteFile(MINIO_BUCKETS.PROFILE_PICTURES, oldFileName);
    } catch (error) {
      // Ignore error if old file doesn't exist
    }
  }

  // Upload new picture
  await uploadFile(
    MINIO_BUCKETS.PROFILE_PICTURES,
    fileName,
    buffer,
    { 'Content-Type': mimetype }
  );

  // Get URL
  const url = await getPresignedDownloadUrl(
    MINIO_BUCKETS.PROFILE_PICTURES,
    fileName,
    7 * 24 * 3600 // 7 days
  );

  // Update user profile picture URL
  await User.findByIdAndUpdate(userId, { profilePicture: url });

  return { url };
};

/**
 * Upload document (general)
 * @param {Object} fileData - File data
 * @param {string} category - Document category
 * @param {string} uploaderId - Uploader user ID
 */
const uploadDocument = async (fileData, category, uploaderId) => {
  const { buffer, originalname, mimetype, size } = fileData;

  validateFileType(mimetype, originalname);
  validateFileSize(size);

  const fileName = `${category}/${generateFileName(originalname)}`;

  await uploadFile(
    MINIO_BUCKETS.DOCUMENTS,
    fileName,
    buffer,
    {
      'Content-Type': mimetype,
      'X-Category': category,
      'X-Uploaded-By': uploaderId,
    }
  );

  const url = await getPresignedDownloadUrl(MINIO_BUCKETS.DOCUMENTS, fileName, 3600);

  return {
    fileName,
    originalName: originalname,
    mimeType: mimetype,
    size,
    url,
  };
};

/**
 * Get subjects list
 */
const getSubjects = async () => {
  return StudyMaterial.getSubjects();
};

/**
 * Get topics by subject
 * @param {string} subject - Subject name
 */
const getTopicsBySubject = async (subject) => {
  return StudyMaterial.getTopicsBySubject(subject);
};

/**
 * Get all tags
 */
const getAllTags = async () => {
  return StudyMaterial.getAllTags();
};

/**
 * Get popular materials
 * @param {number} limit - Number of materials
 */
const getPopularMaterials = async (limit = 10) => {
  return StudyMaterial.getPopular(limit);
};

/**
 * Get recent materials
 * @param {number} limit - Number of materials
 */
const getRecentMaterials = async (limit = 10) => {
  return StudyMaterial.getRecent(limit);
};

/**
 * Search materials
 * @param {string} searchTerm - Search term
 * @param {Object} options - Search options
 */
const searchMaterials = async (searchTerm, options = {}) => {
  return StudyMaterial.search(searchTerm, options);
};

module.exports = {
  // Validation
  validateFileType,
  validateFileSize,
  generateFileName,
  // Study Materials
  uploadStudyMaterial,
  getStudyMaterials,
  getStudentMaterials,
  getMaterialById,
  getMaterialDownloadUrl,
  updateMaterial,
  deleteMaterial,
  deactivateMaterial,
  // Profile Pictures
  uploadProfilePicture,
  // Documents
  uploadDocument,
  // Categories
  getSubjects,
  getTopicsBySubject,
  getAllTags,
  // Popular/Recent
  getPopularMaterials,
  getRecentMaterials,
  searchMaterials,
};