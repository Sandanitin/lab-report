import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure upload directory exists (env override)
const uploadDir = (() => {
  const envPath = process.env.UPLOAD_PATH;
  if (envPath) {
    // Allow absolute or relative to backend directory
    return path.isAbsolute(envPath) ? envPath : path.join(__dirname, '..', envPath);
  }
  return path.join(__dirname, '../uploads');
})();
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const userDir = path.join(uploadDir, req.user.id.toString());
    if (!fs.existsSync(userDir)) {
      fs.mkdirSync(userDir, { recursive: true });
    }
    cb(null, userDir);
  },
  filename: (req, file, cb) => {
    const uniqueId = uuidv4();
    const extension = path.extname(file.originalname).toLowerCase();
    const filename = `${uniqueId}${extension}`;
    cb(null, filename);
  }
});

// File filter function
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
  
  const fileExtension = path.extname(file.originalname).toLowerCase();
  
  if (allowedTypes.includes(file.mimetype) && allowedExtensions.includes(fileExtension)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF, JPG, JPEG, and PNG files are allowed.'), false);
  }
};

// Configure multer
const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 20971520, // 20MB
    files: 1 // Only one file at a time
  },
  fileFilter: fileFilter
});

// Middleware to handle file upload
export const uploadFile = upload.single('reportFile');

// Image processing utility
export const processImage = async (filePath, outputPath = null) => {
  try {
    const outputFilePath = outputPath || filePath;
    
    // Get image metadata
    const metadata = await sharp(filePath).metadata();
    
    // Only process if image is too large
    if (metadata.width > 2048 || metadata.height > 2048) {
      await sharp(filePath)
        .resize(2048, 2048, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: 85 })
        .toFile(outputFilePath);
      
      // If processed to a different file, replace original
      if (outputPath && outputPath !== filePath) {
        fs.unlinkSync(filePath);
      }
    }
    
    return outputFilePath;
  } catch (error) {
    throw new Error(`Image processing failed: ${error.message}`);
  }
};

// Generate thumbnail for images
export const generateThumbnail = async (filePath, thumbnailPath) => {
  try {
    await sharp(filePath)
      .resize(300, 300, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({ quality: 80 })
      .toFile(thumbnailPath);
    
    return thumbnailPath;
  } catch (error) {
    throw new Error(`Thumbnail generation failed: ${error.message}`);
  }
};

// Validate file size and type
export const validateFile = (file) => {
  const errors = [];
  
  if (!file) {
    errors.push('No file provided');
    return errors;
  }
  
  // Check file size
  const maxSize = parseInt(process.env.MAX_FILE_SIZE) || 20971520; // 20MB
  if (file.size > maxSize) {
    errors.push(`File size exceeds ${maxSize / 1048576}MB limit`);
  }
  
  // Check file type
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  if (!allowedTypes.includes(file.mimetype)) {
    errors.push('Invalid file type. Only PDF, JPG, JPEG, and PNG files are allowed');
  }
  
  // Check file extension
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
  const fileExtension = path.extname(file.originalname).toLowerCase();
  if (!allowedExtensions.includes(fileExtension)) {
    errors.push('Invalid file extension');
  }
  
  return errors;
};

// Clean up old files (for maintenance)
export const cleanupOldFiles = (daysOld = 30) => {
  const now = Date.now();
  const maxAge = daysOld * 24 * 60 * 60 * 1000; // Convert days to milliseconds
  
  const cleanDirectory = (dirPath) => {
    if (!fs.existsSync(dirPath)) return;
    
    const files = fs.readdirSync(dirPath);
    
    files.forEach(file => {
      const filePath = path.join(dirPath, file);
      const stats = fs.statSync(filePath);
      
      if (stats.isDirectory()) {
        cleanDirectory(filePath); // Recursively clean subdirectories
        
        // Remove empty directories
        try {
          fs.rmdirSync(filePath);
        } catch (error) {
          // Directory not empty, that's okay
        }
      } else if (stats.isFile()) {
        const fileAge = now - stats.mtime.getTime();
        
        if (fileAge > maxAge) {
          try {
            fs.unlinkSync(filePath);
            console.log(`Cleaned up old file: ${filePath}`);
          } catch (error) {
            console.error(`Failed to delete file ${filePath}:`, error);
          }
        }
      }
    });
  };
  
  cleanDirectory(uploadDir);
};

// Get file info
export const getFileInfo = (filePath) => {
  try {
    const stats = fs.statSync(filePath);
    const extension = path.extname(filePath).toLowerCase();
    
    return {
      size: stats.size,
      createdAt: stats.birthtime,
      modifiedAt: stats.mtime,
      extension: extension,
      isImage: ['.jpg', '.jpeg', '.png'].includes(extension),
      isPDF: extension === '.pdf'
    };
  } catch (error) {
    throw new Error(`Failed to get file info: ${error.message}`);
  }
};

// Secure file deletion
export const deleteFile = (filePath) => {
  return new Promise((resolve, reject) => {
    fs.unlink(filePath, (err) => {
      if (err) {
        if (err.code === 'ENOENT') {
          // File doesn't exist, consider it deleted
          resolve();
        } else {
          reject(err);
        }
      } else {
        resolve();
      }
    });
  });
};

export default {
  uploadFile,
  processImage,
  generateThumbnail,
  validateFile,
  cleanupOldFiles,
  getFileInfo,
  deleteFile
};
