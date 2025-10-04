# Database Seeding Guide

This guide explains how to populate your MongoDB database with sample data for development and testing.

## Quick Start

To seed your database with sample data, run one of these commands from the `backend` directory:

```bash
# Seed all data (users, reports, and audit logs)
npm run seed

# Force seed (clears existing data first)
npm run seed:force

# Seed specific collections only
npm run seed:users     # Only users
npm run seed:reports   # Only reports  
npm run seed:logs      # Only audit logs
```

## What Gets Seeded

### Users Collection (6 users)
- **1 Admin**: System Administrator (admin@hospital.com)
- **3 Doctors**: 
  - Dr. Jane Smith (General Medicine)
  - Dr. Michael Johnson (Cardiology) 
  - Dr. Sarah Wilson (Radiology)
- **2 Testers**:
  - Test User (tester@hospital.com)
  - Lab Technician (lab@hospital.com)

All users have the password: `password123`

### Reports Collection (5 sample reports)
- Blood test report (reviewed)
- Chest X-ray (reviewed)
- Brain MRI (interpreted)
- Abdominal ultrasound (processing)
- ECG report (reviewed)

Each report includes:
- Patient information
- AI interpretation with key findings
- Doctor notes and recommendations
- File metadata and download counts

### Audit Logs Collection (9 sample logs)
- Login activities
- Report uploads and reviews
- User management actions
- Failed login attempts
- System access logs

## Manual Seeding

You can also run the seeding script directly:

```bash
# From backend directory
node seed-database.js

# With options
node seed-database.js --force          # Clear and reseed
node seed-database.js --users-only     # Only users
node seed-database.js --reports-only   # Only reports
node seed-database.js --logs-only      # Only audit logs
```

## Environment Variables

Make sure your `.env` file has the correct MongoDB connection string:

```env
MONGODB_URI=mongodb://localhost:27017/medical_reports
```

## Automatic Seeding

The server can automatically seed data on startup by setting:

```env
SEED_DEFAULTS=true
```

This will run the full seeding process when the server starts.

## Troubleshooting

### Database Already Has Data
If you get a message that data already exists, use the `--force` flag to clear and reseed:

```bash
npm run seed:force
```

### Connection Issues
Make sure MongoDB is running and accessible at the URI specified in your `.env` file.

### Permission Issues
Ensure the script has proper permissions to write to the database and create collections.

## Sample Data Details

### User Roles and Permissions
- **Admin**: Full system access, user management
- **Doctor**: Can review reports, add notes, manage patient data
- **Tester**: Can upload reports, view own uploads

### Report Types Included
- Blood tests
- X-rays
- MRI scans
- Ultrasounds
- ECG reports

### Audit Log Actions
- Login/logout events
- Report uploads and downloads
- Report reviews and interpretations
- User management actions
- System access logs
- Failed authentication attempts

This sample data provides a realistic testing environment for all features of the medical reports system.
