/**
 * Configuration Index
 * Central export for all configuration modules
 */

const constants = require('./constants');
const database = require('./database');
const redis = require('./redis');
const minio = require('./minio');
const email = require('./email');
const security = require('./security');
const google = require('./google');

module.exports = {
  // Constants
  ...constants,

  // Database
  connectDB: database.connectDB,
  disconnectDB: database.disconnectDB,
  getConnectionStatus: database.getConnectionStatus,
  mongoose: database.mongoose,

  // Redis
  connectRedis: redis.connectRedis,
  disconnectRedis: redis.disconnectRedis,
  getRedisClient: redis.getRedisClient,
  isRedisConnected: redis.isRedisConnected,
  redisOps: {
    storeRefreshToken: redis.storeRefreshToken,
    getRefreshToken: redis.getRefreshToken,
    deleteRefreshToken: redis.deleteRefreshToken,
    deleteAllUserTokens: redis.deleteAllUserTokens,
    getUserSessionCount: redis.getUserSessionCount,
    blacklistToken: redis.blacklistToken,
    isTokenBlacklisted: redis.isTokenBlacklisted,
    storeSession: redis.storeSession,
    getSession: redis.getSession,
    deleteSession: redis.deleteSession,
    incrementRateLimit: redis.incrementRateLimit,
    getRateLimitCount: redis.getRateLimitCount,
    setWithExpiry: redis.setWithExpiry,
    getWithExpiry: redis.getWithExpiry,
    deleteKey: redis.deleteKey,
  },

  // MinIO
  connectMinio: minio.connectMinio,
  getMinioClient: minio.getMinioClient,
  minioOps: {
    uploadFile: minio.uploadFile,
    uploadFileFromPath: minio.uploadFileFromPath,
    getPresignedDownloadUrl: minio.getPresignedDownloadUrl,
    getPresignedUploadUrl: minio.getPresignedUploadUrl,
    deleteFile: minio.deleteFile,
    deleteFiles: minio.deleteFiles,
    getFileInfo: minio.getFileInfo,
    fileExists: minio.fileExists,
    downloadFileStream: minio.downloadFileStream,
    listFiles: minio.listFiles,
    copyFile: minio.copyFile,
  },

  // Email
  verifyEmailConfig: email.verifyEmailConfig,
  sendEmail: email.sendEmail,
  sendBulkEmail: email.sendBulkEmail,
  emailTemplates: email.emailTemplates,
  closeEmailTransporter: email.closeTransporter,

  // Security
  helmetConfig: security.helmetConfig,
  getCorsConfig: security.getCorsConfig,
  rateLimitConfig: security.rateLimitConfig,
  cookieConfig: security.cookieConfig,
  jwtConfig: security.jwtConfig,
  sessionConfig: security.sessionConfig,
  passwordPolicy: security.passwordPolicy,
  lockoutConfig: security.lockoutConfig,
  twoFactorConfig: security.twoFactorConfig,
  sanitizationConfig: security.sanitizationConfig,
  auditConfig: security.auditConfig,
  validatePassword: security.validatePassword,

  // Google OAuth
  getGoogleConfig: google.getGoogleConfig,
  googleStrategyOptions: google.strategyOptions,
  validateGoogleConfig: google.validateGoogleConfig,
  googleRedirectUrls: google.redirectUrls,
  extractGoogleProfile: google.extractGoogleProfile,
};
