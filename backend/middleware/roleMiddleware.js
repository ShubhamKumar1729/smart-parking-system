// ============================================
// ROLE MIDDLEWARE - Role-Based Access Control
// ============================================
// Restricts route access based on user role
// Must be used AFTER protect middleware
// Usage: router.get('/admin', protect, authorize('admin'), controller)

/**
 * Authorize Middleware Factory
 * Returns middleware that checks if user has required role(s)
 * @param {...string} roles - Allowed roles (e.g., 'admin', 'guard')
 * @returns {Function} Express middleware function
 *
 * Usage examples:
 *   authorize('admin')           → Only admins
 *   authorize('admin', 'guard')  → Admins and guards
 *   authorize('user')            → Only regular users
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    // ── Step 1: Ensure protect middleware ran first ──
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in first.',
      });
    }

    // ── Step 2: Check if user's role is in allowed roles ──
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Role '${req.user.role}' is not authorized to access this resource.`,
        requiredRoles: roles,
        yourRole: req.user.role,
      });
    }

    // ── Step 3: Role is valid, proceed ──
    next();
  };
};

/**
 * isAdmin Middleware
 * Shorthand for authorize('admin')
 * Used frequently so exported separately for convenience
 */
const isAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin access required.',
    });
  }

  next();
};

/**
 * isGuard Middleware
 * Shorthand for authorize('guard')
 */
const isGuard = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }

  // Both guards and admins can access guard routes
  if (req.user.role !== 'guard' && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Guard access required.',
    });
  }

  next();
};

/**
 * isUser Middleware
 * Shorthand for authorize('user')
 */
const isUser = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }

  // Admin can also access user routes
  if (req.user.role !== 'user' && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'User access required.',
    });
  }

  next();
};

module.exports = { authorize, isAdmin, isGuard, isUser };