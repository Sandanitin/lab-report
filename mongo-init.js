// MongoDB initialization script
db = db.getSiblingDB('medical_reports');

// Create collections
db.createCollection('users');
db.createCollection('reports');
db.createCollection('auditlogs');

// Create indexes for better performance
db.users.createIndex({ email: 1 }, { unique: true });
db.users.createIndex({ role: 1 });

db.reports.createIndex({ uploaderId: 1 });
db.reports.createIndex({ createdAt: -1 });
db.reports.createIndex({ status: 1 });
db.reports.createIndex({ reportType: 1 });
db.reports.createIndex({ 'interpretationSummary.urgencyLevel': 1 });

db.auditlogs.createIndex({ userId: 1, createdAt: -1 });
db.auditlogs.createIndex({ action: 1, createdAt: -1 });
db.auditlogs.createIndex({ createdAt: -1 });

// Create default admin user (password: password123)
db.users.insertOne({
  name: 'System Administrator',
  email: 'admin@hospital.com',
  passwordHash: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LeRvKqzWLnMGhJG7i', // password123
  role: 'admin',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date()
});

// Create default doctor user (password: password123)
db.users.insertOne({
  name: 'Dr. Jane Smith',
  email: 'doctor@hospital.com',
  passwordHash: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LeRvKqzWLnMGhJG7i', // password123
  role: 'doctor',
  specialization: 'General Medicine',
  licenseNumber: 'MD12345',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date()
});

// Create default tester user (password: password123)
db.users.insertOne({
  name: 'Test User',
  email: 'tester@hospital.com',
  passwordHash: '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LeRvKqzWLnMGhJG7i', // password123
  role: 'tester',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date()
});

print('Medical Reports database initialized with default users');
print('Default credentials:');
print('Admin: admin@hospital.com / password123');
print('Doctor: doctor@hospital.com / password123');
print('Tester: tester@hospital.com / password123');
