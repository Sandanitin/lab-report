import User from '../models/User.js';
import Report from '../models/Report.js';
import AuditLog from '../models/AuditLog.js';
import logger from './logger.js';

export const seedDefaultUsers = async () => {
  try {
    const existingAdmin = await User.findOne({ email: 'admin@hospital.com' });
    if (existingAdmin) {
      logger.info('Seed: Default users already exist. Skipping.');
      return;
    }

    const usersToCreate = [
      {
        name: 'System Administrator',
        email: 'admin@hospital.com',
        passwordHash: 'password123', // Will be hashed by pre-save middleware
        role: 'admin',
        isActive: true,
        phoneNumber: '+1-555-0100',
        lastLogin: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      },
      {
        name: 'Dr. Jane Smith',
        email: 'doctor@hospital.com',
        passwordHash: 'password123', // Will be hashed by pre-save middleware
        role: 'doctor',
        specialization: 'General Medicine',
        licenseNumber: 'MD12345',
        isActive: true,
        phoneNumber: '+1-555-0101',
        lastLogin: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
      },
      {
        name: 'Dr. Michael Johnson',
        email: 'michael.johnson@hospital.com',
        passwordHash: 'password123',
        role: 'doctor',
        specialization: 'Cardiology',
        licenseNumber: 'MD12346',
        isActive: true,
        phoneNumber: '+1-555-0102',
        lastLogin: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 hours ago
      },
      {
        name: 'Dr. Sarah Wilson',
        email: 'sarah.wilson@hospital.com',
        passwordHash: 'password123',
        role: 'doctor',
        specialization: 'Radiology',
        licenseNumber: 'MD12347',
        isActive: true,
        phoneNumber: '+1-555-0103',
        lastLogin: new Date(Date.now() - 6 * 60 * 60 * 1000), // 6 hours ago
      },
      {
        name: 'Test User',
        email: 'tester@hospital.com',
        passwordHash: 'password123', // Will be hashed by pre-save middleware
        role: 'tester',
        isActive: true,
        phoneNumber: '+1-555-0104',
        lastLogin: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
      },
      {
        name: 'Lab Technician',
        email: 'lab@hospital.com',
        passwordHash: 'password123',
        role: 'tester',
        isActive: true,
        phoneNumber: '+1-555-0105',
        lastLogin: new Date(Date.now() - 1 * 60 * 60 * 1000), // 1 hour ago
      },
    ];

    for (const data of usersToCreate) {
      const user = new User(data);
      await user.save();
    }

    logger.info('Seed: Default users created successfully.');
  } catch (error) {
    logger.error('Seed: Failed to create default users:', error);
  }
};

