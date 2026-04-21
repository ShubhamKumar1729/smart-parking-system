// ============================================
// SLOT ROUTES
// ============================================
// Parking slot management endpoints
// Base path: /api/slots

const express = require('express');
const router = express.Router();

// Import controller functions
const {
  getAllSlots,
  getAvailableSlots,
  getSlotById,
  createSlot,
  updateSlot,
  deleteSlot,
  autoAssignSlot,
} = require('../controllers/slotController');

// Import middleware
const { protect } = require('../middleware/authMiddleware');
const { isAdmin } = require('../middleware/roleMiddleware');

// ── All routes require authentication ──

// GET /api/slots/available → Get available slots (users + admin)
router.get('/available', protect, getAvailableSlots);

// GET /api/slots/auto-assign → Auto-assign best slot
router.get('/auto-assign', protect, autoAssignSlot);

// GET /api/slots → Get all slots with filters
router.get('/', protect, getAllSlots);

// GET /api/slots/:id → Get single slot
router.get('/:id', protect, getSlotById);

// ── Admin-only Routes ──

// POST /api/slots → Create new slot
router.post('/', protect, isAdmin, createSlot);

// PUT /api/slots/:id → Update slot
router.put('/:id', protect, isAdmin, updateSlot);

// DELETE /api/slots/:id → Soft delete slot
router.delete('/:id', protect, isAdmin, deleteSlot);

module.exports = router;