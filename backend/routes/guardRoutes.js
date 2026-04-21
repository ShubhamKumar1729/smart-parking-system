// ============================================
// GUARD ROUTES
// ============================================
// Guard operations: check-in, check-out, validation
// Base path: /api/guard

const express = require('express');
const router = express.Router();

// Import controller functions
const {
  validateBooking,
  checkIn,
  checkOut,
  getActiveVehicles,
  getCompletedBookings,
} = require('../controllers/guardController');

// Import middleware
const { protect } = require('../middleware/authMiddleware');
const { isGuard } = require('../middleware/roleMiddleware');

// ── All guard routes require auth + guard/admin role ──

// POST /api/guard/validate → Validate booking ID or QR code
router.post('/validate', protect, isGuard, validateBooking);

// POST /api/guard/checkin → Check in vehicle
router.post('/checkin', protect, isGuard, checkIn);

// POST /api/guard/checkout → Check out vehicle + calculate fee
router.post('/checkout', protect, isGuard, checkOut);

// GET /api/guard/active → Get all active (parked) vehicles
router.get('/active', protect, isGuard, getActiveVehicles);

// GET /api/guard/completed → Get recently completed bookings
router.get('/completed', protect, isGuard, getCompletedBookings);

module.exports = router;