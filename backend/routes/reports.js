import express from 'express';
import joi from 'joi';
import path from 'path';
import { fileURLToPath } from 'url';
import Report from '../models/Report.js';
import AuditLog from '../models/AuditLog.js';
import { authorize, auditMiddleware, checkResourceOwnership } from '../middleware/auth.js';
import { uploadFile, validateFile, processImage, generateThumbnail, deleteFile } from '../utils/fileUpload.js';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Validation schemas
const uploadReportSchema = joi.object({
  patientName: joi.string().min(2).max(100).required(),
  patientAge: joi.number().min(0).max(150).optional(),
  patientGender: joi.string().valid('male', 'female', 'other').optional(),
  patientId: joi.string().max(50).optional(),
  reportType: joi.string().valid(
    'blood_test', 'x_ray', 'mri', 'ct_scan', 'ultrasound', 'ecg', 'other'
  ).default('other'),
  priority: joi.string().valid('low', 'normal', 'high', 'urgent').default('normal')
});

const updateReportSchema = joi.object({
  doctorNotes: joi.string().optional(),
  priority: joi.string().valid('low', 'normal', 'high', 'urgent').optional(),
  tags: joi.array().items(joi.string()).optional()
});

// @route   POST /api/reports/upload
// @desc    Upload a medical report
// @access  Private (Tester, Doctor, Admin)
router.post('/upload', 
  authorize('tester', 'doctor', 'admin'),
  auditMiddleware('upload_report'),
  (req, res, next) => {
    uploadFile(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          message: 'File upload failed',
          error: err.message
        });
      }
      next();
    });
  },
  async (req, res) => {
    try {
      // Validate request body
      const { error, value } = uploadReportSchema.validate(req.body);
      if (error) {
        // Clean up uploaded file if validation fails
        if (req.file) {
          await deleteFile(req.file.path);
        }
        return res.status(400).json({
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: 'No file uploaded'
        });
      }

      // Validate file
      const fileErrors = validateFile(req.file);
      if (fileErrors.length > 0) {
        await deleteFile(req.file.path);
        return res.status(400).json({
          message: 'File validation failed',
          errors: fileErrors
        });
      }

      const { patientName, patientAge, patientGender, patientId, reportType, priority } = value;

      // Process image if needed
      let processedFilePath = req.file.path;
      let thumbnailPath = null;

      if (req.file.mimetype.startsWith('image/')) {
        try {
          processedFilePath = await processImage(req.file.path);
          
          // Generate thumbnail
          const thumbnailDir = path.join(path.dirname(processedFilePath), 'thumbnails');
          const fs = await import('fs');
          if (!fs.existsSync(thumbnailDir)) {
            fs.mkdirSync(thumbnailDir, { recursive: true });
          }
          
          const thumbnailFilename = `thumb_${req.file.filename}`;
          thumbnailPath = path.join(thumbnailDir, thumbnailFilename);
          await generateThumbnail(processedFilePath, thumbnailPath);
        } catch (error) {
          console.error('Image processing failed:', error);
          // Continue without processing if it fails
        }
      }

      // Create report record
      const report = new Report({
        uploaderId: req.user._id,
        patientName,
        patientAge,
        patientGender,
        patientId,
        reportType,
        fileURL: `/uploads/${req.user._id}/${req.file.filename}`,
        fileName: req.file.originalname,
        fileType: path.extname(req.file.originalname).substring(1).toLowerCase(),
        fileSize: req.file.size,
        priority,
        status: 'processing'
      });

      await report.save();

      // Start AI interpretation in background (lazy-load to avoid startup import side effects)
      ;(async () => {
        try {
          const { interpretReport } = await import('../utils/aiInterpretation.js');
          return interpretReport(report._id, processedFilePath);
        } catch (e) {
          throw e;
        }
      })()
        .then(async (interpretation) => {
          await Report.findByIdAndUpdate(report._id, {
            interpretationSummary: interpretation,
            status: 'interpreted'
          });

          // Notify doctors via Socket.IO
          const io = req.app.get('io');
          io.to('doctor').to('admin').emit('newReportInterpreted', {
            reportId: report._id,
            patientName: report.patientName,
            uploadedBy: req.user.name,
            interpretation: interpretation,
            urgencyLevel: interpretation.urgencyLevel
          });
        })
        .catch(async (error) => {
          console.error('AI interpretation failed:', error);
          await Report.findByIdAndUpdate(report._id, {
            status: 'uploaded',
            interpretationSummary: {
              text: 'Automatic interpretation failed. Manual review required.',
              confidence: 0,
              urgencyLevel: 'medium',
              generatedBy: 'ai'
            }
          });
        });

      // Notify doctors immediately about new upload
      const io = req.app.get('io');
      io.to('doctor').to('admin').emit('newReportUploaded', {
        reportId: report._id,
        patientName: report.patientName,
        reportType: report.reportType,
        uploadedBy: req.user.name,
        uploadedAt: report.createdAt,
        priority: report.priority
      });

      res.status(201).json({
        message: 'Report uploaded successfully',
        report: {
          id: report._id,
          patientName: report.patientName,
          reportType: report.reportType,
          fileName: report.fileName,
          fileSize: report.fileSize,
          status: report.status,
          createdAt: report.createdAt
        }
      });
    } catch (error) {
      // Clean up uploaded file if database save fails
      if (req.file) {
        await deleteFile(req.file.path);
      }
      
      res.status(500).json({
        message: 'Failed to upload report',
        error: error.message
      });
    }
  }
);

