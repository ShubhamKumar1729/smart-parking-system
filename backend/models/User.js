// ============================================
// USER MODEL
// ============================================
// Defines the schema for all users in the system
// Roles: 'admin', 'user', 'guard'
// Includes password hashing before save

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

/**
 * User Schema
 * - name: Full name of the user
 * - email: Unique email address (used for login)
 * - password: Hashed password (never stored as plain text)
 * - role: Determines dashboard access (admin/user/guard)
 * - phone: Optional contact number
 * - isActive: Soft delete / account status flag
 * - createdAt/updatedAt: Auto-managed timestamps
 */
const userSchema = new mongoose.Schema(
  {
    // Full name of the user
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [50, 'Name cannot exceed 50 characters'],
    },

    // Email address - must be unique across all users
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      // Basic email format validation using regex
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email address',
      ],
    },

    // Password - will be hashed before storing
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      // Never return password in queries by default
      select: false,
    },

    // User role - determines what they can access
    role: {
      type: String,
      enum: {
        values: ['admin', 'user', 'guard'],
        message: 'Role must be either admin, user, or guard',
      },
      default: 'user', // Default role is regular user
    },

    // Optional phone number
    phone: {
      type: String,
      trim: true,
      match: [/^[0-9]{10,15}$/, 'Please provide a valid phone number'],
      default: null,
    },

    // Vehicle number (useful for users)
    vehicleNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    // Account status - allows soft disabling without deletion
    isActive: {
      type: Boolean,
      default: true,
    },

    // Track last login time
    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    // Automatically add createdAt and updatedAt fields
    timestamps: true,
    // Remove __v field from JSON output
    versionKey: false,
  }
);

// ============================================
// PRE-SAVE MIDDLEWARE - Hash Password
// ============================================
/**
 * Before saving a user document, check if password was modified
 * If yes, hash it using bcrypt before storing
 * This ensures passwords are NEVER stored as plain text
 */
userSchema.pre('save', async function (next) {
  // Only hash password if it has been modified (or is new)
  if (!this.isModified('password')) {
    return next(); // Skip hashing if password unchanged
  }

  try {
    // Generate salt with rounds from environment variable
    const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_SALT) || 10);

    // Hash the password with generated salt
    this.password = await bcrypt.hash(this.password, salt);

    next(); // Proceed to save
  } catch (error) {
    next(error); // Pass error to Express error handler
  }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Compare entered password with stored hashed password
 * Used during login to verify credentials
 * @param {string} enteredPassword - Plain text password from login form
 * @returns {boolean} - true if passwords match, false otherwise
 */
userSchema.methods.comparePassword = async function (enteredPassword) {
  // bcrypt.compare handles the hashing comparison securely
  return await bcrypt.compare(enteredPassword, this.password);
};

/**
 * Return user object without sensitive fields
 * Safe to send to frontend
 */
userSchema.methods.toSafeObject = function () {
  const userObject = this.toObject();
  delete userObject.password; // Remove password from output
  return userObject;
};

// ============================================
// INDEXES for better query performance
// ============================================
userSchema.index({ email: 1 }); // Fast lookup by email
userSchema.index({ role: 1 });  // Fast filtering by role

// Create and export the User model
const User = mongoose.model('User', userSchema);

module.exports = User;