// ============================================
// AUTH ROUTES
// ============================================
// All authentication-related endpoints
// Base path: /api/auth

const express = require('express');
const router = express.Router();

// Import controller functions
const {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
} = require('../controllers/authController');

// Import middleware
const { protect } = require('../middleware/authMiddleware');

// ── Public Routes (No authentication required) ──

// POST /api/auth/register → Register new user
router.post('/register', register);

// POST /api/auth/login → Login (all roles)
router.post('/login', login);

// ── Protected Routes (JWT required) ──

// GET /api/auth/me → Get current user profile
router.get('/me', protect, getMe);

// PUT /api/auth/updateprofile → Update name, phone, vehicle
router.put('/updateprofile', protect, updateProfile);

// PUT /api/auth/changepassword → Change password
router.put('/changepassword', protect, changePassword);

module.exports = router;