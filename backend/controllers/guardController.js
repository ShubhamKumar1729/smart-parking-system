// ============================================
// GUARD CONTROLLER
// ============================================
// Handles check-in and check-out operations
// QR code / Booking ID validation
// Fee calculation on checkout
// Only accessible by guards and admins

const Booking = require('../models/Booking');
const Slot = require('../models/Slot');
const { validateQRData } = require('../utils/generateQR');

// ============================================
// @route   POST /api/guard/validate
// @desc    Validate a booking ID or QR code string
// @access  Private (guard, admin)
// ============================================
const validateBooking = async (req, res) => {
  try {
    const { identifier, type } = req.body;
    // identifier: booking ID string OR raw QR code JSON string
    // type: 'bookingId' or 'qr'

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID or QR code is required',
      });
    }

    let bookingId = identifier;

    // ── If QR type, parse and validate QR data first ──
    if (type === 'qr') {
      const qrValidation = validateQRData(identifier);

      if (!qrValidation.valid) {
        return res.status(400).json({
          success: false,
          message: qrValidation.message || 'Invalid QR code',
        });
      }

      bookingId = qrValidation.bookingId; // Extract booking ID from QR
    }

    // ── Find booking by ID ──
    const booking = await Booking.findOne({ bookingId: bookingId.trim() })
      .populate('slot', 'slotNumber floor section type pricePerHour')
      .populate('user', 'name email phone vehicleNumber');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: `No booking found with ID: ${bookingId}`,
      });
    }

    // ── Return booking with status info ──
    res.status(200).json({
      success: true,
      message: 'Booking found',
      booking: {
        _id: booking._id,
        bookingId: booking.bookingId,
        status: booking.status,
        vehicleNumber: booking.vehicleNumber,
        vehicleType: booking.vehicleType,
        slot: booking.slot,
        user: booking.user,
        scheduledEntry: booking.scheduledEntry,
        scheduledExit: booking.scheduledExit,
        actualEntry: booking.actualEntry,
        actualExit: booking.actualExit,
        pricePerHour: booking.pricePerHour,
        totalFee: booking.totalFee,
        canCheckIn: booking.canCheckIn(),
        canCheckOut: booking.canCheckOut(),
      },
    });

  } catch (error) {
    console.error('Validate booking error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error validating booking',
    });
  }
};

// ============================================
// @route   POST /api/guard/checkin
// @desc    Check in a vehicle (mark booking as active)
// @access  Private (guard, admin)
// ============================================
const checkIn = async (req, res) => {
  try {
    const { bookingId } = req.body;

    // ── Validate input ──
    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID is required for check-in',
      });
    }

    // ── Find booking ──
    const booking = await Booking.findOne({ bookingId: bookingId.trim() })
      .populate('slot', 'slotNumber floor section type pricePerHour status')
      .populate('user', 'name email phone');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: `Booking not found: ${bookingId}`,
      });
    }

    // ── Check if already checked in (prevent duplicate) ──
    if (booking.status === 'active') {
      return res.status(400).json({
        success: false,
        message: `Vehicle already checked in at ${booking.actualEntry?.toLocaleString()}`,
      });
    }

    // ── Check if booking is in valid state for check-in ──
    if (!booking.canCheckIn()) {
      return res.status(400).json({
        success: false,
        message: `Cannot check in. Booking status is '${booking.status}'. Only 'pending' bookings can be checked in.`,
      });
    }

    // ── Perform check-in ──
    const checkInTime = new Date();
    booking.status = 'active';
    booking.actualEntry = checkInTime;
    booking.checkedInBy = req.user.id; // Record which guard checked in
    await booking.save();

    // ── Update slot to occupied ──
    await Slot.findByIdAndUpdate(booking.slot._id, {
      status: 'occupied',
    });

    console.log(
      `✅ Check-in: ${booking.bookingId} by Guard: ${req.user.name} at ${checkInTime}`
    );

    res.status(200).json({
      success: true,
      message: `✅ Vehicle ${booking.vehicleNumber} checked in successfully!`,
      checkIn: {
        bookingId: booking.bookingId,
        vehicleNumber: booking.vehicleNumber,
        slotNumber: booking.slot.slotNumber,
        userName: booking.user.name,
        entryTime: checkInTime,
        guardName: req.user.name,
        status: booking.status,
      },
    });

  } catch (error) {
    console.error('Check-in error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error during check-in',
    });
  }
};

