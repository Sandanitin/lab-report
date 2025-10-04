import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema({
  uploaderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Uploader ID is required']
  },
  patientName: {
    type: String,
    required: [true, 'Patient name is required'],
    trim: true,
    maxLength: [100, 'Patient name cannot exceed 100 characters']
  },
  patientAge: {
    type: Number,
    min: [0, 'Age cannot be negative'],
    max: [150, 'Age cannot exceed 150']
  },
  patientGender: {
    type: String,
    enum: ['male', 'female', 'other'],
    lowercase: true
  },
  patientId: {
    type: String,
    trim: true,
    maxLength: [50, 'Patient ID cannot exceed 50 characters']
  },
  reportType: {
    type: String,
    required: [true, 'Report type is required'],
    enum: ['blood_test', 'x_ray', 'mri', 'ct_scan', 'ultrasound', 'ecg', 'other'],
    default: 'other'
  },
  fileURL: {
    type: String,
    required: [true, 'File URL is required']
  },
  fileName: {
    type: String,
    required: [true, 'File name is required'],
    trim: true
  },
  fileType: {
    type: String,
    required: [true, 'File type is required'],
    enum: ['pdf', 'jpg', 'jpeg', 'png'],
    lowercase: true
  },
  fileSize: {
    type: Number,
    required: [true, 'File size is required'],
    max: [20971520, 'File size cannot exceed 20MB'] // 20MB in bytes
  },
  interpretationSummary: {
    text: {
      type: String,
      trim: true
    },
    keyFindings: [{
      type: String,
      trim: true
    }],
    recommendations: [{
      type: String,
      trim: true
    }],
    urgencyLevel: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    confidence: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    generatedAt: {
      type: Date,
      default: Date.now
    },
    generatedBy: {
      type: String,
      enum: ['ai', 'doctor'],
      default: 'ai'
    }
  },
  status: {
    type: String,
    enum: ['uploaded', 'processing', 'interpreted', 'reviewed', 'completed'],
    default: 'uploaded'
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reviewedAt: {
    type: Date
  },
  doctorNotes: {
    type: String,
    trim: true
  },
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal'
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  isArchived: {
    type: Boolean,
    default: false
  },
  downloadCount: {
    type: Number,
    default: 0
  },
}, {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes for better query performance
reportSchema.index({ uploaderId: 1 });
reportSchema.index({ createdAt: -1 });
reportSchema.index({ status: 1 });
reportSchema.index({ reportType: 1 });
reportSchema.index({ 'interpretationSummary.urgencyLevel': 1 });
reportSchema.index({ reviewedBy: 1 });

// Virtual for file size in readable format
reportSchema.virtual('fileSizeFormatted').get(function() {
  const bytes = this.fileSize;
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
});

// Method to increment download count
reportSchema.methods.incrementDownloadCount = function() {
  this.downloadCount += 1;
  return this.save();
};


// Method to update status
reportSchema.methods.updateStatus = function(newStatus, userId = null) {
  this.status = newStatus;
  if (newStatus === 'reviewed' && userId) {
    this.reviewedBy = userId;
    this.reviewedAt = new Date();
  }
  return this.save();
};

export default mongoose.model('Report', reportSchema);