export const seedSampleReports = async () => {
  try {
    const existingReports = await Report.countDocuments();
    if (existingReports > 0) {
      logger.info('Seed: Sample reports already exist. Skipping.');
      return;
    }

    // Get users for reference
    const users = await User.find({});
    const admin = users.find(u => u.role === 'admin');
    const doctors = users.filter(u => u.role === 'doctor');
    const testers = users.filter(u => u.role === 'tester');

    if (!admin || doctors.length === 0 || testers.length === 0) {
      logger.error('Seed: Required users not found. Please seed users first.');
      return;
    }

    const sampleReports = [
      {
        uploaderId: testers[0]._id,
        patientName: 'John Doe',
        patientAge: 45,
        patientGender: 'male',
        patientId: 'P001234',
        reportType: 'blood_test',
        fileURL: '/uploads/sample/blood_test_john_doe.pdf',
        fileName: 'blood_test_john_doe.pdf',
        fileType: 'pdf',
        fileSize: 1024000, // 1MB
        interpretationSummary: {
          text: 'Complete Blood Count shows normal ranges with slight elevation in white blood cell count. No immediate concerns detected.',
          keyFindings: [
            'WBC count: 8.2 (slightly elevated)',
            'Hemoglobin: 14.2 g/dL (normal)',
            'Platelet count: 285,000 (normal)'
          ],
          recommendations: [
            'Continue current medication',
            'Follow up in 2 weeks',
            'Monitor for any symptoms'
          ],
          urgencyLevel: 'low',
          confidence: 85,
          generatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          generatedBy: 'ai'
        },
        status: 'reviewed',
        reviewedBy: doctors[0]._id,
        reviewedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        doctorNotes: 'Patient shows good overall health. Continue monitoring.',
        priority: 'normal',
        tags: ['routine', 'blood-work', 'normal'],
        downloadCount: 3
      },
      {
        uploaderId: testers[0]._id,
        patientName: 'Mary Johnson',
        patientAge: 32,
        patientGender: 'female',
        patientId: 'P001235',
        reportType: 'x_ray',
        fileURL: '/uploads/sample/chest_xray_mary_johnson.jpg',
        fileName: 'chest_xray_mary_johnson.jpg',
        fileType: 'jpg',
        fileSize: 2048000, // 2MB
        interpretationSummary: {
          text: 'Chest X-ray reveals clear lung fields with no signs of pneumonia or other abnormalities. Heart size appears normal.',
          keyFindings: [
            'Clear lung fields bilaterally',
            'Normal heart size and contour',
            'No pleural effusion detected'
          ],
          recommendations: [
            'No immediate treatment required',
            'Routine follow-up in 6 months'
          ],
          urgencyLevel: 'low',
          confidence: 92,
          generatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
          generatedBy: 'ai'
        },
        status: 'reviewed',
        reviewedBy: doctors[1]._id,
        reviewedAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
        doctorNotes: 'Normal chest X-ray. Patient can continue normal activities.',
        priority: 'normal',
        tags: ['chest', 'x-ray', 'normal'],
        downloadCount: 1
      },
      {
        uploaderId: testers[1]._id,
        patientName: 'Robert Smith',
        patientAge: 58,
        patientGender: 'male',
        patientId: 'P001236',
        reportType: 'mri',
        fileURL: '/uploads/sample/brain_mri_robert_smith.dcm',
        fileName: 'brain_mri_robert_smith.dcm',
        fileType: 'pdf',
        fileSize: 15728640, // 15MB
        interpretationSummary: {
          text: 'MRI scan shows minor age-related changes but no acute abnormalities. Small benign cyst noted in left temporal lobe.',
          keyFindings: [
            'Minor age-related white matter changes',
            'Small benign cyst in left temporal lobe (3mm)',
            'No signs of acute pathology'
          ],
          recommendations: [
            'Annual follow-up MRI recommended',
            'Monitor for any neurological symptoms',
            'No immediate intervention required'
          ],
          urgencyLevel: 'low',
          confidence: 88,
          generatedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
          generatedBy: 'ai'
        },
        status: 'interpreted',
        priority: 'normal',
        tags: ['mri', 'brain', 'routine'],
        downloadCount: 0
      },
      {
        uploaderId: testers[0]._id,
        patientName: 'Lisa Brown',
        patientAge: 28,
        patientGender: 'female',
        patientId: 'P001237',
        reportType: 'ultrasound',
        fileURL: '/uploads/sample/abdominal_ultrasound_lisa_brown.jpg',
        fileName: 'abdominal_ultrasound_lisa_brown.jpg',
        fileType: 'jpg',
        fileSize: 3072000, // 3MB
        interpretationSummary: {
          text: 'Abdominal ultrasound shows normal organ structure. Gallbladder appears healthy with no stones detected.',
          keyFindings: [
            'Normal liver echotexture',
            'No gallstones present',
            'Kidneys appear normal bilaterally'
          ],
          recommendations: [
            'Continue healthy diet',
            'Routine follow-up in 1 year'
          ],
          urgencyLevel: 'low',
          confidence: 90,
          generatedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
          generatedBy: 'ai'
        },
        status: 'processing',
        priority: 'normal',
        tags: ['ultrasound', 'abdomen', 'normal'],
        downloadCount: 0
      },
      {
        uploaderId: testers[1]._id,
        patientName: 'David Wilson',
        patientAge: 67,
        patientGender: 'male',
        patientId: 'P001238',
        reportType: 'ecg',
        fileURL: '/uploads/sample/ecg_david_wilson.pdf',
        fileName: 'ecg_david_wilson.pdf',
        fileType: 'pdf',
        fileSize: 512000, // 512KB
        interpretationSummary: {
          text: 'ECG shows normal sinus rhythm with minor ST-T changes consistent with age. No acute cardiac events detected.',
          keyFindings: [
            'Normal sinus rhythm',
            'Heart rate: 72 bpm',
            'Minor ST-T changes (age-related)'
          ],
          recommendations: [
            'Continue current cardiac medications',
            'Follow up with cardiologist in 3 months',
            'Monitor blood pressure regularly'
          ],
          urgencyLevel: 'medium',
          confidence: 82,
          generatedAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
          generatedBy: 'ai'
        },
        status: 'reviewed',
        reviewedBy: doctors[0]._id,
        reviewedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        doctorNotes: 'Patient shows stable cardiac function. Continue current treatment plan.',
        priority: 'high',
        tags: ['ecg', 'cardiac', 'monitoring'],
        downloadCount: 2
      }
    ];

    for (const reportData of sampleReports) {
      const report = new Report(reportData);
      await report.save();
    }

    logger.info('Seed: Sample reports created successfully.');
  } catch (error) {
    logger.error('Seed: Failed to create sample reports:', error);
  }
};