// ============================================
// @route   POST /api/guard/checkout
// @desc    Check out a vehicle - calculate fee
// @access  Private (guard, admin)
// ============================================
const checkOut = async (req, res) => {
  try {
    const { bookingId } = req.body;

    // ── Validate input ──
    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID is required for check-out',
      });
    }

    // ── Find booking ──
    const booking = await Booking.findOne({ bookingId: bookingId.trim() })
      .populate('slot', 'slotNumber floor section type pricePerHour')
      .populate('user', 'name email phone');

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: `Booking not found: ${bookingId}`,
      });
    }

    // ── Check if already checked out (prevent duplicate) ──
    if (booking.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: `Booking already completed. Vehicle checked out at ${booking.actualExit?.toLocaleString()}`,
      });
    }

    // ── Validate booking is in active state ──
    if (!booking.canCheckOut()) {
      return res.status(400).json({
        success: false,
        message: `Cannot check out. Booking status is '${booking.status}'. Vehicle must be checked in first.`,
      });
    }

    // ── Perform check-out ──
    const checkOutTime = new Date();
    booking.actualExit = checkOutTime;
    booking.checkedOutBy = req.user.id;

    // ── Calculate parking fee ──
    const { duration, totalFee } = booking.calculateFee();
    booking.duration = duration;
    booking.totalFee = totalFee;
    booking.status = 'completed';
    booking.isPaid = false; // Mark as unpaid initially (cash payment at gate)

    await booking.save();

    // ── Free up the parking slot ──
    await Slot.findByIdAndUpdate(booking.slot._id, {
      status: 'available',
      currentBooking: null,
    });

    console.log(
      `✅ Check-out: ${booking.bookingId} | Duration: ${duration}h | Fee: ₹${totalFee}`
    );

    res.status(200).json({
      success: true,
      message: `✅ Vehicle ${booking.vehicleNumber} checked out successfully!`,
      checkOut: {
        bookingId: booking.bookingId,
        vehicleNumber: booking.vehicleNumber,
        slotNumber: booking.slot.slotNumber,
        userName: booking.user.name,
        entryTime: booking.actualEntry,
        exitTime: checkOutTime,
        duration: `${duration} hours`,
        pricePerHour: `₹${booking.pricePerHour}`,
        totalFee: `₹${totalFee}`,
        guardName: req.user.name,
        status: booking.status,
      },
    });

  } catch (error) {
    console.error('Check-out error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error during check-out',
    });
  }
};

// ============================================
// @route   GET /api/guard/active
// @desc    Get all currently active (checked-in) vehicles
// @access  Private (guard, admin)
// ============================================
const getActiveVehicles = async (req, res) => {
  try {
    const activeBookings = await Booking.find({ status: 'active' })
      .populate('slot', 'slotNumber floor section type')
      .populate('user', 'name email phone')
      .populate('checkedInBy', 'name')
      .sort({ actualEntry: -1 }); // Most recently checked in first

    // Calculate duration so far for each active vehicle
    const activeWithDuration = activeBookings.map((booking) => {
      const now = new Date();
      const durationMs = now - booking.actualEntry;
      const durationHours = (durationMs / (1000 * 60 * 60)).toFixed(2);
      const estimatedFee = (durationHours * booking.pricePerHour).toFixed(2);

      return {
        _id: booking._id,
        bookingId: booking.bookingId,
        vehicleNumber: booking.vehicleNumber,
        vehicleType: booking.vehicleType,
        slot: booking.slot,
        user: booking.user,
        entryTime: booking.actualEntry,
        durationSoFar: `${durationHours} hrs`,
        estimatedFee: `₹${estimatedFee}`,
        checkedInBy: booking.checkedInBy,
      };
    });

    res.status(200).json({
      success: true,
      count: activeBookings.length,
      activeVehicles: activeWithDuration,
    });

  } catch (error) {
    console.error('Get active vehicles error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching active vehicles',
    });
  }
};

// ============================================
// @route   GET /api/guard/completed
// @desc    Get recently completed bookings
// @access  Private (guard, admin)
// ============================================
const getCompletedBookings = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;

    const completedBookings = await Booking.find({ status: 'completed' })
      .populate('slot', 'slotNumber floor section type')
      .populate('user', 'name email phone')
      .populate('checkedInBy', 'name')
      .populate('checkedOutBy', 'name')
      .sort({ actualExit: -1 }) // Most recently completed first
      .limit(limit);

    res.status(200).json({
      success: true,
      count: completedBookings.length,
      completedBookings,
    });

  } catch (error) {
    console.error('Get completed bookings error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching completed bookings',
    });
  }
};

module.exports = {
  validateBooking,
  checkIn,
  checkOut,
  getActiveVehicles,
  getCompletedBookings,
};