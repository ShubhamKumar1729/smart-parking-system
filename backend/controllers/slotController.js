// ============================================
// SLOT CONTROLLER
// ============================================
// Handles all parking slot CRUD operations
// Admin-only operations for slot management
// Includes auto-assign best slot logic

const Slot = require('../models/Slot');
const Booking = require('../models/Booking');

// ============================================
// @route   GET /api/slots
// @desc    Get all parking slots
// @access  Private (all roles)
// ============================================
const getAllSlots = async (req, res) => {
  try {
    // Extract query parameters for filtering
    const { status, type, floor, section } = req.query;

    // Build dynamic filter object
    const filter = { isDeleted: false }; // Always exclude deleted slots

    if (status) filter.status = status;
    if (type) filter.type = type;
    if (floor) filter.floor = floor;
    if (section) filter.section = section.toUpperCase();

    // Fetch slots with optional population of currentBooking
    const slots = await Slot.find(filter)
      .populate({
        path: 'currentBooking',
        select: 'bookingId vehicleNumber status actualEntry user',
        populate: {
          path: 'user',
          select: 'name phone',
        },
      })
      .sort({ slotNumber: 1 }); // Sort alphabetically by slot number

    // Get summary statistics
    const stats = await Slot.getStats();

    res.status(200).json({
      success: true,
      count: slots.length,
      stats,
      slots,
    });

  } catch (error) {
    console.error('Get all slots error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching slots',
    });
  }
};

// ============================================
// @route   GET /api/slots/available
// @desc    Get only available slots
// @access  Private (user, admin)
// ============================================
const getAvailableSlots = async (req, res) => {
  try {
    const { type } = req.query;

    // Build filter for available slots
    const filter = {
      status: 'available',
      isDeleted: false,
    };

    // Filter by vehicle type if provided
    if (type) filter.type = type;

    const slots = await Slot.find(filter)
      .select('slotNumber floor section type pricePerHour features')
      .sort({ pricePerHour: 1, slotNumber: 1 }); // Cheapest first

    res.status(200).json({
      success: true,
      count: slots.length,
      slots,
    });

  } catch (error) {
    console.error('Get available slots error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching available slots',
    });
  }
};

// ============================================
// @route   GET /api/slots/:id
// @desc    Get single slot by ID
// @access  Private (all roles)
// ============================================
const getSlotById = async (req, res) => {
  try {
    const slot = await Slot.findOne({
      _id: req.params.id,
      isDeleted: false,
    }).populate({
      path: 'currentBooking',
      select: 'bookingId vehicleNumber status actualEntry user',
      populate: { path: 'user', select: 'name phone email' },
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Slot not found',
      });
    }

    res.status(200).json({
      success: true,
      slot,
    });

  } catch (error) {
    console.error('Get slot by ID error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching slot',
    });
  }
};

// ============================================
// @route   POST /api/slots
// @desc    Create a new parking slot
// @access  Private (admin only)
// ============================================
const createSlot = async (req, res) => {
  try {
    const {
      slotNumber,
      floor,
      section,
      type,
      pricePerHour,
      features,
      description,
    } = req.body;

    // ── Validate required fields ──
    if (!slotNumber) {
      return res.status(400).json({
        success: false,
        message: 'Slot number is required',
      });
    }

    // ── Check for duplicate slot number ──
    const existingSlot = await Slot.findOne({
      slotNumber: slotNumber.toUpperCase(),
    });

    if (existingSlot) {
      return res.status(400).json({
        success: false,
        message: `Slot ${slotNumber.toUpperCase()} already exists`,
      });
    }

    // ── Create new slot ──
    const slot = await Slot.create({
      slotNumber: slotNumber.toUpperCase(),
      floor: floor || 'Ground',
      section: section ? section.toUpperCase() : 'A',
      type: type || 'four-wheeler',
      pricePerHour: pricePerHour || 50,
      features: features || {},
      description: description || '',
    });

    res.status(201).json({
      success: true,
      message: `Slot ${slot.slotNumber} created successfully`,
      slot,
    });

  } catch (error) {
    console.error('Create slot error:', error.message);

    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Slot number already exists',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error creating slot',
    });
  }
};

// ============================================
// @route   PUT /api/slots/:id
// @desc    Update a parking slot
// @access  Private (admin only)
// ============================================
const updateSlot = async (req, res) => {
  try {
    const {
      floor,
      section,
      type,
      status,
      pricePerHour,
      features,
      description,
    } = req.body;

    // ── Check slot exists ──
    const slot = await Slot.findOne({
      _id: req.params.id,
      isDeleted: false,
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Slot not found',
      });
    }

    // ── Prevent status change if slot is occupied ──
    if (status === 'available' && slot.status === 'occupied') {
      return res.status(400).json({
        success: false,
        message: 'Cannot manually set an occupied slot to available. Complete the booking first.',
      });
    }

    // ── Build update object ──
    const updateData = {};
    if (floor) updateData.floor = floor;
    if (section) updateData.section = section.toUpperCase();
    if (type) updateData.type = type;
    if (status) updateData.status = status;
    if (pricePerHour !== undefined) updateData.pricePerHour = pricePerHour;
    if (features) updateData.features = { ...slot.features, ...features };
    if (description !== undefined) updateData.description = description;

    // ── Update slot ──
    const updatedSlot = await Slot.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: `Slot ${updatedSlot.slotNumber} updated successfully`,
      slot: updatedSlot,
    });

  } catch (error) {
    console.error('Update slot error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error updating slot',
    });
  }
};

// ============================================
// @route   DELETE /api/slots/:id
// @desc    Delete (soft delete) a parking slot
// @access  Private (admin only)
// ============================================
const deleteSlot = async (req, res) => {
  try {
    const slot = await Slot.findOne({
      _id: req.params.id,
      isDeleted: false,
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Slot not found',
      });
    }

    // ── Prevent deletion of occupied slots ──
    if (slot.status === 'occupied') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete an occupied slot. Complete or cancel the booking first.',
      });
    }

    // ── Soft delete (mark as deleted, don't remove from DB) ──
    slot.isDeleted = true;
    slot.status = 'maintenance'; // Change status before hiding
    await slot.save();

    res.status(200).json({
      success: true,
      message: `Slot ${slot.slotNumber} deleted successfully`,
    });

  } catch (error) {
    console.error('Delete slot error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error deleting slot',
    });
  }
};

// ============================================
// @route   GET /api/slots/auto-assign
// @desc    Get best available slot (auto-assign)
// @access  Private (user)
// ============================================
const autoAssignSlot = async (req, res) => {
  try {
    const { vehicleType } = req.query;

    // Use static method from Slot model
    const bestSlot = await Slot.findBestSlot(vehicleType || 'four-wheeler');

    if (!bestSlot) {
      return res.status(404).json({
        success: false,
        message: 'No available slots at the moment. Please try again later.',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Best slot found!',
      slot: bestSlot,
    });

  } catch (error) {
    console.error('Auto assign slot error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error finding available slot',
    });
  }
};

module.exports = {
  getAllSlots,
  getAvailableSlots,
  getSlotById,
  createSlot,
  updateSlot,
  deleteSlot,
  autoAssignSlot,
};