// ============================================
// ADMIN CONTROLLER
// ============================================
// Handles admin-specific operations
// Dashboard statistics, user management
// Revenue analytics, system overview

const User = require('../models/User');
const Slot = require('../models/Slot');
const Booking = require('../models/Booking');

// ============================================
// @route   GET /api/admin/stats
// @desc    Get complete dashboard statistics
// @access  Private (admin only)
// ============================================
const getDashboardStats = async (req, res) => {
  try {
    // ── Fetch all stats in parallel for performance ──
    const [bookingStats, slotStats, userCount, guardCount, recentBookings] =
      await Promise.all([
        // Booking statistics (counts + revenue)
        Booking.getStats(),

        // Slot statistics (available vs occupied)
        Slot.getStats(),

        // Total user count (role: user)
        User.countDocuments({ role: 'user', isActive: true }),

        // Total guard count
        User.countDocuments({ role: 'guard', isActive: true }),

        // Latest 5 bookings for recent activity
        Booking.find()
          .populate('user', 'name email')
          .populate('slot', 'slotNumber')
          .sort({ createdAt: -1 })
          .limit(5),
      ]);

    // ── Calculate today's revenue ──
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0); // Start of today

    const todayRevenue = await Booking.aggregate([
      {
        $match: {
          status: 'completed',
          actualExit: { $gte: todayStart }, // Completed today
        },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$totalFee' },
          count: { $sum: 1 },
        },
      },
    ]);

    // ── Calculate this month's revenue ──
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0); // Start of this month

    const monthRevenue = await Booking.aggregate([
      {
        $match: {
          status: 'completed',
          actualExit: { $gte: monthStart },
        },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$totalFee' },
          count: { $sum: 1 },
        },
      },
    ]);

    // ── Revenue by day (last 7 days) for chart ──
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const dailyRevenue = await Booking.aggregate([
      {
        $match: {
          status: 'completed',
          actualExit: { $gte: sevenDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$actualExit' },
          },
          revenue: { $sum: '$totalFee' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } }, // Ascending date order
    ]);

    // ── Compose full stats response ──
    res.status(200).json({
      success: true,
      stats: {
        // Overview cards
        overview: {
          totalUsers: userCount,
          totalGuards: guardCount,
          totalSlots: slotStats.total,
          availableSlots: slotStats.available,
          occupiedSlots: slotStats.occupied,
          maintenanceSlots: slotStats.maintenance,
        },

        // Booking breakdown
        bookings: {
          total: bookingStats.total,
          pending: bookingStats.pending,
          active: bookingStats.active,
          completed: bookingStats.completed,
          cancelled: bookingStats.cancelled,
        },

        // Revenue data
        revenue: {
          total: bookingStats.totalRevenue,
          today: todayRevenue[0]?.revenue || 0,
          todayCount: todayRevenue[0]?.count || 0,
          thisMonth: monthRevenue[0]?.revenue || 0,
          thisMonthCount: monthRevenue[0]?.count || 0,
          avgPerBooking: bookingStats.avgFee,
        },

        // Chart data for admin dashboard
        dailyRevenue,

        // Recent activity
        recentBookings,
      },
    });

  } catch (error) {
    console.error('Get dashboard stats error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard statistics',
    });
  }
};

// ============================================
// @route   GET /api/admin/users
// @desc    Get all users (with pagination)
// @access  Private (admin only)
// ============================================
const getAllUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const role = req.query.role;
    const search = req.query.search;
    const skip = (page - 1) * limit;

    // Build filter
    const filter = {};
    if (role) filter.role = role;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: users.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      users,
    });

  } catch (error) {
    console.error('Get all users error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching users',
    });
  }
};

// ============================================
// @route   GET /api/admin/users/:id
// @desc    Get single user with their bookings
// @access  Private (admin only)
// ============================================
const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Get user's booking history
    const bookings = await Booking.find({ user: req.params.id })
      .populate('slot', 'slotNumber floor type')
      .sort({ createdAt: -1 })
      .limit(10);

    res.status(200).json({
      success: true,
      user,
      recentBookings: bookings,
    });

  } catch (error) {
    console.error('Get user by ID error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching user',
    });
  }
};

// ============================================
// @route   PUT /api/admin/users/:id
// @desc    Update user (activate/deactivate/change role)
// @access  Private (admin only)
// ============================================
const updateUser = async (req, res) => {
  try {
    const { isActive, role, name, phone } = req.body;

    // Prevent admin from modifying their own role
    if (req.params.id === req.user.id && role && role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Admins cannot change their own role',
      });
    }

    // Build update object
    const updateData = {};
    if (isActive !== undefined) updateData.isActive = isActive;
    if (role) updateData.role = role;
    if (name) updateData.name = name;
    if (phone) updateData.phone = phone;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      user,
    });

  } catch (error) {
    console.error('Update user error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error updating user',
    });
  }
};

// ============================================
// @route   DELETE /api/admin/users/:id
// @desc    Delete (deactivate) a user
// @access  Private (admin only)
// ============================================
const deleteUser = async (req, res) => {
  try {
    // Prevent admin from deleting themselves
    if (req.params.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Admins cannot delete their own account',
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Soft deactivate instead of hard delete
    user.isActive = false;
    await user.save();

    res.status(200).json({
      success: true,
      message: `User ${user.name} has been deactivated`,
    });

  } catch (error) {
    console.error('Delete user error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error deleting user',
    });
  }
};

// ============================================
// @route   POST /api/admin/users
// @desc    Create a new user (including admin/guard)
// @access  Private (admin only)
// ============================================
const createUser = async (req, res) => {
  try {
    const { name, email, password, role, phone, vehicleNumber } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required',
      });
    }

    // Check duplicate email
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(400).json({
        success: false,
        message: 'Email already registered',
      });
    }

    // Admin can create any role including other admins
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: role || 'user',
      phone: phone || null,
      vehicleNumber: vehicleNumber?.toUpperCase() || null,
    });

    res.status(201).json({
      success: true,
      message: `${role || 'User'} account created successfully`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

  } catch (error) {
    console.error('Admin create user error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error creating user',
    });
  }
};

// ============================================
// @route   GET /api/admin/revenue
// @desc    Get detailed revenue report
// @access  Private (admin only)
// ============================================
const getRevenueReport = async (req, res) => {
  try {
    const { period } = req.query; // 'daily', 'weekly', 'monthly'

    let groupFormat = '%Y-%m-%d'; // Default: daily
    if (period === 'weekly') groupFormat = '%Y-W%V';
    if (period === 'monthly') groupFormat = '%Y-%m';

    const revenueData = await Booking.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: {
            $dateToString: { format: groupFormat, date: '$actualExit' },
          },
          revenue: { $sum: '$totalFee' },
          bookings: { $sum: 1 },
          avgFee: { $avg: '$totalFee' },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 30 },
    ]);

    res.status(200).json({
      success: true,
      period: period || 'daily',
      revenueData,
    });

  } catch (error) {
    console.error('Revenue report error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error generating revenue report',
    });
  }
};

module.exports = {
  getDashboardStats,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  createUser,
  getRevenueReport,
};