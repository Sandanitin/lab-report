import express from 'express';
import joi from 'joi';
import AuditLog from '../models/AuditLog.js';
import { authorize, auditMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Validation schema for audit log filters
const auditFilterSchema = joi.object({
  action: joi.string().optional(),
  severity: joi.string().valid('info', 'warning', 'error', 'critical').optional(),
  success: joi.boolean().optional(),
  userId: joi.string().optional(),
  startDate: joi.date().optional(),
  endDate: joi.date().optional(),
  page: joi.number().min(1).default(1),
  limit: joi.number().min(1).max(100).default(50)
});

// @route   GET /api/audit
// @desc    Get audit logs with filters
// @access  Private (Doctor, Admin)
router.get('/',
  authorize('doctor', 'admin'),
  auditMiddleware('view_audit'),
  async (req, res) => {
    try {
      const { error, value } = auditFilterSchema.validate(req.query);
      if (error) {
        return res.status(400).json({
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      const {
        action,
        severity,
        success,
        userId,
        startDate,
        endDate,
        page,
        limit
      } = value;

      const skip = (page - 1) * limit;

      // Build query
      const filters = {};
      if (action) filters.action = action;
      if (severity) filters.severity = severity;
      if (success !== undefined) filters.success = success;
      if (userId) filters.userId = userId;

      if (startDate || endDate) {
        filters.createdAt = {};
        if (startDate) filters.createdAt.$gte = new Date(startDate);
        if (endDate) filters.createdAt.$lte = new Date(endDate);
      }

      // Doctors can only see certain audit logs
      if (req.user.role === 'doctor') {
        // Limit to report-related actions and their own actions
        filters.$or = [
          { action: { $in: ['view_report', 'download_report', 'review_report', 'interpret_report'] } },
          { userId: req.user._id }
        ];
      }

      const logs = await AuditLog.find(filters)
        .populate('userId', 'name email role')
        .populate('reportId', 'fileName patientName')
        .populate('targetUserId', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      const total = await AuditLog.countDocuments(filters);

      res.json({
        logs,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch audit logs',
        error: error.message
      });
    }
  }
);

// @route   GET /api/audit/user/:userId
// @desc    Get audit logs for a specific user
// @access  Private (Admin or Self)
router.get('/user/:userId',
  auditMiddleware('view_audit'),
  async (req, res) => {
    try {
      // Users can only view their own audit logs, admins can view any
      if (req.user.role !== 'admin' && req.user._id.toString() !== req.params.userId) {
        return res.status(403).json({
          message: 'Access denied'
        });
      }

      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 50;

      const logs = await AuditLog.getUserActivity(req.params.userId, limit);

      res.json({
        logs,
        pagination: {
          current: page,
          total: logs.length,
          limit
        }
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch user audit logs',
        error: error.message
      });
    }
  }
);

// @route   GET /api/audit/report/:reportId
// @desc    Get audit logs for a specific report
// @access  Private (Doctor, Admin)
router.get('/report/:reportId',
  authorize('doctor', 'admin'),
  auditMiddleware('view_audit'),
  async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 50;

      const logs = await AuditLog.getReportActivity(req.params.reportId, limit);

      res.json({
        logs,
        pagination: {
          current: page,
          total: logs.length,
          limit
        }
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch report audit logs',
        error: error.message
      });
    }
  }
);

// @route   GET /api/audit/stats/summary
// @desc    Get audit statistics summary
// @access  Private (Admin)
router.get('/stats/summary',
  authorize('admin'),
  async (req, res) => {
    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const stats = await Promise.all([
        // Total audit logs
        AuditLog.countDocuments({}),
        
        // Logs by action
        AuditLog.aggregate([
          { $group: { _id: '$action', count: { $sum: 1 } } },
          { $sort: { count: -1 } }
        ]),
        
        // Logs by severity
        AuditLog.aggregate([
          { $group: { _id: '$severity', count: { $sum: 1 } } }
        ]),
        
        // Failed operations
        AuditLog.countDocuments({ success: false }),
        
        // Today's activity
        AuditLog.countDocuments({ createdAt: { $gte: todayStart } }),
        
        // This week's activity
        AuditLog.countDocuments({ createdAt: { $gte: weekStart } }),
        
        // This month's activity
        AuditLog.countDocuments({ createdAt: { $gte: monthStart } }),
        
        // Most active users (last 30 days)
        AuditLog.aggregate([
          { $match: { createdAt: { $gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) } } },
          { $group: { _id: '$userId', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
          { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
          { $unwind: '$user' },
          { $project: { count: 1, 'user.name': 1, 'user.email': 1, 'user.role': 1 } }
        ]),
        
        // Error trends (last 7 days)
        AuditLog.aggregate([
          { $match: { 
            createdAt: { $gte: weekStart },
            success: false
          }},
          { $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 }
          }},
          { $sort: { _id: 1 } }
        ])
      ]);

      res.json({
        totalLogs: stats[0],
        logsByAction: stats[1],
        logsBySeverity: stats[2],
        failedOperations: stats[3],
        todayActivity: stats[4],
        weekActivity: stats[5],
        monthActivity: stats[6],
        mostActiveUsers: stats[7],
        errorTrends: stats[8]
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch audit statistics',
        error: error.message
      });
    }
  }
);

// @route   POST /api/audit/cleanup
// @desc    Clean up old audit logs
// @access  Private (Admin only)
router.post('/cleanup',
  authorize('admin'),
  auditMiddleware('system_maintenance'),
  async (req, res) => {
    try {
      const result = await AuditLog.cleanupOldLogs();

      res.json({
        message: 'Audit log cleanup completed',
        deletedCount: result.deletedCount
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to cleanup audit logs',
        error: error.message
      });
    }
  }
);

// @route   GET /api/audit/export
// @desc    Export audit logs to CSV
// @access  Private (Admin only)
router.get('/export',
  authorize('admin'),
  auditMiddleware('export_data'),
  async (req, res) => {
    try {
      const { startDate, endDate, action, severity } = req.query;
      
      const filters = {};
      if (action) filters.action = action;
      if (severity) filters.severity = severity;
      if (startDate || endDate) {
        filters.createdAt = {};
        if (startDate) filters.createdAt.$gte = new Date(startDate);
        if (endDate) filters.createdAt.$lte = new Date(endDate);
      }

      const logs = await AuditLog.find(filters)
        .populate('userId', 'name email role')
        .populate('reportId', 'fileName patientName')
        .populate('targetUserId', 'name email role')
        .sort({ createdAt: -1 })
        .limit(10000); // Limit export to 10k records

      // Convert to CSV
      const csvHeaders = [
        'Date',
        'Action',
        'User',
        'User Role',
        'Success',
        'Severity',
        'IP Address',
        'Details'
      ];

      const csvRows = logs.map(log => [
        log.createdAt.toISOString(),
        log.action,
        log.userId?.name || 'Unknown',
        log.userId?.role || 'Unknown',
        log.success ? 'Yes' : 'No',
        log.severity,
        log.ipAddress || 'N/A',
        JSON.stringify(log.details || {})
      ]);

      const csvContent = [
        csvHeaders.join(','),
        ...csvRows.map(row => 
          row.map(field => 
            typeof field === 'string' && field.includes(',') 
              ? `"${field.replace(/"/g, '""')}"` 
              : field
          ).join(',')
        )
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="audit_logs_${Date.now()}.csv"`);
      res.send(csvContent);
    } catch (error) {
      res.status(500).json({
        message: 'Failed to export audit logs',
        error: error.message
      });
    }
  }
);

// @route   GET /api/audit/actions
// @desc    Get available audit log actions for filtering
// @access  Private (Doctor, Admin)
router.get('/actions',
  authorize('doctor', 'admin'),
  async (req, res) => {
    try {
      const actions = await AuditLog.distinct('action');
      
      res.json({
        actions: actions.sort()
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch audit actions',
        error: error.message
      });
    }
  }
);

export default router;
