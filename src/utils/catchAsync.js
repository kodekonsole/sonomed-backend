/**
 * Catch Async Wrapper
 * Wraps async route handlers to catch errors and pass to error middleware
 */

/**
 * Wrap async function to catch errors
 * @param {Function} fn - Async function to wrap
 * @returns {Function} - Express middleware function
 */
const catchAsync = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

module.exports = catchAsync;
