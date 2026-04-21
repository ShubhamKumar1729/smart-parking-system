// ============================================
// BOOKING MODEL
// ============================================
// Defines the schema for parking bookings
// Links users to parking slots with time and fee tracking
// Includes QR code data for entry/exit verification

const mongoose = require('mongoose');

/**
 * Booking Schema
 * - bookingId: Unique human-readable booking identifier
 * - user: Reference to the user who made the booking
 * - slot: Reference to the parking slot booked
 * - vehicleNumber: Vehicle being parked
 * - vehicleType: Type of vehicle
 * - status: Current booking status
 * - qrCode: Base64 encoded QR code image
 * - qrData: Data encoded in the QR code
 * - scheduledEntry: When user plans to arrive
 * - scheduledExit: When user plans to leave
 * - actualEntry: Actual entry time (set by guard)
 * - actualExit: Actual exit time (set by guard)
 * - duration: Calculated parking duration in hours
 * - totalFee: Calculated parking fee
 * - checkedInBy: Guard who checked in the vehicle
 * - checkedOutBy: Guard who checked out the vehicle
 */
const bookingSchema = new mongoose.Schema(
  {
    // Human-readable unique booking ID (e.g., BK-2024-00001)
    bookingId: {
      type: String,
      unique: true,
      // Will be auto-generated in pre-save hook
    },

    // Reference to the user who made this booking
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
    },

    // Reference to the parking slot
    slot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Slot',
      required: [true, 'Slot reference is required'],
    },

    // Vehicle number plate
    vehicleNumber: {
      type: String,
      required: [true, 'Vehicle number is required'],
      trim: true,
      uppercase: true,
    },

    // Type of vehicle being parked
    vehicleType: {
      type: String,
      enum: {
        values: ['two-wheeler', 'four-wheeler', 'heavy-vehicle', 'ev'],
        message: 'Invalid vehicle type',
      },
      default: 'four-wheeler',
    },

    // Current status of the booking
    status: {
      type: String,
      enum: {
        values: ['pending', 'active', 'completed', 'cancelled'],
        message: 'Status must be pending, active, completed, or cancelled',
      },
      default: 'pending',
      // pending   → Booking made, vehicle not yet arrived
      // active    → Vehicle checked in (currently parked)
      // completed → Vehicle checked out (booking finished)
      // cancelled → Booking cancelled before check-in
    },

    // QR code as Base64 encoded data URL (for display in frontend)
    qrCode: {
      type: String,
      default: null,
    },

    // Raw data stored in QR code (JSON stringified)
    qrData: {
      type: String,
      default: null,
    },

    // ============================================
    // TIME TRACKING
    // ============================================

    // When user scheduled to arrive (from booking form)
    scheduledEntry: {
      type: Date,
      required: [true, 'Scheduled entry time is required'],
    },

    // When user scheduled to leave (from booking form)
    scheduledExit: {
      type: Date,
      required: [true, 'Scheduled exit time is required'],
    },

    // Actual check-in time (set by guard at entry)
    actualEntry: {
      type: Date,
      default: null,
    },

    // Actual check-out time (set by guard at exit)
    actualExit: {
      type: Date,
      default: null,
    },

    // ============================================
    // FEE CALCULATION
    // ============================================

    // Duration in hours (calculated on checkout)
    duration: {
      type: Number,
      default: 0, // in hours
      min: 0,
    },

    // Price per hour at time of booking
    pricePerHour: {
      type: Number,
      default: 0,
    },

    // Total fee calculated on checkout
    totalFee: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Whether fee has been paid
    isPaid: {
      type: Boolean,
      default: false,
    },

    // ============================================
    // GUARD TRACKING
    // ============================================

    // Guard who performed check-in
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Guard who performed check-out
    checkedOutBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Additional notes (guard can add remarks)
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
  },
  {
    // Auto timestamps
    timestamps: true,
    versionKey: false,
  }
);

// ============================================
// PRE-SAVE MIDDLEWARE - Generate Booking ID
// ============================================
/**
 * Auto-generate a unique booking ID before first save
 * Format: BK-YYYY-XXXXX (e.g., BK-2024-00042)
 * Only generates if bookingId doesn't already exist
 */
bookingSchema.pre('save', async function (next) {
  // Only generate ID for new documents
  if (!this.isNew) {
    return next();
  }

  try {
    // Get current year
    const year = new Date().getFullYear();

    // Count existing bookings to generate sequential number
    const count = await mongoose.model('Booking').countDocuments();

    // Format: BK-2024-00001, BK-2024-00002, etc.
    this.bookingId = `BK-${year}-${String(count + 1).padStart(5, '0')}`;

    next();
  } catch (error) {
    next(error);
  }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Calculate parking fee based on actual duration
 * Called during check-out process
 * @returns {Object} - duration in hours and total fee
 */
bookingSchema.methods.calculateFee = function () {
  // Ensure both entry and exit times exist
  if (!this.actualEntry || !this.actualExit) {
    throw new Error('Entry and exit times are required to calculate fee');
  }

  // Calculate duration in milliseconds
  const durationMs = this.actualExit - this.actualEntry;

  // Convert to hours (minimum 1 hour charge)
  const durationHours = Math.max(durationMs / (1000 * 60 * 60), 1);

  // Round up to nearest 0.5 hour
  const roundedDuration = Math.ceil(durationHours * 2) / 2;

  // Calculate total fee
  const fee = roundedDuration * this.pricePerHour;

  return {
    duration: roundedDuration,
    totalFee: Math.round(fee * 100) / 100, // Round to 2 decimal places
  };
};

/**
 * Check if booking can be checked in
 * @returns {boolean}
 */
bookingSchema.methods.canCheckIn = function () {
  return this.status === 'pending';
};

/**
 * Check if booking can be checked out
 * @returns {boolean}
 */
bookingSchema.methods.canCheckOut = function () {
  return this.status === 'active';
};

// ============================================
// STATIC METHODS
// ============================================

/**
 * Get booking statistics for admin dashboard
 * @returns {Object} - Stats object with counts and revenue
 */
bookingSchema.statics.getStats = async function () {
  const [statusStats, revenueStats] = await Promise.all([
    // Get count by status
    this.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
    // Get total revenue from completed bookings
    this.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$totalFee' },
          avgFee: { $avg: '$totalFee' },
        },
      },
    ]),
  ]);

  // Format status stats
  const stats = {
    pending: 0,
    active: 0,
    completed: 0,
    cancelled: 0,
    total: 0,
    totalRevenue: 0,
    avgFee: 0,
  };

  statusStats.forEach((s) => {
    stats[s._id] = s.count;
    stats.total += s.count;
  });

  // Add revenue stats if available
  if (revenueStats.length > 0) {
    stats.totalRevenue = Math.round(revenueStats[0].totalRevenue * 100) / 100;
    stats.avgFee = Math.round(revenueStats[0].avgFee * 100) / 100;
  }

  return stats;
};

// ============================================
// INDEXES
// ============================================
bookingSchema.index({ bookingId: 1 });          // Fast lookup by booking ID
bookingSchema.index({ user: 1 });               // Fast lookup by user
bookingSchema.index({ slot: 1 });               // Fast lookup by slot
bookingSchema.index({ status: 1 });             // Fast filter by status
bookingSchema.index({ createdAt: -1 });         // Latest bookings first

// Create and export the Booking model
const Booking = mongoose.model('Booking', bookingSchema);

module.exports = Booking;