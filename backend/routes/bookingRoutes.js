// ============================================
// BOOKING ROUTES
// ============================================
// Booking management endpoints
// Base path: /api/bookings

const express = require('express');
const router = express.Router();

// Import controller functions
const {
  createBooking,
  getMyBookings,
  getBookingById,
  getAllBookings,
  cancelBooking,
} = require('../controllers/bookingController');

// Import middleware
const { protect } = require('../middleware/authMiddleware');
const { isAdmin, authorize } = require('../middleware/roleMiddleware');

// ── User routes (authenticated) ──

// POST /api/bookings → Create a new booking
router.post('/', protect, authorize('user', 'admin'), createBooking);

// GET /api/bookings/my → Get logged-in user's bookings
router.get('/my', protect, getMyBookings);

// PUT /api/bookings/:id/cancel → Cancel a booking
router.put('/:id/cancel', protect, cancelBooking);

// GET /api/bookings/:id → Get single booking (owner or admin)
router.get('/:id', protect, getBookingById);

// ── Admin-only routes ──

// GET /api/bookings → Get all bookings (admin)
router.get('/', protect, isAdmin, getAllBookings);

module.exports = router;