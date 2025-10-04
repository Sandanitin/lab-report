#!/usr/bin/env node

/**
 * Database Seeding Script
 * 
 * This script populates the MongoDB database with sample data for development and testing.
 * 
 * Usage:
 *   node seed-database.js                    # Seed all data
 *   node seed-database.js --users-only       # Seed only users
 *   node seed-database.js --reports-only     # Seed only reports
 *   node seed-database.js --logs-only        # Seed only audit logs
 *   node seed-database.js --force            # Force seed even if data exists
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { 
  seedDefaultUsers, 
  seedSampleReports, 
  seedSampleAuditLogs, 
  seedAllData 
} from './utils/seed.js';
import logger from './utils/logger.js';

// Load environment variables
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/medical_reports';

// Parse command line arguments
const args = process.argv.slice(2);
const forceSeed = args.includes('--force');
const usersOnly = args.includes('--users-only');
const reportsOnly = args.includes('--reports-only');
const logsOnly = args.includes('--logs-only');

async function connectToDatabase() {
  try {
    await mongoose.connect(MONGODB_URI);
    logger.info('Connected to MongoDB');
  } catch (error) {
    logger.error('Failed to connect to MongoDB:', error);
    process.exit(1);
  }
}

async function checkExistingData() {
  const User = mongoose.model('User');
  const Report = mongoose.model('Report');
  const AuditLog = mongoose.model('AuditLog');
  
  const userCount = await User.countDocuments();
  const reportCount = await Report.countDocuments();
  const auditLogCount = await AuditLog.countDocuments();
  
  return { userCount, reportCount, auditLogCount };
}

async function clearDatabase() {
  if (!forceSeed) return;
  
  logger.info('Force mode enabled. Clearing existing data...');
  
  const User = mongoose.model('User');
  const Report = mongoose.model('Report');
  const AuditLog = mongoose.model('AuditLog');
  
  await Promise.all([
    User.deleteMany({}),
    Report.deleteMany({}),
    AuditLog.deleteMany({})
  ]);
  
  logger.info('Database cleared.');
}

async function runSeeding() {
  try {
    await connectToDatabase();
    
    // Check existing data
    const { userCount, reportCount, auditLogCount } = await checkExistingData();
    
    if (!forceSeed && (userCount > 0 || reportCount > 0 || auditLogCount > 0)) {
      logger.info(`Database already contains data:
        - Users: ${userCount}
        - Reports: ${reportCount}
        - Audit Logs: ${auditLogCount}
      
      Use --force flag to clear and reseed the database.
      Use specific flags (--users-only, --reports-only, --logs-only) to seed specific collections.`);
      return;
    }
    
    // Clear database if force mode
    await clearDatabase();
    
    // Run seeding based on arguments
    if (usersOnly) {
      logger.info('Seeding users only...');
      await seedDefaultUsers();
    } else if (reportsOnly) {
      logger.info('Seeding reports only...');
      await seedSampleReports();
    } else if (logsOnly) {
      logger.info('Seeding audit logs only...');
      await seedSampleAuditLogs();
    } else {
      logger.info('Seeding all data...');
      await seedAllData();
    }
    
    // Show final counts
    const finalCounts = await checkExistingData();
    logger.info(`Seeding completed successfully!
      - Users: ${finalCounts.userCount}
      - Reports: ${finalCounts.reportCount}
      - Audit Logs: ${finalCounts.auditLogCount}`);
    
  } catch (error) {
    logger.error('Seeding failed:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    logger.info('Database connection closed.');
    process.exit(0);
  }
}

// Handle process termination
process.on('SIGINT', async () => {
  logger.info('Received SIGINT. Closing database connection...');
  await mongoose.connection.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM. Closing database connection...');
  await mongoose.connection.close();
  process.exit(0);
});

// Run the seeding process
runSeeding();
