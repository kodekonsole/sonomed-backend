/**
 * Authentication Service
 * Handles JWT tokens, password operations, and 2FA
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const crypto = require('crypto');
const CryptoJS = require('crypto-js');
const { v4: uuidv4 } = require('uuid');

const { User, RefreshToken } = require('../models');
const {
  storeRefreshToken,
  getRefreshToken,
  deleteRefreshToken,
  deleteAllUserTokens,
  getUserSessionCount,
  blacklistToken,
  setWithExpiry,
  getWithExpiry,
  deleteKey,
} = require('../config/redis');
const { jwtConfig, sessionConfig, twoFactorConfig, validatePassword } = require('../config/security');
const { ROLES, AUTH_PROVIDERS, SECURITY } = require('../config/constants');
const ApiError = require('../utils/ApiError');

// ==================== JWT Token Generation ====================

/**
 * Generate access token
 * @param {Object} user - User object
 * @param {Object} options - Additional options
 */
const generateAccessToken = (user, options = {}) => {
  const payload = {
    userId: user._id,
    email: user.email,
    role: user.role,
    type: 'access',
    twoFactorVerified: options.twoFactorVerified || false,
    sessionId: options.sessionId,
  };

  return jwt.sign(payload, jwtConfig.accessToken.secret, {
    expiresIn: jwtConfig.accessToken.expiresIn,
    algorithm: jwtConfig.accessToken.algorithm,
  });
};

/**
 * Generate refresh token
 * @param {Object} user - User object
 * @param {Object} deviceInfo - Device information
 */
const generateRefreshToken = async (user, deviceInfo = {}) => {
  const tokenId = uuidv4();
  const sessionId = uuidv4();

  const payload = {
    userId: user._id,
    tokenId,
    sessionId,
    type: 'refresh',
  };

  const token = jwt.sign(payload, jwtConfig.refreshToken.secret, {
    expiresIn: jwtConfig.refreshToken.expiresIn,
    algorithm: jwtConfig.refreshToken.algorithm,
  });

  // Calculate expiry in seconds
  const expirySeconds = parseExpiryToSeconds(jwtConfig.refreshToken.expiresIn);

  // Store in Redis
  await storeRefreshToken(user._id.toString(), tokenId, {
    sessionId,
    deviceInfo,
    createdAt: new Date().toISOString(),
    ip: deviceInfo.ip,
    userAgent: deviceInfo.userAgent,
  }, expirySeconds);

  // Also store in MongoDB for backup
  // Using correct field names matching RefreshToken model
  await RefreshToken.create({
    user: user._id,
    tokenId: tokenId,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    ipAddress: deviceInfo.ip || null,
    userAgent: deviceInfo.userAgent || null,
    expiresAt: new Date(Date.now() + expirySeconds * 1000),
  });

  return { token, tokenId, sessionId };
};

/**
 * Generate both access and refresh tokens
 * @param {Object} user - User object
 * @param {Object} options - Options including deviceInfo
 */
const generateTokenPair = async (user, options = {}) => {
  // Check session limit
  const sessionCount = await getUserSessionCount(user._id.toString());
  if (sessionCount >= sessionConfig.maxSessionsPerUser) {
    // Remove oldest session
    await deleteAllUserTokens(user._id.toString());
  }

  const { token: refreshToken, tokenId, sessionId } = await generateRefreshToken(user, options.deviceInfo || {});
  
  const accessToken = generateAccessToken(user, {
    twoFactorVerified: options.twoFactorVerified || false,
    sessionId,
  });

  return {
    accessToken,
    refreshToken,
    tokenId,
    sessionId,
  };
};

/**
 * Verify refresh token and generate new token pair
 * @param {string} refreshToken - Refresh token
 * @param {Object} deviceInfo - Device information
 */
const refreshTokens = async (refreshToken, deviceInfo = {}) => {
  try {
    const decoded = jwt.verify(refreshToken, jwtConfig.refreshToken.secret, {
      algorithms: [jwtConfig.refreshToken.algorithm],
    });

    if (decoded.type !== 'refresh') {
      throw ApiError.invalidToken();
    }

    // Check if token exists in Redis
    const storedToken = await getRefreshToken(decoded.userId, decoded.tokenId);
    if (!storedToken) {
      throw ApiError.invalidToken();
    }

    // Get user
    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      throw ApiError.unauthorized('User not found or inactive');
    }

    // Delete old refresh token
    await deleteRefreshToken(decoded.userId, decoded.tokenId);
    await RefreshToken.deleteOne({ tokenId: decoded.tokenId });

    // Generate new token pair
    const tokens = await generateTokenPair(user, {
      deviceInfo,
      twoFactorVerified: storedToken.twoFactorVerified || false,
    });

    return {
      user,
      ...tokens,
    };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw ApiError.sessionExpired();
    }
    throw error;
  }
};

/**
 * Revoke a refresh token
 * @param {string} userId - User ID
 * @param {string} tokenId - Token ID
 */
