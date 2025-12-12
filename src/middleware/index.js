/**
 * Middleware Index
 * Central export for all middleware
 */

const auth = require('./auth.middleware');
const rateLimiter = require('./rateLimiter.middleware');
const validate = require('./validate.middleware');
const audit = require('./audit.middleware');

module.exports = {
  // Auth middleware
  ...auth,
  
  // Rate limiting
  ...rateLimiter,
  
  // Validation
  ...validate,
  
  // Audit logging
  ...audit,
};