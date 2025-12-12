/**
 * Redis Connection Configuration
 * Handles connection, retry logic, and common operations
 */

const { createClient } = require('redis');

let redisClient = null;
let isConnected = false;

/**
 * Create and connect Redis client
 */
const connectRedis = async () => {
  if (isConnected && redisClient) {
    console.log('🔴 Using existing Redis connection');
    return redisClient;
  }

  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

  try {
    console.log('🔴 Connecting to Redis...');

    redisClient = createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 10) {
            console.error('❌ Redis: Max reconnection attempts reached');
            return new Error('Max reconnection attempts reached');
          }
          const delay = Math.min(retries * 100, 3000);
          console.log(`🔄 Redis: Reconnecting in ${delay}ms...`);
          return delay;
        },
        connectTimeout: 10000,
      },
    });

    // Event handlers
    redisClient.on('connect', () => {
      console.log('🔴 Redis client connecting...');
    });

    redisClient.on('ready', () => {
      console.log('✅ Redis client ready');
      isConnected = true;
    });

    redisClient.on('error', (err) => {
      console.error('❌ Redis error:', err.message);
      isConnected = false;
    });

    redisClient.on('end', () => {
      console.log('🔴 Redis connection closed');
      isConnected = false;
    });

    redisClient.on('reconnecting', () => {
      console.log('🔄 Redis reconnecting...');
    });

    await redisClient.connect();

    // Test connection
    await redisClient.ping();
    console.log('✅ Redis Connected Successfully');

    return redisClient;
  } catch (error) {
    console.error('❌ Redis connection failed:', error.message);
    throw error;
  }
};

/**
 * Disconnect Redis client
 */
const disconnectRedis = async () => {
  if (redisClient) {
    try {
      await redisClient.quit();
      isConnected = false;
      redisClient = null;
      console.log('🔴 Redis disconnected');
    } catch (error) {
      console.error('❌ Error disconnecting Redis:', error.message);
      throw error;
    }
  }
};

/**
 * Get Redis client instance
 */
const getRedisClient = () => {
  if (!redisClient || !isConnected) {
    throw new Error('Redis client is not connected');
  }
  return redisClient;
};

/**
 * Check if Redis is connected
 */
const isRedisConnected = () => isConnected;

// ============================================
// Common Redis Operations for Sessions/Tokens
// ============================================

/**
 * Store refresh token
 * @param {string} userId - User ID
 * @param {string} tokenId - Token identifier
 * @param {object} tokenData - Token data to store
 * @param {number} expirySeconds - Expiry time in seconds
 */
const storeRefreshToken = async (userId, tokenId, tokenData, expirySeconds) => {
  const client = getRedisClient();
  const key = `refresh_token:${userId}:${tokenId}`;
  await client.setEx(key, expirySeconds, JSON.stringify(tokenData));
};

/**
 * Get refresh token
 * @param {string} userId - User ID
 * @param {string} tokenId - Token identifier
 */
const getRefreshToken = async (userId, tokenId) => {
  const client = getRedisClient();
  const key = `refresh_token:${userId}:${tokenId}`;
  const data = await client.get(key);
  return data ? JSON.parse(data) : null;
};

/**
 * Delete refresh token
 * @param {string} userId - User ID
 * @param {string} tokenId - Token identifier
 */
const deleteRefreshToken = async (userId, tokenId) => {
  const client = getRedisClient();
  const key = `refresh_token:${userId}:${tokenId}`;
  await client.del(key);
};

/**
 * Delete all refresh tokens for a user
 * @param {string} userId - User ID
 */
const deleteAllUserTokens = async (userId) => {
  const client = getRedisClient();
  const pattern = `refresh_token:${userId}:*`;
  const keys = await client.keys(pattern);
  if (keys.length > 0) {
    await client.del(keys);
  }
  return keys.length;
};

/**
 * Get user session count
 * @param {string} userId - User ID
 */
const getUserSessionCount = async (userId) => {
  const client = getRedisClient();
  const pattern = `refresh_token:${userId}:*`;
  const keys = await client.keys(pattern);
  return keys.length;
};

/**
 * Blacklist a token (for logout)
 * @param {string} token - Token to blacklist
 * @param {number} expirySeconds - Time until token would have expired anyway
 */
const blacklistToken = async (token, expirySeconds) => {
  const client = getRedisClient();
  const key = `blacklist:${token}`;
  await client.setEx(key, expirySeconds, '1');
};

/**
 * Check if token is blacklisted
 * @param {string} token - Token to check
 */
const isTokenBlacklisted = async (token) => {
  const client = getRedisClient();
  const key = `blacklist:${token}`;
  const exists = await client.exists(key);
  return exists === 1;
};

/**
 * Store session data
 * @param {string} sessionId - Session ID
 * @param {object} sessionData - Session data
 * @param {number} expirySeconds - Expiry in seconds
 */
const storeSession = async (sessionId, sessionData, expirySeconds) => {
  const client = getRedisClient();
  const key = `session:${sessionId}`;
  await client.setEx(key, expirySeconds, JSON.stringify(sessionData));
};

/**
 * Get session data
 * @param {string} sessionId - Session ID
 */
const getSession = async (sessionId) => {
  const client = getRedisClient();
  const key = `session:${sessionId}`;
  const data = await client.get(key);
  return data ? JSON.parse(data) : null;
};

/**
 * Delete session
 * @param {string} sessionId - Session ID
 */
const deleteSession = async (sessionId) => {
  const client = getRedisClient();
  const key = `session:${sessionId}`;
  await client.del(key);
};

/**
 * Store rate limit data
 * @param {string} key - Rate limit key (e.g., IP address)
 * @param {number} count - Current count
 * @param {number} expirySeconds - Window expiry
 */
const incrementRateLimit = async (key, expirySeconds) => {
  const client = getRedisClient();
  const redisKey = `ratelimit:${key}`;
  const count = await client.incr(redisKey);
  if (count === 1) {
    await client.expire(redisKey, expirySeconds);
  }
  return count;
};

/**
 * Get rate limit count
 * @param {string} key - Rate limit key
 */
const getRateLimitCount = async (key) => {
  const client = getRedisClient();
  const redisKey = `ratelimit:${key}`;
  const count = await client.get(redisKey);
  return count ? parseInt(count, 10) : 0;
};

/**
 * Store temporary data with expiry
 * @param {string} key - Key
 * @param {any} data - Data to store
 * @param {number} expirySeconds - Expiry in seconds
 */
const setWithExpiry = async (key, data, expirySeconds) => {
  const client = getRedisClient();
  await client.setEx(key, expirySeconds, JSON.stringify(data));
};

/**
 * Get temporary data
 * @param {string} key - Key
 */
const getWithExpiry = async (key) => {
  const client = getRedisClient();
  const data = await client.get(key);
  return data ? JSON.parse(data) : null;
};

/**
 * Delete key
 * @param {string} key - Key to delete
 */
const deleteKey = async (key) => {
  const client = getRedisClient();
  await client.del(key);
};

module.exports = {
  connectRedis,
  disconnectRedis,
  getRedisClient,
  isRedisConnected,
  // Token operations
  storeRefreshToken,
  getRefreshToken,
  deleteRefreshToken,
  deleteAllUserTokens,
  getUserSessionCount,
  blacklistToken,
  isTokenBlacklisted,
  // Session operations
  storeSession,
  getSession,
  deleteSession,
  // Rate limiting
  incrementRateLimit,
  getRateLimitCount,
  // Generic operations
  setWithExpiry,
  getWithExpiry,
  deleteKey,
};