const revokeRefreshToken = async (userId, tokenId) => {
  await deleteRefreshToken(userId, tokenId);
  await RefreshToken.deleteOne({ tokenId: tokenId });
};

/**
 * Revoke all user sessions
 * @param {string} userId - User ID
 */
const revokeAllUserSessions = async (userId) => {
  await deleteAllUserTokens(userId);
  await RefreshToken.deleteMany({ user: userId });
};

/**
 * Blacklist an access token
 * @param {string} token - Access token
 */
const blacklistAccessToken = async (token) => {
  try {
    const decoded = jwt.decode(token);
    if (decoded && decoded.exp) {
      const expiresIn = decoded.exp - Math.floor(Date.now() / 1000);
      if (expiresIn > 0) {
        await blacklistToken(token, expiresIn);
      }
    }
  } catch (error) {
    console.error('Error blacklisting token:', error.message);
  }
};

// ==================== Password Operations ====================

/**
 * Hash a password
 * @param {string} password - Plain password
 */
const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(SECURITY.BCRYPT_ROUNDS);
  return bcrypt.hash(password, salt);
};

/**
 * Compare password with hash
 * @param {string} password - Plain password
 * @param {string} hash - Password hash
 */
const comparePassword = async (password, hash) => {
  return bcrypt.compare(password, hash);
};

/**
 * Validate password strength
 * @param {string} password - Password to validate
 */
const validatePasswordStrength = (password) => {
  return validatePassword(password);
};

/**
 * Generate password reset token
 * @param {string} email - User email
 */
const generatePasswordResetToken = async (email) => {
  const user = await User.findOne({ email: email.toLowerCase() });
  
  if (!user) {
    // Don't reveal if email exists
    return null;
  }

  // Generate token
  const resetToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

  // Store in Redis (30 minutes expiry)
  await setWithExpiry(`password_reset:${hashedToken}`, {
    userId: user._id.toString(),
    email: user.email,
    createdAt: new Date().toISOString(),
  }, 30 * 60);

  return {
    resetToken,
    user,
  };
};

/**
 * Verify password reset token
 * @param {string} token - Reset token
 */
const verifyPasswordResetToken = async (token) => {
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const data = await getWithExpiry(`password_reset:${hashedToken}`);

  if (!data) {
    throw ApiError.badRequest('Invalid or expired reset token');
  }

  return data;
};

/**
 * Reset password with token
 * @param {string} token - Reset token
 * @param {string} newPassword - New password
 */
const resetPassword = async (token, newPassword) => {
  const data = await verifyPasswordResetToken(token);
  
  const user = await User.findById(data.userId).select('+password +passwordHistory');
  
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Check password reuse
  const isReused = await user.isPasswordReused(newPassword);
  if (isReused) {
    throw ApiError.badRequest('Cannot reuse a recent password');
  }

  // Update password
  user.password = newPassword;
  await user.save();

  // Delete reset token
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  await deleteKey(`password_reset:${hashedToken}`);

  // Revoke all sessions
  await revokeAllUserSessions(user._id.toString());

  return user;
};

// ==================== Two-Factor Authentication ====================

/**
 * Encrypt 2FA secret
 * @param {string} secret - 2FA secret
 */
const encrypt2FASecret = (secret) => {
  return CryptoJS.AES.encrypt(secret, twoFactorConfig.encryptionKey).toString();
};

/**
 * Decrypt 2FA secret
 * @param {string} encryptedSecret - Encrypted 2FA secret
 */
const decrypt2FASecret = (encryptedSecret) => {
  const bytes = CryptoJS.AES.decrypt(encryptedSecret, twoFactorConfig.encryptionKey);
  return bytes.toString(CryptoJS.enc.Utf8);
};

/**
 * Generate 2FA secret for user
 * @param {Object} user - User object
 */
const generate2FASecret = async (user) => {
  const secret = speakeasy.generateSecret({
    name: `${twoFactorConfig.issuer}:${user.email}`,
    issuer: twoFactorConfig.issuer,
    length: 32,
  });

  // Generate QR code
  const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

  // Generate backup codes
  const backupCodes = generateBackupCodes();

  return {
    secret: secret.base32,
    qrCode: qrCodeUrl,
    backupCodes,
  };
};

/**
 * Generate backup codes
 */
const generateBackupCodes = () => {
  const codes = [];
  for (let i = 0; i < twoFactorConfig.backupCodesCount; i++) {
    codes.push(crypto.randomBytes(4).toString('hex').toUpperCase());
  }
  return codes;
};

/**
 * Hash backup codes
 * @param {string[]} codes - Plain backup codes
 */
const hashBackupCodes = async (codes) => {
  const hashed = await Promise.all(
    codes.map(code => bcrypt.hash(code, 10))
  );
  return hashed;
};

/**
 * Enable 2FA for user
 * @param {string} userId - User ID
 * @param {string} secret - 2FA secret
 * @param {string} code - Verification code
 * @param {string[]} backupCodes - Plain backup codes
 */
