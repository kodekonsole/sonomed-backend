/**
 * Study Material Model
 * Handles course materials and documents stored in MinIO
 */

const mongoose = require('mongoose');
const { MINIO_BUCKETS } = require('../config/constants');

const studyMaterialSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    fileName: {
      type: String,
      required: [true, 'File name is required'],
      trim: true,
    },
    originalName: {
      type: String,
      trim: true,
    },
    fileSize: {
      type: Number,
      min: [0, 'File size cannot be negative'],
    },
    mimeType: {
      type: String,
      trim: true,
    },
    bucket: {
      type: String,
      default: MINIO_BUCKETS.STUDY_MATERIALS,
    },
    // Access Control
    branches: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
      },
    ],
    batches: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Batch',
      },
    ],
    isPublic: {
      type: Boolean,
      default: false,
    },
    // Categorization
    subject: {
      type: String,
      trim: true,
      maxlength: [100, 'Subject cannot exceed 100 characters'],
    },
    topic: {
      type: String,
      trim: true,
      maxlength: [100, 'Topic cannot exceed 100 characters'],
    },
    tags: {
      type: [String],
      default: [],
    },
    // Metadata
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Uploaded by is required'],
    },
    downloadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  },
);

// ==================== Indexes ====================
studyMaterialSchema.index({ branches: 1 });
studyMaterialSchema.index({ batches: 1 });
studyMaterialSchema.index({ isPublic: 1 });
studyMaterialSchema.index({ subject: 1 });
studyMaterialSchema.index({ topic: 1 });
studyMaterialSchema.index({ tags: 1 });
studyMaterialSchema.index({ uploadedBy: 1 });
studyMaterialSchema.index({ isActive: 1 });
studyMaterialSchema.index({ createdAt: -1 });
studyMaterialSchema.index({ title: 'text', description: 'text', subject: 'text', topic: 'text' });

// ==================== Virtual Properties ====================

// Get file extension
studyMaterialSchema.virtual('fileExtension').get(function () {
  if (!this.originalName && !this.fileName) {return null;}
  const name = this.originalName || this.fileName;
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : null;
});

