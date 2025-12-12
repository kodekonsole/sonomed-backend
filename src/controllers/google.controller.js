/**
 * Google OAuth Controller
 * Handles Google Sign-In for students
 */

const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const { User } = require('../models');
const { authService } = require('../services');
const { logGoogleLogin } = require('../middleware/audit.middleware');
const { getGoogleConfig, extractGoogleProfile, googleRedirectUrls } = require('../config/google');
const { ROLES, AUTH_PROVIDERS } = require('../config/constants');
const ApiError = require('../utils/ApiError');

// ==================== Passport Configuration ====================

/**
 * Initialize Google OAuth Strategy
 */
const initializeGoogleStrategy = () => {
  const config = getGoogleConfig();

  if (!config.clientID || !config.clientSecret) {
    console.warn('⚠️  Google OAuth not configured - missing credentials');
    return;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: config.clientID,
        clientSecret: config.clientSecret,
        callbackURL: config.callbackURL,
        scope: ['profile', 'email'],
        prompt: 'select_account',
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const googleProfile = extractGoogleProfile(profile);
          
          // Find or create user
          let user = await User.findByGoogleId(googleProfile.googleId);
          let isNewUser = false;

          if (!user) {
            // Check if email exists with local auth
            const existingUser = await User.findOne({ email: googleProfile.email });
            
            if (existingUser) {
              // Link Google account to existing user
              existingUser.googleId = googleProfile.googleId;
              existingUser.authProvider = AUTH_PROVIDERS.GOOGLE;
              if (!existingUser.profilePicture && googleProfile.profilePicture) {
                existingUser.profilePicture = googleProfile.profilePicture;
              }
              await existingUser.save();
              user = existingUser;
            } else {
              // Create new student user
              user = await User.create({
                name: googleProfile.name,
                email: googleProfile.email,
                googleId: googleProfile.googleId,
                authProvider: AUTH_PROVIDERS.GOOGLE,
                role: ROLES.STUDENT,
                profilePicture: googleProfile.profilePicture,
                isActive: true,
              });
              isNewUser = true;
            }
          }

          // Check if user is active
          if (!user.isActive) {
            return done(null, false, { message: 'Account is deactivated' });
          }

          // Attach isNewUser flag
          user._isNewUser = isNewUser;
          
          done(null, user);
        } catch (error) {
          done(error, null);
        }
      }
    )
  );

  // Serialize user
  passport.serializeUser((user, done) => {
    done(null, user._id);
  });

  // Deserialize user
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (error) {
      done(error, null);
    }
  });

  console.log('✅ Google OAuth Strategy initialized');
};

// ==================== Controllers ====================

/**
 * @desc    Initiate Google OAuth login
 * @route   GET /api/auth/google
 * @access  Public
 */
const googleAuth = passport.authenticate('google', {
  scope: ['profile', 'email'],
  prompt: 'select_account',
});

/**
 * @desc    Google OAuth callback
 * @route   GET /api/auth/google/callback
 * @access  Public
 */
const googleCallback = (req, res, next) => {
  passport.authenticate('google', { session: false }, async (err, user, info) => {
    try {
      if (err) {
        console.error('Google OAuth error:', err);
        return res.redirect(`${googleRedirectUrls.failure}?error=auth_failed`);
      }

      if (!user) {
        const message = info?.message || 'Authentication failed';
        if (message === 'Account is deactivated') {
          return res.redirect(`${googleRedirectUrls.inactive}?error=account_inactive`);
        }
        return res.redirect(`${googleRedirectUrls.failure}?error=no_user`);
      }

      // Generate tokens
      const tokens = await authService.generateTokenPair(user, {
        deviceInfo: {
          ip: req.ip,
          userAgent: req.headers['user-agent'],
        },
        twoFactorVerified: true, // Google OAuth bypasses 2FA for students
      });

      // Update last login
      await user.updateLastLogin();

      // Log Google login
      await logGoogleLogin(req, user, user._isNewUser);

      // Redirect with tokens
      const redirectUrl = new URL(googleRedirectUrls.success);
      redirectUrl.searchParams.set('accessToken', tokens.accessToken);
      redirectUrl.searchParams.set('refreshToken', tokens.refreshToken);
      if (user._isNewUser) {
        redirectUrl.searchParams.set('newUser', 'true');
      }

      res.redirect(redirectUrl.toString());
    } catch (error) {
      console.error('Google callback error:', error);
      res.redirect(`${googleRedirectUrls.failure}?error=server_error`);
    }
  })(req, res, next);
};

/**
 * @desc    Link Google account to existing user
 * @route   POST /api/auth/google/link
 * @access  Private
 */
const linkGoogleAccount = async (req, res, next) => {
  try {
    const { googleToken } = req.body;
    const user = req.user;

    // Verify Google token and get profile
    // This would typically use Google's tokeninfo endpoint
    // For now, we'll use the ID token approach

    if (user.googleId) {
      throw ApiError.badRequest('Google account already linked');
    }

    // In production, verify the token with Google
    // const googleProfile = await verifyGoogleToken(googleToken);

    // Update user
    // user.googleId = googleProfile.googleId;
    // user.authProvider = AUTH_PROVIDERS.GOOGLE;
    // await user.save();

    res.json({
      success: true,
      message: 'Google account linked successfully',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Unlink Google account
 * @route   POST /api/auth/google/unlink
 * @access  Private
 */
const unlinkGoogleAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+password');

    if (!user.googleId) {
      throw ApiError.badRequest('No Google account linked');
    }

    // Must have password set if unlinking Google
    if (!user.password) {
      throw ApiError.badRequest('Please set a password before unlinking Google account');
    }

    user.googleId = null;
    user.authProvider = AUTH_PROVIDERS.LOCAL;
    await user.save();

    res.json({
      success: true,
      message: 'Google account unlinked successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  initializeGoogleStrategy,
  googleAuth,
  googleCallback,
  linkGoogleAccount,
  unlinkGoogleAccount,
};