const enable2FA = async (userId, secret, code, backupCodes) => {
  // Verify the code first
  const isValid = verify2FACode(secret, code);
  if (!isValid) {
    throw ApiError.badRequest('Invalid verification code');
  }

  // Encrypt secret
  const encryptedSecret = encrypt2FASecret(secret);

  // Hash backup codes
  const hashedBackupCodes = await hashBackupCodes(backupCodes);

  // Update user
  await User.findByIdAndUpdate(userId, {
    twoFactorSecret: encryptedSecret,
    twoFactorEnabled: true,
    twoFactorBackupCodes: hashedBackupCodes,
  });

  return true;
};

/**
 * Verify 2FA code
 * @param {string} secret - 2FA secret (plain)
 * @param {string} code - Code to verify
 */
const verify2FACode = (secret, code) => {
  return speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token: code,
    window: twoFactorConfig.window,
  });
};

/**
 * Verify 2FA for login
 * @param {Object} user - User object (with twoFactorSecret selected)
 * @param {string} code - Code to verify
 */
const verify2FAForLogin = async (user, code) => {
  if (!user.twoFactorSecret) {
    throw ApiError.badRequest('2FA not enabled');
  }

  // Try TOTP code first
  const decryptedSecret = decrypt2FASecret(user.twoFactorSecret);
  const isValidTOTP = verify2FACode(decryptedSecret, code);

  if (isValidTOTP) {
    return { valid: true, usedBackupCode: false };
  }

  // Try backup codes
  const userWithBackupCodes = await User.findById(user._id).select('+twoFactorBackupCodes');
  
  if (userWithBackupCodes.twoFactorBackupCodes) {
    for (let i = 0; i < userWithBackupCodes.twoFactorBackupCodes.length; i++) {
      const isMatch = await bcrypt.compare(code.toUpperCase(), userWithBackupCodes.twoFactorBackupCodes[i]);
      if (isMatch) {
        // Remove used backup code
        userWithBackupCodes.twoFactorBackupCodes.splice(i, 1);
        await userWithBackupCodes.save();
        return { valid: true, usedBackupCode: true, remainingBackupCodes: userWithBackupCodes.twoFactorBackupCodes.length };
      }
    }
  }

  return { valid: false };
};

/**
 * Disable 2FA for user
 * @param {string} userId - User ID
 * @param {string} code - Current 2FA code for verification
 */
const disable2FA = async (userId, code) => {
  const user = await User.findById(userId).select('+twoFactorSecret');
  
  if (!user.twoFactorEnabled) {
    throw ApiError.badRequest('2FA is not enabled');
  }

  // Verify code before disabling
  const decryptedSecret = decrypt2FASecret(user.twoFactorSecret);
  const isValid = verify2FACode(decryptedSecret, code);
  
  if (!isValid) {
    throw ApiError.badRequest('Invalid verification code');
  }

  await User.findByIdAndUpdate(userId, {
    twoFactorSecret: null,
    twoFactorEnabled: false,
    twoFactorBackupCodes: [],
  });

  return true;
};

/**
 * Regenerate backup codes
 * @param {string} userId - User ID
 * @param {string} code - Current 2FA code for verification
 */
const regenerateBackupCodes = async (userId, code) => {
  const user = await User.findById(userId).select('+twoFactorSecret');
  
  if (!user.twoFactorEnabled) {
    throw ApiError.badRequest('2FA is not enabled');
  }

  // Verify code
  const decryptedSecret = decrypt2FASecret(user.twoFactorSecret);
  const isValid = verify2FACode(decryptedSecret, code);
  
  if (!isValid) {
    throw ApiError.badRequest('Invalid verification code');
  }

  // Generate new backup codes
  const newCodes = generateBackupCodes();
  const hashedCodes = await hashBackupCodes(newCodes);

  await User.findByIdAndUpdate(userId, {
    twoFactorBackupCodes: hashedCodes,
  });

  return newCodes;
};

// ==================== Helper Functions ====================

/**
 * Parse expiry string to seconds
 * @param {string} expiry - Expiry string (e.g., '15m', '7d')
 */
const parseExpiryToSeconds = (expiry) => {
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) return 3600; // Default 1 hour

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's': return value;
    case 'm': return value * 60;
    case 'h': return value * 60 * 60;
    case 'd': return value * 24 * 60 * 60;
    default: return 3600;
  }
};

module.exports = {
  // Token operations
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  refreshTokens,
  revokeRefreshToken,
  revokeAllUserSessions,
  blacklistAccessToken,
  
  // Password operations
  hashPassword,
  comparePassword,
  validatePasswordStrength,
  generatePasswordResetToken,
  verifyPasswordResetToken,
  resetPassword,
  
  // 2FA operations
  generate2FASecret,
  enable2FA,
  verify2FACode,
  verify2FAForLogin,
  disable2FA,
  regenerateBackupCodes,
  encrypt2FASecret,
  decrypt2FASecret,
  
  // Helpers
  parseExpiryToSeconds,
};
