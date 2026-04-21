// ============================================
// AUTH CONTROLLER
// ============================================
// Handles user registration, login, and profile
// Uses bcrypt for password hashing (done in model)
// Generates JWT tokens for authentication

const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ============================================
// HELPER FUNCTION - Generate JWT Token
// ============================================
/**
 * Generate a JWT token for a user
 * @param {string} userId - MongoDB user ID
 * @param {string} role - User role
 * @returns {string} - Signed JWT token
 */
const generateToken = (userId, role) => {
  return jwt.sign(
    {
      id: userId,   // User ID in payload
      role: role,   // Role in payload for quick access
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRE || '7d', // Token validity
    }
  );
};

// ============================================
// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
// ============================================
const register = async (req, res) => {
  try {
    // ── Step 1: Extract fields from request body ──
    const { name, email, password, role, phone, vehicleNumber } = req.body;

    // ── Step 2: Validate required fields ──
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required',
      });
    }

    // ── Step 3: Validate email format ──
    const emailRegex = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address',
      });
    }

    // ── Step 4: Validate password length ──
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long',
      });
    }

    // ── Step 5: Check if email already exists ──
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Email already registered. Please login instead.',
      });
    }

    // ── Step 6: Validate role (prevent unauthorized admin creation) ──
    // Only allow 'user' and 'guard' roles during public registration
    // Admin accounts should be created directly in DB or via protected route
    const allowedRoles = ['user', 'guard'];
    const userRole = role && allowedRoles.includes(role) ? role : 'user';

    // ── Step 7: Create new user ──
    // Password hashing is done automatically in User model pre-save hook
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password, // Will be hashed by pre-save middleware
      role: userRole,
      phone: phone || null,
      vehicleNumber: vehicleNumber ? vehicleNumber.toUpperCase() : null,
    });

    // ── Step 8: Generate JWT token ──
    const token = generateToken(user._id, user.role);

    // ── Step 9: Update last login ──
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // ── Step 10: Send success response ──
    res.status(201).json({
      success: true,
      message: 'Registration successful!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        vehicleNumber: user.vehicleNumber,
      },
    });

  } catch (error) {
    console.error('Register error:', error.message);

    // Handle duplicate key error from MongoDB
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Email already exists',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error during registration. Please try again.',
    });
  }
};

// ============================================
// @route   POST /api/auth/login
// @desc    Login user and return JWT token
// @access  Public
// ============================================
const login = async (req, res) => {
  try {
    // ── Step 1: Extract credentials ──
    const { email, password } = req.body;

    // ── Step 2: Validate input ──
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // ── Step 3: Find user by email (include password for comparison) ──
    // We use .select('+password') because password has select:false in schema
    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    }).select('+password');

    // ── Step 4: Check if user exists ──
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
        // Intentionally vague to prevent email enumeration attacks
      });
    }

    // ── Step 5: Check if account is active ──
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact admin.',
      });
    }

    // ── Step 6: Compare password using bcrypt ──
    const isPasswordMatch = await user.comparePassword(password);

    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // ── Step 7: Generate JWT token ──
    const token = generateToken(user._id, user.role);

    // ── Step 8: Update last login timestamp ──
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // ── Step 9: Send success response ──
    res.status(200).json({
      success: true,
      message: `Welcome back, ${user.name}!`,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        vehicleNumber: user.vehicleNumber,
        lastLogin: user.lastLogin,
      },
    });

  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error during login. Please try again.',
    });
  }
};

// ============================================
// @route   GET /api/auth/me
// @desc    Get currently logged-in user profile
// @access  Private (all roles)
// ============================================
const getMe = async (req, res) => {
  try {
    // req.user is attached by protect middleware
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        vehicleNumber: user.vehicleNumber,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
      },
    });

  } catch (error) {
    console.error('Get me error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching profile',
    });
  }
};

// ============================================
// @route   PUT /api/auth/updateprofile
// @desc    Update user profile
// @access  Private (all roles)
// ============================================
const updateProfile = async (req, res) => {
  try {
    const { name, phone, vehicleNumber } = req.body;

    // Build update object with only provided fields
    const updateData = {};
    if (name) updateData.name = name.trim();
    if (phone) updateData.phone = phone;
    if (vehicleNumber) updateData.vehicleNumber = vehicleNumber.toUpperCase();

    // Update user - run validators on update
    const user = await User.findByIdAndUpdate(
      req.user.id,
      updateData,
      {
        new: true,          // Return updated document
        runValidators: true, // Run schema validators
      }
    );

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        vehicleNumber: user.vehicleNumber,
      },
    });

  } catch (error) {
    console.error('Update profile error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error updating profile',
    });
  }
};

// ============================================
// @route   PUT /api/auth/changepassword
// @desc    Change user password
// @access  Private (all roles)
// ============================================
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Validate inputs
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters',
      });
    }

    // Fetch user with password
    const user = await User.findById(req.user.id).select('+password');

    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    // Update password (pre-save hook will hash it)
    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully. Please log in again.',
    });

  } catch (error) {
    console.error('Change password error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error changing password',
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
};