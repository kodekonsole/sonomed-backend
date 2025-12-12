/**
 * Google OAuth Configuration
 * Settings for Google OAuth authentication (students only)
 */

/**
 * Get Google OAuth configuration
 */
const getGoogleConfig = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL;

  if (!clientId || !clientSecret) {
    console.warn('⚠️  Google OAuth credentials not configured');
  }

  return {
    clientID: clientId,
    clientSecret: clientSecret,
    callbackURL: callbackUrl || '/api/auth/google/callback',
    scope: ['profile', 'email'],
    // Passport-specific options
    passReqToCallback: true,
    state: true, // Enable CSRF protection with state parameter
  };
};

/**
 * Google OAuth strategy options
 */
const strategyOptions = {
  // Request only necessary permissions
  scope: ['profile', 'email'],
  // Force account selection each time
  prompt: 'select_account',
  // Access type
  accessType: 'online',
};

/**
 * Validate Google OAuth configuration
 */
const validateGoogleConfig = () => {
  const config = getGoogleConfig();
  const errors = [];

  if (!config.clientID) {
    errors.push('GOOGLE_CLIENT_ID is not configured');
  }

  if (!config.clientSecret) {
    errors.push('GOOGLE_CLIENT_SECRET is not configured');
  }

  if (!config.callbackURL) {
    errors.push('GOOGLE_CALLBACK_URL is not configured');
  }

  return {
    valid: errors.length === 0,
    errors,
    config: errors.length === 0 ? config : null,
  };
};

/**
 * Frontend redirect URLs after OAuth
 */
const redirectUrls = {
  student: {
    success: process.env.STUDENT_PORTAL_URL || 'http://localhost:3000',
    failure: `${process.env.STUDENT_PORTAL_URL || 'http://localhost:3000'}/login?error=auth_failed`,
    notFound: `${process.env.STUDENT_PORTAL_URL || 'http://localhost:3000'}/login?error=student_not_found`,
    inactive: `${process.env.STUDENT_PORTAL_URL || 'http://localhost:3000'}/login?error=account_inactive`,
  },
};

/**
 * Extract user profile from Google OAuth response
 * @param {object} profile - Google profile object
 * @returns {object} - Normalized user data
 */
const extractGoogleProfile = (profile) => {
  if (!profile) {
    throw new Error('No profile data received from Google');
  }

  // Extract email (primary email from emails array or direct email field)
  let email = null;
  if (profile.emails && profile.emails.length > 0) {
    const primaryEmail = profile.emails.find((e) => e.verified) || profile.emails[0];
    email = primaryEmail.value;
  } else if (profile._json && profile._json.email) {
    email = profile._json.email;
  }

  // Extract profile picture
  let profilePicture = null;
  if (profile.photos && profile.photos.length > 0) {
    profilePicture = profile.photos[0].value;
  } else if (profile._json && profile._json.picture) {
    profilePicture = profile._json.picture;
  }

  // Extract name
  let name = profile.displayName;
  if (!name && profile.name) {
    name = `${profile.name.givenName || ''} ${profile.name.familyName || ''}`.trim();
  }

  return {
    googleId: profile.id,
    email: email ? email.toLowerCase() : null,
    name: name || 'Unknown',
    firstName: profile.name?.givenName || null,
    lastName: profile.name?.familyName || null,
    profilePicture: profilePicture,
    emailVerified: profile._json?.email_verified || false,
  };
};

module.exports = {
  getGoogleConfig,
  strategyOptions,
  validateGoogleConfig,
  redirectUrls,
  extractGoogleProfile,
};