// @route   GET /api/reports
// @desc    Get reports (filtered by role)
// @access  Private
router.get('/', auditMiddleware('view_report'), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    
    // Build query based on role
    let query = {};
    
    if (req.user.role === 'tester') {
      // Testers can only see their own reports
      query.uploaderId = req.user._id;
    }
    // Doctors and admins can see all reports
    
    // Apply filters
    if (req.query.status) {
      query.status = req.query.status;
    }
    
    if (req.query.reportType) {
      query.reportType = req.query.reportType;
    }
    
    if (req.query.priority) {
      query.priority = req.query.priority;
    }
    
    if (req.query.urgencyLevel) {
      query['interpretationSummary.urgencyLevel'] = req.query.urgencyLevel;
    }
    
    if (req.query.search) {
      query.$or = [
        { patientName: { $regex: req.query.search, $options: 'i' } },
        { fileName: { $regex: req.query.search, $options: 'i' } },
        { patientId: { $regex: req.query.search, $options: 'i' } }
      ];
    }

    // Date range filter
    if (req.query.startDate || req.query.endDate) {
      query.createdAt = {};
      if (req.query.startDate) {
        query.createdAt.$gte = new Date(req.query.startDate);
      }
      if (req.query.endDate) {
        query.createdAt.$lte = new Date(req.query.endDate);
      }
    }

    // Exclude archived reports unless explicitly requested
    if (req.query.includeArchived !== 'true') {
      query.isArchived = false;
    }

    const reports = await Report.find(query)
      .populate('uploaderId', 'name email role')
      .populate('reviewedBy', 'name email specialization')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Report.countDocuments(query);

    res.json({
      reports,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total,
        limit
      }
    });
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch reports',
      error: error.message
    });
  }
});

// @route   GET /api/reports/:id
// @desc    Get a specific report
// @access  Private
router.get('/:id', 
  checkResourceOwnership('uploaderId'),
  auditMiddleware('view_report'),
  async (req, res) => {
    try {
      const report = await Report.findById(req.params.id)
        .populate('uploaderId', 'name email role')
        .populate('reviewedBy', 'name email specialization licenseNumber');

      if (!report) {
        return res.status(404).json({
          message: 'Report not found'
        });
      }

      // Check ownership for non-admin users
      if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
        if (report.uploaderId._id.toString() !== req.user._id.toString()) {
          return res.status(403).json({
            message: 'Access denied'
          });
        }
      }

      res.json({ report });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch report',
        error: error.message
      });
    }
  }
);

// @route   PUT /api/reports/:id
// @desc    Update a report (doctor notes, priority, etc.)
// @access  Private (Doctor, Admin)
router.put('/:id',
  authorize('doctor', 'admin'),
  auditMiddleware('review_report'),
  async (req, res) => {
    try {
      const { error, value } = updateReportSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      const report = await Report.findById(req.params.id);
      if (!report) {
        return res.status(404).json({
          message: 'Report not found'
        });
      }

      // Update allowed fields
      Object.keys(value).forEach(key => {
        report[key] = value[key];
      });

      // Mark as reviewed if doctor notes are added
      if (value.doctorNotes && report.status !== 'reviewed') {
        report.status = 'reviewed';
        report.reviewedBy = req.user._id;
        report.reviewedAt = new Date();
      }

      await report.save();

      const updatedReport = await Report.findById(report._id)
        .populate('uploaderId', 'name email role')
        .populate('reviewedBy', 'name email specialization');

      res.json({
        message: 'Report updated successfully',
        report: updatedReport
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to update report',
        error: error.message
      });
    }
  }
);