// Format file size for display
studyMaterialSchema.virtual('fileSizeFormatted').get(function () {
  if (!this.fileSize) {return 'Unknown';}

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = this.fileSize;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(2)} ${units[unitIndex]}`;
});

// Get file type category
studyMaterialSchema.virtual('fileCategory').get(function () {
  const ext = this.fileExtension;
  if (!ext) {return 'unknown';}

  const categories = {
    document: ['pdf', 'doc', 'docx', 'txt', 'rtf'],
    spreadsheet: ['xls', 'xlsx', 'csv'],
    presentation: ['ppt', 'pptx'],
    image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'],
    video: ['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv'],
    audio: ['mp3', 'wav', 'ogg', 'flac'],
    archive: ['zip', 'rar', '7z', 'tar', 'gz'],
  };

  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }

  return 'other';
});

// ==================== Static Methods ====================

/**
 * Get materials accessible by a student
 * @param {ObjectId} studentId - Student ID
 * @param {ObjectId} batchId - Student's batch ID
 * @param {ObjectId} branchId - Student's branch ID
 * @param {Object} options - Query options
 */
studyMaterialSchema.statics.getStudentMaterials = function (
  studentId,
  batchId,
  branchId,
  options = {},
) {
  const query = {
    isActive: true,
    $or: [
      { isPublic: true },
      { batches: batchId },
      { branches: branchId },
    ],
  };

  if (options.subject) {
    query.subject = options.subject;
  }

  if (options.topic) {
    query.topic = options.topic;
  }

  if (options.search) {
    query.$text = { $search: options.search };
  }

  let queryBuilder = this.find(query)
    .populate('uploadedBy', 'name')
    .populate('branches', 'name')
    .populate('batches', 'name code');

  // Sorting
  if (options.sort) {
    queryBuilder = queryBuilder.sort(options.sort);
  } else {
    queryBuilder = queryBuilder.sort({ createdAt: -1 });
  }

  // Pagination
  if (options.skip) {
    queryBuilder = queryBuilder.skip(options.skip);
  }
  if (options.limit) {
    queryBuilder = queryBuilder.limit(options.limit);
  }

  return queryBuilder;
};

/**
 * Get materials by batch
 * @param {ObjectId} batchId - Batch ID
 */
studyMaterialSchema.statics.getByBatch = function (batchId) {
  return this.find({
    batches: batchId,
    isActive: true,
  })
    .populate('uploadedBy', 'name')
    .sort({ createdAt: -1 });
};

/**
 * Get materials by branch
 * @param {ObjectId} branchId - Branch ID
 */
studyMaterialSchema.statics.getByBranch = function (branchId) {
  return this.find({
    branches: branchId,
    isActive: true,
  })
    .populate('uploadedBy', 'name')
    .sort({ createdAt: -1 });
};

/**
 * Get materials uploaded by a user
 * @param {ObjectId} userId - User ID
 */
studyMaterialSchema.statics.getByUploader = function (userId) {
  return this.find({
    uploadedBy: userId,
  })
    .populate('branches', 'name')
    .populate('batches', 'name code')
    .sort({ createdAt: -1 });
};

/**
 * Get all unique subjects
 */
studyMaterialSchema.statics.getSubjects = async function () {
  return this.distinct('subject', { isActive: true, subject: { $nin: [null, ''] } });
};

/**
 * Get topics by subject
 * @param {string} subject - Subject name
 */
studyMaterialSchema.statics.getTopicsBySubject = async function (subject) {
  return this.distinct('topic', {
    isActive: true,
    subject: subject,
    topic: { $nin: [null, ''] },
  });
};

/**
 * Get all unique tags
 */
studyMaterialSchema.statics.getAllTags = async function () {
  const results = await this.aggregate([
    { $match: { isActive: true } },
    { $unwind: '$tags' },
    { $group: { _id: '$tags' } },
    { $sort: { _id: 1 } },
  ]);
  return results.map((r) => r._id);
};

/**
 * Increment download count
 * @param {ObjectId} materialId - Material ID
 */
studyMaterialSchema.statics.incrementDownload = function (materialId) {
  return this.findByIdAndUpdate(
    materialId,
    { $inc: { downloadCount: 1 } },
    { new: true },
  );
};

/**
 * Get popular materials (most downloaded)
 * @param {number} limit - Number of materials to return
 */
studyMaterialSchema.statics.getPopular = function (limit = 10) {
  return this.find({ isActive: true })
    .sort({ downloadCount: -1 })
    .limit(limit)
    .populate('uploadedBy', 'name');
};

/**
 * Get recent materials
 * @param {number} limit - Number of materials to return
 */
studyMaterialSchema.statics.getRecent = function (limit = 10) {
  return this.find({ isActive: true })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('uploadedBy', 'name');
};

/**
 * Search materials
 * @param {string} searchTerm - Search term
 * @param {Object} filters - Additional filters
 */
studyMaterialSchema.statics.search = function (searchTerm, filters = {}) {
  const query = {
    isActive: true,
    $text: { $search: searchTerm },
  };

  if (filters.subject) {query.subject = filters.subject;}
  if (filters.topic) {query.topic = filters.topic;}
  if (filters.branchId) {query.branches = filters.branchId;}
  if (filters.batchId) {query.batches = filters.batchId;}

  return this.find(query, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } })
    .populate('uploadedBy', 'name')
    .populate('branches', 'name')
    .populate('batches', 'name code');
};

// ==================== Instance Methods ====================

/**
 * Check if a user has access to this material
 * @param {Object} user - User object
 */
studyMaterialSchema.methods.canAccess = function (user) {
  // Public materials are accessible to all
  if (this.isPublic) {return true;}

  // Uploader always has access
  if (this.uploadedBy.equals(user._id)) {return true;}

  // Teachers and admins have access to their branch materials
  if (['teacher', 'accounts', 'branch_admin', 'super_admin'].includes(user.role)) {
    if (this.branches.some((b) => b.equals(user.branch))) {return true;}
  }

  // Students can access materials assigned to their batch or branch
  if (user.role === 'student') {
    if (user.batch && this.batches.some((b) => b.equals(user.batch))) {return true;}
    if (user.branch && this.branches.some((b) => b.equals(user.branch))) {return true;}
  }

  // Super admin has access to everything
  if (user.role === 'super_admin') {return true;}

  return false;
};

/**
 * Add tag
 * @param {string} tag - Tag to add
 */
studyMaterialSchema.methods.addTag = async function (tag) {
  const normalizedTag = tag.trim().toLowerCase();
  if (!this.tags.includes(normalizedTag)) {
    this.tags.push(normalizedTag);
    await this.save();
  }
  return this;
};

/**
 * Remove tag
 * @param {string} tag - Tag to remove
 */
studyMaterialSchema.methods.removeTag = async function (tag) {
  const normalizedTag = tag.trim().toLowerCase();
  this.tags = this.tags.filter((t) => t !== normalizedTag);
  await this.save();
  return this;
};

const StudyMaterial = mongoose.model('StudyMaterial', studyMaterialSchema);

module.exports = StudyMaterial;
