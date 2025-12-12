/**
 * Google OAuth Routes
 * /api/auth/google
 */

const express = require('express');
const router = express.Router();
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const { User } = require('../models');
const { authService } = require('../services');
const { logGoogleLogin } = require('../middleware/audit.middleware');
const { getGoogleConfig, extractGoogleProfile, redirectUrls } = require('../config/google');
const { ROLES, AUTH_PROVIDERS } = require('../config/constants');

// ==================== Configure Passport ====================

const googleConfig = getGoogleConfig();

if (googleConfig.clientID && googleConfig.clientSecret) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: googleConfig.clientID,
        clientSecret: googleConfig.clientSecret,
        callbackURL: googleConfig.callbackURL,
        scope: ['profile', 'email'],
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const googleProfile = extractGoogleProfile(profile);

          // Find existing user
          let user = await User.findByGoogleId(googleProfile.googleId);
          let isNewUser = false;

          if (!user) {
            // Check if email exists with different auth provider
            user = await User.findOne({ email: googleProfile.email });

            if (user) {
              // Link Google account to existing user
              user.googleId = googleProfile.googleId;
              if (!user.profilePicture && googleProfile.picture) {
                user.profilePicture = googleProfile.picture;
              }
              await user.save();
            } else {
              // Create new student user
              isNewUser = true;
              user = await User.create({
                name: googleProfile.name,
                email: googleProfile.email,
                googleId: googleProfile.googleId,
                profilePicture: googleProfile.picture,
                role: ROLES.STUDENT,
                authProvider: AUTH_PROVIDERS.GOOGLE,
                isActive: true,
              });
            }
          }

          // Check if user is active
          if (!user.isActive) {
            return done(null, false, { message: 'Account is deactivated' });
          }

          // Only allow students to login via Google
          if (user.role !== ROLES.STUDENT) {
            return done(null, false, { message: 'Staff must use email/password login' });
          }

          done(null, { user, isNewUser });
        } catch (error) {
          done(error);
        }
      }
    )
  );
}

// Serialize user
passport.serializeUser((data, done) => {
  done(null, data);
});

passport.deserializeUser((data, done) => {
  done(null, data);
});

// ==================== Routes ====================

/**
 * @route   GET /api/auth/google
 * @desc    Initiate Google OAuth login
 * @access  Public
 */
router.get(
  '/',
  (req, res, next) => {
    // Check if Google OAuth is configured
    const config = getGoogleConfig();
    if (!config.clientID || !config.clientSecret) {
      return res.status(503).json({
        success: false,
        message: 'Google OAuth is not configured',
      });
    }
    next();
  },
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    prompt: 'select_account',
  })
);

/**
 * @route   GET /api/auth/google/callback
 * @desc    Google OAuth callback
 * @access  Public
 */
router.get(
  '/callback',
  (req, res, next) => {
    passport.authenticate('google', { session: false }, async (err, data, info) => {
      try {
        // Handle errors
        if (err) {
          console.error('Google OAuth error:', err);
          return res.redirect(`${redirectUrls.failure}?error=auth_failed`);
        }

        // Handle authentication failure
        if (!data) {
          const message = info?.message || 'Authentication failed';
          return res.redirect(`${redirectUrls.failure}?error=${encodeURIComponent(message)}`);
        }

        const { user, isNewUser } = data;

        // Check if student has completed registration
        if (!user.branch || !user.batch) {
          // Generate temporary token for registration completion
          const tempToken = authService.generateAccessToken(user, {
            twoFactorVerified: true,
          });

          return res.redirect(
            `${process.env.STUDENT_PORTAL_URL}/complete-registration?token=${tempToken}&new=${isNewUser}`
          );
        }

        // Generate tokens
        const tokens = await authService.generateTokenPair(user, {
          deviceInfo: {
            ip: req.ip,
            userAgent: req.headers['user-agent'],
          },
          twoFactorVerified: true,
        });

        // Update last login
        await user.updateLastLogin();

        // Log Google login
        await logGoogleLogin(req, user, isNewUser);

        // Redirect to frontend with tokens
        const redirectUrl = new URL(redirectUrls.success);
        redirectUrl.searchParams.append('accessToken', tokens.accessToken);
        redirectUrl.searchParams.append('refreshToken', tokens.refreshToken);
        
        if (isNewUser) {
          redirectUrl.searchParams.append('newUser', 'true');
        }

        res.redirect(redirectUrl.toString());
      } catch (error) {
        console.error('Google callback error:', error);
        res.redirect(`${redirectUrls.failure}?error=server_error`);
      }
    })(req, res, next);
  }
);

/**
 * @route   POST /api/auth/google/token
 * @desc    Login with Google ID token (for mobile apps)
 * @access  Public
 */
router.post('/token', async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({
        success: false,
        message: 'ID token is required',
      });
    }

    // Verify the ID token with Google
    const { OAuth2Client } = require('google-auth-library');
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    // Find or create user
    let user = await User.findByGoogleId(payload.sub);
    let isNewUser = false;

    if (!user) {
      user = await User.findOne({ email: payload.email });

      if (user) {
        user.googleId = payload.sub;
        if (!user.profilePicture && payload.picture) {
          user.profilePicture = payload.picture;
        }
        await user.save();
      } else {
        isNewUser = true;
        user = await User.create({
          name: payload.name,
          email: payload.email,
          googleId: payload.sub,
          profilePicture: payload.picture,
          role: ROLES.STUDENT,
          authProvider: AUTH_PROVIDERS.GOOGLE,
          isActive: true,
        });
      }
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated',
      });
    }

    if (user.role !== ROLES.STUDENT) {
      return res.status(403).json({
        success: false,
        message: 'Staff must use email/password login',
      });
    }

    // Check if registration is complete
    if (!user.branch || !user.batch) {
      const tempToken = authService.generateAccessToken(user, {
        twoFactorVerified: true,
      });

      return res.status(200).json({
        success: true,
        message: 'Please complete your registration',
        data: {
          requiresRegistration: true,
          tempToken,
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
          },
        },
      });
    }

    // Generate tokens
    const tokens = await authService.generateTokenPair(user, {
      deviceInfo: {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      },
      twoFactorVerified: true,
    });

    await user.updateLastLogin();
    await logGoogleLogin(req, user, isNewUser);

    res.status(200).json({
      success: true,
      message: isNewUser ? 'Account created successfully' : 'Login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          branch: user.branch,
          batch: user.batch,
          profilePicture: user.profilePicture,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
      },
    });
  } catch (error) {
    console.error('Google token verification error:', error);
    res.status(401).json({
      success: false,
      message: 'Invalid Google token',
    });
  }
});

module.exports = router;