// @route   POST /api/reports/:id/download
// @desc    Download a report file
// @access  Private
router.post('/:id/download',
  checkResourceOwnership('uploaderId'),
  auditMiddleware('download_report'),
  async (req, res) => {
    try {
      const report = await Report.findById(req.params.id);
      if (!report) {
        return res.status(404).json({
          message: 'Report not found'
        });
      }

      // Check ownership for non-admin/doctor users
      if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
        if (report.uploaderId.toString() !== req.user._id.toString()) {
          return res.status(403).json({
            message: 'Access denied'
          });
        }
      }

      const filePath = path.join(__dirname, '..', report.fileURL);
      const fs = await import('fs');
      
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({
          message: 'File not found'
        });
      }

      // Increment download count
      await report.incrementDownloadCount();

      res.download(filePath, report.fileName);
    } catch (error) {
      res.status(500).json({
        message: 'Failed to download report',
        error: error.message
      });
    }
  }
);


// @route   DELETE /api/reports/:id
// @desc    Delete a report
// @access  Private (Admin only)
router.delete('/:id',
  authorize('admin'),
  auditMiddleware('delete_report'),
  async (req, res) => {
    try {
      const report = await Report.findById(req.params.id);
      if (!report) {
        return res.status(404).json({
          message: 'Report not found'
        });
      }

      // Delete file from storage
      const filePath = path.join(__dirname, '..', report.fileURL);
      try {
        await deleteFile(filePath);
        
        // Also delete thumbnail if exists
        const thumbnailPath = path.join(
          path.dirname(filePath), 
          'thumbnails', 
          `thumb_${path.basename(filePath)}`
        );
        await deleteFile(thumbnailPath);
      } catch (fileError) {
        console.error('File deletion error:', fileError);
        // Continue with database deletion even if file deletion fails
      }

      await Report.findByIdAndDelete(req.params.id);

      res.json({
        message: 'Report deleted successfully'
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to delete report',
        error: error.message
      });
    }
  }
);

// @route   POST /api/reports/:id/archive
// @desc    Archive/unarchive a report
// @access  Private (Doctor, Admin)
router.post('/:id/archive',
  authorize('doctor', 'admin'),
  auditMiddleware('archive_report'),
  async (req, res) => {
    try {
      const report = await Report.findById(req.params.id);
      if (!report) {
        return res.status(404).json({
          message: 'Report not found'
        });
      }

      report.isArchived = !report.isArchived;
      await report.save();

      res.json({
        message: `Report ${report.isArchived ? 'archived' : 'unarchived'} successfully`,
        isArchived: report.isArchived
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to archive report',
        error: error.message
      });
    }
  }
);

// @route   GET /api/reports/stats/dashboard
// @desc    Get dashboard statistics
// @access  Private (Doctor, Admin)
router.get('/stats/dashboard',
  authorize('doctor', 'admin'),
  async (req, res) => {
    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const stats = await Promise.all([
        // Total reports
        Report.countDocuments({}),
        
        // Reports by status
        Report.aggregate([
          { $group: { _id: '$status', count: { $sum: 1 } } }
        ]),
        
        // Reports by urgency level
        Report.aggregate([
          { $group: { _id: '$interpretationSummary.urgencyLevel', count: { $sum: 1 } } }
        ]),
        
        // Today's reports
        Report.countDocuments({ createdAt: { $gte: todayStart } }),
        
        // This week's reports
        Report.countDocuments({ createdAt: { $gte: weekStart } }),
        
        // This month's reports
        Report.countDocuments({ createdAt: { $gte: monthStart } }),
        
        // Pending reviews
        Report.countDocuments({ status: { $in: ['uploaded', 'interpreted'] } }),
        
        // Critical reports
        Report.countDocuments({ 'interpretationSummary.urgencyLevel': 'critical' })
      ]);

      res.json({
        totalReports: stats[0],
        reportsByStatus: stats[1],
        reportsByUrgency: stats[2],
        todayReports: stats[3],
        weekReports: stats[4],
        monthReports: stats[5],
        pendingReviews: stats[6],
        criticalReports: stats[7]
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch dashboard statistics',
        error: error.message
      });
    }
  }
);

export default router;
