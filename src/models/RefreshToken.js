/**
 * Refresh Token Model
 * Manages JWT refresh tokens with device tracking
 * Note: Primary storage is Redis for performance, this is for backup/audit
 */

const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    tokenId: {
      type: String,
      required: [true, 'Token ID is required'],
      unique: true,
    },
    tokenHash: {
      type: String,
      required: [true, 'Token hash is required'],
    },
    deviceInfo: {
      type: {
        type: String,
        trim: true,
        maxlength: 50,
      },
      browser: {
        type: String,
        trim: true,
        maxlength: 50,
      },
      os: {
        type: String,
        trim: true,
        maxlength: 50,
      },
      device: {
        type: String,
        trim: true,
        maxlength: 100,
      },
    },
    ipAddress: {
      type: String,
      trim: true,
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    lastUsed: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiry date is required'],
    },
    isRevoked: {
      type: Boolean,
      default: false,
    },
    revokedAt: {
      type: Date,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    revokeReason: {
      type: String,
      trim: true,
      maxlength: 200,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        delete ret.tokenHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// ==================== Indexes ====================
refreshTokenSchema.index({ user: 1, isRevoked: 1 });
// Note: tokenId already has unique via schema definition
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index
refreshTokenSchema.index({ ipAddress: 1 });
refreshTokenSchema.index({ createdAt: -1 });

// ==================== Static Methods ====================

/**
 * Create a new refresh token record
 * @param {Object} data - Token data
 */
refreshTokenSchema.statics.createToken = async function (data) {
  const token = new this({
    user: data.userId,
    tokenId: data.tokenId,
    tokenHash: data.tokenHash,
    deviceInfo: data.deviceInfo,
    ipAddress: data.ipAddress,
    userAgent: data.userAgent,
    expiresAt: data.expiresAt,
  });

  return token.save();
};

/**
 * Find token by ID
 * @param {string} tokenId - Token ID
 */
refreshTokenSchema.statics.findByTokenId = function (tokenId) {
  return this.findOne({
    tokenId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
};

/**
 * Get active sessions for a user
 * @param {ObjectId} userId - User ID
 */
refreshTokenSchema.statics.getUserSessions = function (userId) {
  return this.find({
    user: userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastUsed: -1 })
    .select('-tokenHash');
};

/**
 * Count active sessions for a user
 * @param {ObjectId} userId - User ID
 */
refreshTokenSchema.statics.countUserSessions = function (userId) {
  return this.countDocuments({
    user: userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
};

/**
 * Revoke a specific token
 * @param {string} tokenId - Token ID
 * @param {ObjectId} revokedBy - User who revoked
 * @param {string} reason - Reason for revocation
 */
refreshTokenSchema.statics.revokeToken = async function (tokenId, revokedBy = null, reason = '') {
  return this.findOneAndUpdate(
    { tokenId },
    {
      isRevoked: true,
      revokedAt: new Date(),
      revokedBy,
      revokeReason: reason,
    },
    { new: true },
  );
};

/**
 * Revoke all tokens for a user
 * @param {ObjectId} userId - User ID
 * @param {ObjectId} revokedBy - User who revoked (optional)
 * @param {string} reason - Reason for revocation
 * @param {string} exceptTokenId - Token ID to exclude (current session)
 */
refreshTokenSchema.statics.revokeAllUserTokens = async function (
  userId,
  revokedBy = null,
  reason = 'Manual revocation',
  exceptTokenId = null,
) {
  const query = {
    user: userId,
    isRevoked: false,
  };

  if (exceptTokenId) {
    query.tokenId = { $ne: exceptTokenId };
  }

  const result = await this.updateMany(query, {
    isRevoked: true,
    revokedAt: new Date(),
    revokedBy,
    revokeReason: reason,
  });

  return result.modifiedCount;
};

/**
 * Update last used timestamp
 * @param {string} tokenId - Token ID
 */
refreshTokenSchema.statics.updateLastUsed = function (tokenId) {
  return this.findOneAndUpdate(
    { tokenId },
    { lastUsed: new Date() },
    { new: true },
  );
};

/**
 * Find potentially compromised tokens (same token used from different IPs)
 * @param {string} tokenId - Token ID
 * @param {string} currentIP - Current IP address
 */
refreshTokenSchema.statics.checkIPChange = async function (tokenId, currentIP) {
  const token = await this.findOne({ tokenId });

  if (!token) {return null;}

  if (token.ipAddress && token.ipAddress !== currentIP) {
    return {
      changed: true,
      originalIP: token.ipAddress,
      newIP: currentIP,
      token,
    };
  }

  return { changed: false };
};

/**
 * Get oldest session for a user (for removal when max sessions reached)
 * @param {ObjectId} userId - User ID
 */
refreshTokenSchema.statics.getOldestSession = function (userId) {
  return this.findOne({
    user: userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  }).sort({ lastUsed: 1 });
};

/**
 * Clean up expired tokens (backup cleanup, TTL index handles most)
 */
refreshTokenSchema.statics.cleanupExpired = async function () {
  const result = await this.deleteMany({
    expiresAt: { $lt: new Date() },
  });
  return result.deletedCount;
};

/**
 * Get session statistics for a user
 * @param {ObjectId} userId - User ID
 */
refreshTokenSchema.statics.getUserSessionStats = async function (userId) {
  const [active, revoked, total] = await Promise.all([
    this.countDocuments({
      user: userId,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    }),
    this.countDocuments({
      user: userId,
      isRevoked: true,
    }),
    this.countDocuments({ user: userId }),
  ]);

  // Get device breakdown
  const devices = await this.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(userId),
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      },
    },
    {
      $group: {
        _id: '$deviceInfo.type',
        count: { $sum: 1 },
      },
    },
  ]);

  return {
    activeSessions: active,
    revokedSessions: revoked,
    totalSessions: total,
    deviceBreakdown: devices,
  };
};

/**
 * Get recent session activity
 * @param {ObjectId} userId - User ID
 * @param {number} limit - Number of records
 */
refreshTokenSchema.statics.getRecentActivity = function (userId, limit = 10) {
  return this.find({ user: userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .select('-tokenHash');
};

// ==================== Instance Methods ====================

/**
 * Check if token is valid
 */
refreshTokenSchema.methods.isValid = function () {
  return !this.isRevoked && this.expiresAt > new Date();
};

/**
 * Revoke this token
 * @param {ObjectId} revokedBy - User who revoked
 * @param {string} reason - Reason
 */
refreshTokenSchema.methods.revoke = async function (revokedBy = null, reason = '') {
  this.isRevoked = true;
  this.revokedAt = new Date();
  this.revokedBy = revokedBy;
  this.revokeReason = reason;
  return this.save();
};

/**
 * Update last used
 */
refreshTokenSchema.methods.touch = async function () {
  this.lastUsed = new Date();
  return this.save();
};

const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);

module.exports = RefreshToken;
