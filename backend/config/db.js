// ============================================
// DATABASE CONFIGURATION - MongoDB Connection
// ============================================
// This file handles the MongoDB connection using Mongoose
// It exports a function that connects to the database

const mongoose = require('mongoose');

/**
 * Connect to MongoDB database
 * Uses the MONGO_URI from environment variables
 * Exits process if connection fails
 */
const connectDB = async () => {
  try {
    // Attempt to connect to MongoDB
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // These options prevent deprecation warnings
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    // Log successful connection with host information
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📦 Database Name: ${conn.connection.name}`);

  } catch (error) {
    // Log the error details
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    
    // Exit process with failure code (1)
    // This prevents the server from running without a database
    process.exit(1);
  }
};

// Handle mongoose connection events
mongoose.connection.on('disconnected', () => {
  console.log('⚠️  MongoDB Disconnected');
});

mongoose.connection.on('reconnected', () => {
  console.log('🔄 MongoDB Reconnected');
});

// Gracefully close connection when Node process ends
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('🔒 MongoDB connection closed due to app termination');
  process.exit(0);
});

module.exports = connectDB;