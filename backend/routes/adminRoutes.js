// ============================================
// ADMIN ROUTES
// ============================================
// Admin-only management endpoints
// Base path: /api/admin

const express = require('express');
const router = express.Router();

// Import controller functions
const {
  getDashboardStats,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  createUser,
  getRevenueReport,
} = require('../controllers/adminController');

// Import middleware
const { protect } = require('../middleware/authMiddleware');
const { isAdmin } = require('../middleware/roleMiddleware');

// ── All admin routes require auth + admin role ──
// Apply both middlewares to all routes in this router
router.use(protect, isAdmin);

// GET /api/admin/stats → Dashboard statistics
router.get('/stats', getDashboardStats);

// GET /api/admin/revenue → Revenue report
router.get('/revenue', getRevenueReport);

// ── User Management ──

// GET /api/admin/users → Get all users
router.get('/users', getAllUsers);

// POST /api/admin/users → Create user (any role)
router.post('/users', createUser);

// GET /api/admin/users/:id → Get single user + bookings
router.get('/users/:id', getUserById);

// PUT /api/admin/users/:id → Update user
router.put('/users/:id', updateUser);

// DELETE /api/admin/users/:id → Deactivate user
router.delete('/users/:id', deleteUser);

module.exports = router;