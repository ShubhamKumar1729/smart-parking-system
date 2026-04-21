// ============================================
// BOOKING CONTROLLER
// ============================================
// Handles booking creation, retrieval, cancellation
// Generates QR codes for each booking
// Links users to parking slots

const Booking = require('../models/Booking');
const Slot = require('../models/Slot');
const { generateQRCode } = require('../utils/generateQR');

// ============================================
// @route   POST /api/bookings
// @desc    Create a new booking
// @access  Private (user, admin)
// ============================================
const createBooking = async (req, res) => {
  try {
    const {
      slotId,
      vehicleNumber,
      vehicleType,
      scheduledEntry,
      scheduledExit,
    } = req.body;

    // ── Step 1: Validate required fields ──
    if (!slotId || !vehicleNumber || !scheduledEntry || !scheduledExit) {
      return res.status(400).json({
        success: false,
        message: 'Slot, vehicle number, entry time, and exit time are required',
      });
    }

    // ── Step 2: Validate date logic ──
    const entryDate = new Date(scheduledEntry);
    const exitDate = new Date(scheduledExit);

    if (isNaN(entryDate.getTime()) || isNaN(exitDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for scheduled times',
      });
    }

    if (exitDate <= entryDate) {
      return res.status(400).json({
        success: false,
        message: 'Exit time must be after entry time',
      });
    }

    // ── Step 3: Check if slot exists and is available ──
    const slot = await Slot.findOne({
      _id: slotId,
      isDeleted: false,
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Parking slot not found',
      });
    }

    if (slot.status !== 'available') {
      return res.status(400).json({
        success: false,
        message: `Slot ${slot.slotNumber} is not available (Status: ${slot.status})`,
      });
    }

    // ── Step 4: Check for conflicting bookings for this user ──
    const activeUserBooking = await Booking.findOne({
      user: req.user.id,
      status: { $in: ['pending', 'active'] },
    });

    if (activeUserBooking) {
      return res.status(400).json({
        success: false,
        message: `You already have an active booking (${activeUserBooking.bookingId}). Complete it before creating a new one.`,
      });
    }

    // ── Step 5: Create the booking (bookingId auto-generated in pre-save) ──
    const booking = await Booking.create({
      user: req.user.id,
      slot: slotId,
      vehicleNumber: vehicleNumber.toUpperCase().trim(),
      vehicleType: vehicleType || 'four-wheeler',
      scheduledEntry: entryDate,
      scheduledExit: exitDate,
      pricePerHour: slot.pricePerHour, // Store price at time of booking
      status: 'pending',
    });

    // ── Step 6: Generate QR Code with booking details ──
    const { qrCode, qrData } = await generateQRCode({
      bookingId: booking.bookingId,
      userId: req.user.id.toString(),
      slotNumber: slot.slotNumber,
      vehicleNumber: booking.vehicleNumber,
    });

    // ── Step 7: Save QR code to booking ──
    booking.qrCode = qrCode;
    booking.qrData = qrData;
    await booking.save();

    // ── Step 8: Update slot status to reserved ──
    slot.status = 'reserved';
    slot.currentBooking = booking._id;
    await slot.save();

    // ── Step 9: Return booking with slot details ──
    const populatedBooking = await Booking.findById(booking._id)
      .populate('slot', 'slotNumber floor section type pricePerHour features')
      .populate('user', 'name email phone');

    res.status(201).json({
      success: true,
      message: 'Booking created successfully! Your QR code is ready.',
      booking: populatedBooking,
    });

  } catch (error) {
    console.error('Create booking error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error creating booking. Please try again.',
    });
  }
};

// ============================================
// @route   GET /api/bookings/my
// @desc    Get logged-in user's bookings
// @access  Private (user)
// ============================================
const getMyBookings = async (req, res) => {
  try {
    // Extract pagination and filter params
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const status = req.query.status;
    const skip = (page - 1) * limit;

    // Build filter
    const filter = { user: req.user.id };
    if (status) filter.status = status;

    // Fetch user's bookings with pagination
    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate('slot', 'slotNumber floor section type pricePerHour features')
        .sort({ createdAt: -1 }) // Newest first
        .skip(skip)
        .limit(limit),
      Booking.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: bookings.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      bookings,
    });

  } catch (error) {
    console.error('Get my bookings error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching bookings',
    });
  }
};

// ============================================
// @route   GET /api/bookings/:id
// @desc    Get single booking by ID
// @access  Private (owner or admin)
// ============================================
const getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      // Allow access by bookingId (BK-2024-00001) or MongoDB _id
      $or: [
        { _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null },
        { bookingId: req.params.id },
      ],
    })
      .populate('slot', 'slotNumber floor section type pricePerHour features')
      .populate('user', 'name email phone vehicleNumber')
      .populate('checkedInBy', 'name email')
      .populate('checkedOutBy', 'name email');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // ── Authorization check ──
    // Users can only view their own bookings
    // Admins and guards can view all
    if (
      req.user.role === 'user' &&
      booking.user._id.toString() !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this booking',
      });
    }

    res.status(200).json({
      success: true,
      booking,
    });

  } catch (error) {
    console.error('Get booking by ID error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching booking',
    });
  }
};

// ============================================
// @route   GET /api/bookings
// @desc    Get all bookings (admin view)
// @access  Private (admin only)
// ============================================
const getAllBookings = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const status = req.query.status;
    const skip = (page - 1) * limit;

    const filter = {};
    if (status) filter.status = status;

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate('slot', 'slotNumber floor section type')
        .populate('user', 'name email phone')
        .populate('checkedInBy', 'name')
        .populate('checkedOutBy', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Booking.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: bookings.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      bookings,
    });

  } catch (error) {
    console.error('Get all bookings error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching all bookings',
    });
  }
};

// ============================================
// @route   PUT /api/bookings/:id/cancel
// @desc    Cancel a booking
// @access  Private (owner or admin)
// ============================================
const cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      $or: [
        { _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null },
        { bookingId: req.params.id },
      ],
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // ── Authorization check ──
    if (
      req.user.role === 'user' &&
      booking.user.toString() !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this booking',
      });
    }

    // ── Can only cancel pending bookings ──
    if (booking.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a ${booking.status} booking`,
      });
    }

    // ── Update booking status ──
    booking.status = 'cancelled';
    await booking.save();

    // ── Free up the slot ──
    await Slot.findByIdAndUpdate(booking.slot, {
      status: 'available',
      currentBooking: null,
    });

    res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully',
      booking,
    });

  } catch (error) {
    console.error('Cancel booking error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error cancelling booking',
    });
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
  getAllBookings,
  cancelBooking,
};