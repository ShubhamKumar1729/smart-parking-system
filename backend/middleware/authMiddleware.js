// ============================================
// AUTH MIDDLEWARE - JWT Token Verification
// ============================================
// Verifies JWT token from Authorization header
// Attaches decoded user data to req.user
// Used to protect private routes

const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Protect Middleware
 * Verifies JWT token and attaches user to request
 * Usage: router.get('/protected', protect, controller)
 *
 * Token should be sent in header as:
 * Authorization: Bearer <token>
 */
const protect = async (req, res, next) => {
  try {
    let token;

    // ── Step 1: Extract token from Authorization header ──
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      // Extract token after "Bearer " prefix
      token = authHeader.split(' ')[1];
    }

    // ── Step 2: Check if token exists ──
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No token provided. Please log in.',
      });
    }

    // ── Step 3: Verify token signature and expiry ──
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      // Handle specific JWT errors
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Token has expired. Please log in again.',
        });
      }
      if (jwtError.name === 'JsonWebTokenError') {
        return res.status(401).json({
          success: false,
          message: 'Invalid token. Please log in again.',
        });
      }
      throw jwtError;
    }

    // ── Step 4: Find user from decoded token payload ──
    // Select includes password:false by default (set in schema)
    const user = await User.findById(decoded.id).select('-password');

    // Check if user still exists (could have been deleted)
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User no longer exists. Please log in again.',
      });
    }

    // ── Step 5: Check if user account is active ──
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact admin.',
      });
    }

    // ── Step 6: Attach user to request object ──
    // Now all subsequent middleware/controllers can use req.user
    req.user = user;

    // Move to next middleware or controller
    next();

  } catch (error) {
    console.error('Auth middleware error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Authentication error. Please try again.',
    });
  }
};

/**
 * Optional Auth Middleware
 * Attaches user if token exists but doesn't block if not
 * Useful for routes that work for both logged in and guest users
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];

      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select('-password');
        if (user && user.isActive) {
          req.user = user; // Attach if valid
        }
      } catch (err) {
        // Silently ignore invalid token for optional auth
      }
    }

    next(); // Always proceed
  } catch (error) {
    next(); // Always proceed even on error
  }
};

module.exports = { protect, optionalAuth };