export const seedSampleAuditLogs = async () => {
  try {
    const existingLogs = await AuditLog.countDocuments();
    if (existingLogs > 0) {
      logger.info('Seed: Sample audit logs already exist. Skipping.');
      return;
    }

    // Get users and reports for reference
    const users = await User.find({});
    const reports = await Report.find({});
    
    if (users.length === 0 || reports.length === 0) {
      logger.error('Seed: Users or reports not found. Please seed them first.');
      return;
    }

    const admin = users.find(u => u.role === 'admin');
    const doctors = users.filter(u => u.role === 'doctor');
    const testers = users.filter(u => u.role === 'tester');

    const sampleAuditLogs = [
      // Login activities
      {
        userId: admin._id,
        action: 'login',
        ipAddress: '192.168.1.100',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 150
      },
      {
        userId: doctors[0]._id,
        action: 'login',
        ipAddress: '192.168.1.101',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 200
      },
      // Report activities
      {
        userId: testers[0]._id,
        action: 'upload_report',
        reportId: reports[0]._id,
        ipAddress: '192.168.1.102',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 2500,
        details: {
          fileName: reports[0].fileName,
          fileSize: reports[0].fileSize,
          reportType: reports[0].reportType
        }
      },
      {
        userId: doctors[0]._id,
        action: 'review_report',
        reportId: reports[0]._id,
        ipAddress: '192.168.1.101',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 3000,
        details: {
          reviewNotes: 'Patient shows good overall health. Continue monitoring.',
          urgencyLevel: 'low'
        }
      },
      {
        userId: doctors[0]._id,
        action: 'view_report',
        reportId: reports[1]._id,
        ipAddress: '192.168.1.101',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 1200
      },
      {
        userId: testers[1]._id,
        action: 'upload_report',
        reportId: reports[2]._id,
        ipAddress: '192.168.1.103',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 5000,
        details: {
          fileName: reports[2].fileName,
          fileSize: reports[2].fileSize,
          reportType: reports[2].reportType
        }
      },
      // User management activities
      {
        userId: admin._id,
        action: 'create_user',
        targetUserId: testers[1]._id,
        ipAddress: '192.168.1.100',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 800,
        details: {
          newUserRole: 'tester',
          newUserEmail: testers[1].email
        }
      },
      // Failed login attempt
      {
        userId: null,
        action: 'failed_login',
        ipAddress: '192.168.1.200',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        sessionId: null,
        severity: 'warning',
        success: false,
        duration: 50,
        errorMessage: 'Invalid credentials',
        details: {
          attemptedEmail: 'hacker@example.com',
          reason: 'Invalid password'
        }
      },
      // System access
      {
        userId: admin._id,
        action: 'system_access',
        ipAddress: '192.168.1.100',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        sessionId: 'sess_' + Math.random().toString(36).substr(2, 9),
        severity: 'info',
        success: true,
        duration: 100,
        details: {
          accessType: 'admin_panel',
          featuresAccessed: ['user_management', 'audit_logs']
        }
      }
    ];

    // Create logs with different timestamps
    for (let i = 0; i < sampleAuditLogs.length; i++) {
      const logData = sampleAuditLogs[i];
      const log = new AuditLog({
        ...logData,
        createdAt: new Date(Date.now() - (i * 2 * 60 * 60 * 1000)), // Spread over time
        updatedAt: new Date(Date.now() - (i * 2 * 60 * 60 * 1000))
      });
      await log.save();
    }

    logger.info('Seed: Sample audit logs created successfully.');
  } catch (error) {
    logger.error('Seed: Failed to create sample audit logs:', error);
  }
};

export const seedAllData = async () => {
  try {
    logger.info('Starting comprehensive data seeding...');
    
    await seedDefaultUsers();
    await seedSampleReports();
    await seedSampleAuditLogs();
    
    logger.info('All seed data created successfully!');
    
    // Log summary
    const userCount = await User.countDocuments();
    const reportCount = await Report.countDocuments();
    const auditLogCount = await AuditLog.countDocuments();
    
    logger.info(`Seed Summary:
      - Users: ${userCount}
      - Reports: ${reportCount}
      - Audit Logs: ${auditLogCount}`);
      
  } catch (error) {
    logger.error('Seed: Failed to seed all data:', error);
  }
};

export default { 
  seedDefaultUsers, 
  seedSampleReports, 
  seedSampleAuditLogs, 
  seedAllData 
};


