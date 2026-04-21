// ============================================
// PARKING SLOT MODEL
// ============================================
// Defines the schema for parking slots in the system
// Each slot has a unique identifier, type, floor, and status

const mongoose = require('mongoose');

/**
 * Slot Schema
 * - slotNumber: Unique identifier like A1, B2, C3
 * - floor: Which floor/level the slot is on
 * - type: Type of vehicle the slot accommodates
 * - status: Current availability status
 * - pricePerHour: Cost per hour for this slot type
 * - features: Additional features like covered, EV charging etc.
 * - currentBooking: Reference to active booking (if any)
 */
const slotSchema = new mongoose.Schema(
  {
    // Unique slot identifier (e.g., A-01, B-12)
    slotNumber: {
      type: String,
      required: [true, 'Slot number is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },

    // Floor or level where slot is located
    floor: {
      type: String,
      required: [true, 'Floor is required'],
      trim: true,
      default: 'Ground',
    },

    // Section/Zone of the parking (e.g., A, B, C)
    section: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'A',
    },

    // Type of vehicle this slot supports
    type: {
      type: String,
      enum: {
        values: ['two-wheeler', 'four-wheeler', 'heavy-vehicle', 'ev'],
        message: 'Type must be two-wheeler, four-wheeler, heavy-vehicle, or ev',
      },
      default: 'four-wheeler',
    },

    // Current status of the slot
    status: {
      type: String,
      enum: {
        values: ['available', 'occupied', 'reserved', 'maintenance'],
        message: 'Status must be available, occupied, reserved, or maintenance',
      },
      default: 'available',
    },

    // Price per hour for this slot (can vary by type)
    pricePerHour: {
      type: Number,
      required: [true, 'Price per hour is required'],
      min: [0, 'Price cannot be negative'],
      default: 50,
    },

    // Additional features of the slot
    features: {
      isCovered: {
        type: Boolean,
        default: false, // Covered/shaded parking
      },
      hasEVCharging: {
        type: Boolean,
        default: false, // Electric vehicle charging point
      },
      isHandicapped: {
        type: Boolean,
        default: false, // Accessible parking space
      },
    },

    // Reference to current active booking (null if available)
    currentBooking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },

    // Description or additional notes about the slot
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description cannot exceed 200 characters'],
      default: '',
    },

    // Soft delete flag
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    // Auto-manage createdAt and updatedAt
    timestamps: true,
    versionKey: false,
  }
);

// ============================================
// VIRTUAL FIELDS
// ============================================

/**
 * Virtual field to check if slot is available
 * Not stored in DB, computed on the fly
 */
slotSchema.virtual('isAvailable').get(function () {
  return this.status === 'available';
});

// ============================================
// STATIC METHODS
// ============================================

/**
 * Find the best available slot for auto-assignment
 * Priority: available → type match → lowest slot number
 * @param {string} vehicleType - Type of vehicle to find slot for
 * @returns {Object|null} - Best available slot or null
 */
slotSchema.statics.findBestSlot = async function (vehicleType) {
  try {
    // First try to find a matching type slot
    let slot = await this.findOne({
      status: 'available',
      type: vehicleType,
      isDeleted: false,
    }).sort({ slotNumber: 1 }); // Sort by slot number (A1 before B2)

    // If no type-specific slot found, find any available slot
    if (!slot) {
      slot = await this.findOne({
        status: 'available',
        isDeleted: false,
      }).sort({ slotNumber: 1 });
    }

    return slot;
  } catch (error) {
    throw new Error(`Error finding best slot: ${error.message}`);
  }
};

/**
 * Get slot statistics (count by status)
 * @returns {Object} - Stats with counts for each status
 */
slotSchema.statics.getStats = async function () {
  const stats = await this.aggregate([
    { $match: { isDeleted: false } }, // Exclude deleted slots
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
      },
    },
  ]);

  // Format stats into a readable object
  const result = {
    available: 0,
    occupied: 0,
    reserved: 0,
    maintenance: 0,
    total: 0,
  };

  stats.forEach((stat) => {
    result[stat._id] = stat.count;
    result.total += stat.count;
  });

  return result;
};

// ============================================
// INDEXES
// ============================================
slotSchema.index({ status: 1 });          // Fast filter by status
slotSchema.index({ type: 1 });            // Fast filter by type
slotSchema.index({ slotNumber: 1 });      // Fast lookup by slot number
slotSchema.index({ floor: 1, section: 1 }); // Fast filter by location

// Create and export the Slot model
const Slot = mongoose.model('Slot', slotSchema);

module.exports = Slot;