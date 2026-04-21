// ============================================
// SMART PARKING SYSTEM - MAIN SERVER FILE
// ============================================
// Entry point for the Express backend application
// Sets up middleware, routes, and starts the server

// Load environment variables FIRST before anything else
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

// Import database connection function
const connectDB = require('./config/db');

// ============================================
// INITIALIZE EXPRESS APP
// ============================================
const app = express();

// Get port from environment or use default 5000
const PORT = process.env.PORT || 5000;

// ============================================
// CONNECT TO DATABASE
// ============================================
// Connect to MongoDB before setting up routes
connectDB();

// ============================================
// GLOBAL MIDDLEWARE
// ============================================

/**
 * CORS Configuration
 * Allows frontend (running on different port) to communicate with backend
 * In production, replace with specific domain
 */
app.use(cors());

/**
 * Body Parser Middleware
 * Parse incoming JSON request bodies
 * Limit size to prevent large payload attacks
 */
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ============================================
// REQUEST LOGGING MIDDLEWARE (Development)
// ============================================
/**
 * Simple request logger for development
 * Logs method, URL, and timestamp for every request
 */
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.url}`);
    next(); // Pass to next middleware
  });
}

// ============================================
// IMPORT ROUTES
// ============================================
// Each route file handles a specific feature area
const authRoutes = require('./routes/authRoutes');
const slotRoutes = require('./routes/slotRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const guardRoutes = require('./routes/guardRoutes');
const adminRoutes = require('./routes/adminRoutes');

// ============================================
// MOUNT ROUTES
// ============================================
// All API routes are prefixed with /api

app.use('/api/auth', authRoutes);         // Authentication routes
app.use('/api/slots', slotRoutes);        // Parking slot management
app.use('/api/bookings', bookingRoutes);  // Booking management
app.use('/api/guard', guardRoutes);       // Guard operations
app.use('/api/admin', adminRoutes);       // Admin operations

// ============================================
// ROOT ROUTE - Health Check
// ============================================
/**
 * Simple health check endpoint
 * Returns server status and timestamp
 * Useful for monitoring and testing connectivity
 */
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '🚗 Smart Parking System API is running!',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: '/api/auth',
      slots: '/api/slots',
      bookings: '/api/bookings',
      guard: '/api/guard',
      admin: '/api/admin',
    },
  });
});

// Health check endpoint (useful for deployment platforms)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// ============================================
// 404 NOT FOUND HANDLER
// ============================================
/**
 * Catches all requests to undefined routes
 * Must be placed AFTER all valid routes
 */
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.url}`,
    hint: 'Check the API documentation for valid endpoints',
  });
});

// ============================================
// GLOBAL ERROR HANDLER
// ============================================
/**
 * Centralized error handling middleware
 * Catches errors passed via next(error) from any route/controller
 * Must have 4 parameters: (err, req, res, next)
 */
app.use((err, req, res, next) => {
  // Log error details to console
  console.error('❌ Error:', err.message);
  
  if (process.env.NODE_ENV === 'development') {
    console.error('Stack:', err.stack);
  }

  // Handle specific Mongoose errors
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Mongoose duplicate key error (e.g., duplicate email)
  if (err.code === 11000) {
    statusCode = 400;
    const field = Object.keys(err.keyValue)[0]; // Get field name
    message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`;
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    // Extract all validation error messages
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token. Please log in again.';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired. Please log in again.';
  }

  // Mongoose CastError (invalid ObjectId)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  // Send error response to client
  res.status(statusCode).json({
    success: false,
    message,
    // Only include stack trace in development mode
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ============================================
// START SERVER
// ============================================
const server = app.listen(PORT, () => {
  console.log('');
  console.log('================================================');
  console.log('  🚗 SMART PARKING SYSTEM - Backend Server');
  console.log('================================================');
  console.log(`  🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`  🚀 Server running on: http://localhost:${PORT}`);
  console.log(`  📡 API Base URL: http://localhost:${PORT}/api`);
  console.log(`  ⏰ Started at: ${new Date().toLocaleString()}`);
  console.log('================================================');
  console.log('');
});

// ============================================
// HANDLE UNHANDLED PROMISE REJECTIONS
// ============================================
/**
 * Catch any unhandled promise rejections
 * Gracefully shut down server to prevent corruption
 */
process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Promise Rejection:', err.message);
  // Close server then exit process
  server.close(() => {
    console.log('🔒 Server closed due to unhandled rejection');
    process.exit(1);
  });
});

/**
 * Handle uncaught synchronous exceptions
 */
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err.message);
  process.exit(1);
});

module.exports = app; // Export for testing purposes