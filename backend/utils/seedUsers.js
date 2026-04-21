// ============================================
// USER SEED SCRIPT
// ============================================
// Seeds the database with the requested admin and guard accounts.
// Run from the backend folder:
//   node utils/seedUsers.js

const path = require('path');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
});

const mongoose = require('mongoose');
const User = require('../models/User');

const ACCOUNTS = [
  {
    name: 'Super Admin',
    email: 'admin@gmail.com',
    password: 'admin123',
    role: 'admin',
    phone: '9999999999',
  },
  {
    name: 'Guard User',
    email: 'guard@gmail.com',
    password: 'guard123',
    role: 'guard',
    phone: '8888888888',
  },
  {
    name: 'Test User',
    email: 'user@gmail.com',
    password: 'user123',
    role: 'user',
    phone: '7777777777',
    vehicleNumber: 'MH01AB1234',
  },
];

const seedUsers = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI is missing from backend/.env');
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    for (const account of ACCOUNTS) {
      const email = account.email.toLowerCase();
      const existingUser = await User.findOne({ email });

      if (existingUser) {
        existingUser.name = account.name;
        existingUser.password = account.password;
        existingUser.role = account.role;
        existingUser.phone = account.phone;
        existingUser.isActive = true;
        existingUser.vehicleNumber = null;
        existingUser.lastLogin = null;

        await existingUser.save();
        console.log(`✅ Updated ${account.role} account: ${account.email}`);
        continue;
      }

      await User.create({
        name: account.name,
        email,
        password: account.password,
        role: account.role,
        phone: account.phone,
        isActive: true,
        vehicleNumber: null,
      });

      console.log(`✅ Created ${account.role} account: ${account.email}`);
    }

    console.log('');
    console.log('Seeded login accounts:');
    console.log('Admin : admin@gmail.com / admin123');
    console.log('Guard : guard@gmail.com / guard123');
    console.log('User  : user@gmail.com / user123');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed failed:', error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
};

seedUsers();