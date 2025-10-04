import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  action: {
    type: String,
    required: [true, 'Action is required'],
    enum: [
      'login',
      'logout',
      'upload_report',
      'view_report',
      'download_report',
      'interpret_report',
      'review_report',
      'delete_report',
      'create_user',
      'update_user',
      'delete_user',
      'change_password',
      'update_profile',
      'system_access',
      'failed_login',
      'export_data',
      'archive_report',
      'unarchive_report'
    ]
  },
  reportId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Report',
    // Required for report-related actions
    required: function() {
      const reportActions = [
        'upload_report', 'view_report', 'download_report', 
        'interpret_report', 'review_report', 
        'delete_report', 'archive_report', 'unarchive_report'
      ];
      return reportActions.includes(this.action);
    }
  },
  targetUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    // Required for user management actions
    required: function() {
      const userActions = ['create_user', 'update_user', 'delete_user'];
      return userActions.includes(this.action);
    }
  },
  details: {
    type: mongoose.Schema.Types.Mixed,
    // Store additional context like IP address, user agent, etc.
  },
  ipAddress: {
    type: String,
    trim: true
  },
  userAgent: {
    type: String,
    trim: true
  },
  sessionId: {
    type: String,
    trim: true
  },
  severity: {
    type: String,
    enum: ['info', 'warning', 'error', 'critical'],
    default: 'info'
  },
  success: {
    type: Boolean,
    default: true
  },
  errorMessage: {
    type: String,
    trim: true
  },
  duration: {
    type: Number, // in milliseconds
    min: 0
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes for better query performance
auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ reportId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ severity: 1, createdAt: -1 });
auditLogSchema.index({ success: 1, createdAt: -1 });

// Static method to create audit log
auditLogSchema.statics.createLog = function(logData) {
  return this.create({
    userId: logData.userId,
    action: logData.action,
    reportId: logData.reportId,
    targetUserId: logData.targetUserId,
    details: logData.details,
    ipAddress: logData.ipAddress,
    userAgent: logData.userAgent,
    sessionId: logData.sessionId,
    severity: logData.severity || 'info',
    success: logData.success !== undefined ? logData.success : true,
    errorMessage: logData.errorMessage,
    duration: logData.duration
  });
};

// Static method to get user activity
auditLogSchema.statics.getUserActivity = function(userId, limit = 50) {
  return this.find({ userId })
    .populate('reportId', 'fileName patientName')
    .populate('targetUserId', 'name email')
    .sort({ createdAt: -1 })
    .limit(limit);
};

// Static method to get report activity
auditLogSchema.statics.getReportActivity = function(reportId, limit = 50) {
  return this.find({ reportId })
    .populate('userId', 'name email role')
    .sort({ createdAt: -1 })
    .limit(limit);
};

// Static method to get system logs with filters
auditLogSchema.statics.getSystemLogs = function(filters = {}, limit = 100) {
  const query = {};
  
  if (filters.action) query.action = filters.action;
  if (filters.severity) query.severity = filters.severity;
  if (filters.success !== undefined) query.success = filters.success;
  if (filters.userId) query.userId = filters.userId;
  if (filters.startDate || filters.endDate) {
    query.createdAt = {};
    if (filters.startDate) query.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) query.createdAt.$lte = new Date(filters.endDate);
  }
  
  return this.find(query)
    .populate('userId', 'name email role')
    .populate('reportId', 'fileName patientName')
    .populate('targetUserId', 'name email')
    .sort({ createdAt: -1 })
    .limit(limit);
};

// Auto-delete old logs (keep only last 6 months)
auditLogSchema.statics.cleanupOldLogs = function() {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  
  return this.deleteMany({
    createdAt: { $lt: sixMonthsAgo },
    severity: { $nin: ['error', 'critical'] } // Keep error logs longer
  });
};

export default mongoose.model('AuditLog', auditLogSchema);
