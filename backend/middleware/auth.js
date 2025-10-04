import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';

// Use a safe default in development to avoid login failures when JWT_SECRET is missing
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

// Generate JWT token
export const generateToken = (user) => {
  return jwt.sign(
    { 
      id: user._id, 
      email: user.email, 
      role: user.role 
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

// Verify JWT token for HTTP requests
export const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') 
      ? authHeader.substring(7) 
      : null;

    if (!token) {
      return res.status(401).json({ 
        message: 'Access token is required' 
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-passwordHash');
    
    if (!user) {
      return res.status(401).json({ 
        message: 'Invalid token - user not found' 
      });
    }

    if (!user.isActive) {
      return res.status(401).json({ 
        message: 'Account is deactivated' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        message: 'Token has expired' 
      });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        message: 'Invalid token' 
      });
    }
    
    return res.status(500).json({ 
      message: 'Token verification failed' 
    });
  }
};

// Verify JWT token for Socket.IO connections
export const verifySocketToken = (token, callback) => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    User.findById(decoded.id).select('-passwordHash')
      .then(user => {
        if (!user || !user.isActive) {
          return callback(new Error('Invalid token or inactive user'));
        }
        callback(null, user);
      })
      .catch(err => callback(err));
  } catch (error) {
    callback(error);
  }
};

// Role-based authorization middleware
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        message: 'Authentication required' 
      });
    }

    if (!roles.includes(req.user.role)) {
      // Log unauthorized access attempt
      AuditLog.createLog({
        userId: req.user._id,
        action: 'system_access',
        details: { 
          attemptedRole: roles, 
          userRole: req.user.role,
          endpoint: req.originalUrl 
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'warning',
        success: false,
        errorMessage: 'Insufficient permissions'
      });

      return res.status(403).json({ 
        message: 'Insufficient permissions' 
      });
    }

    next();
  };
};

// Middleware to create audit logs for requests
export const auditMiddleware = (action) => {
  return async (req, res, next) => {
    const startTime = Date.now();
    
    // Store original send function
    const originalSend = res.send;
    
    // Override send function to capture response
    res.send = function(data) {
      const duration = Date.now() - startTime;
      const success = res.statusCode < 400;
      
      // If there is no authenticated user, skip audit logging.
      // Public routes like login/register handle their own audit logs explicitly.
      if (!req.user || !req.user._id) {
        return originalSend.call(this, data);
      }

      // Create audit log
      const logData = {
        userId: req.user?._id,
        action,
        reportId: req.params.reportId || req.body.reportId,
        targetUserId: req.params.userId || req.body.userId,
        details: {
          method: req.method,
          url: req.originalUrl,
          statusCode: res.statusCode,
          responseSize: data ? data.length : 0
        },
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.get('User-Agent'),
        severity: success ? 'info' : 'error',
        success,
        duration
      };

      if (!success && data) {
        try {
          const responseData = JSON.parse(data);
          logData.errorMessage = responseData.message || 'Unknown error';
        } catch (e) {
          logData.errorMessage = 'Parse error in response';
        }
      }

      AuditLog.createLog(logData).catch(err => {
        console.error('Failed to create audit log:', err);
      });

      // Call original send
      originalSend.call(this, data);
    };

    next();
  };
};

// Middleware to check if user owns the resource or has admin privileges
export const checkResourceOwnership = (resourceField = 'uploaderId') => {
  return (req, res, next) => {
    // Admins can access any resource
    if (req.user.role === 'admin') {
      return next();
    }

    // Check if resource belongs to user
    const resourceId = req.params.id || req.params.reportId;
    if (!resourceId) {
      return res.status(400).json({ 
        message: 'Resource ID is required' 
      });
    }

    // This will be checked in the route handler with the actual resource
    req.checkOwnership = { field: resourceField };
    next();
  };
};

// Rate limiting for sensitive operations
export const sensitiveOperationLimit = (windowMs = 15 * 60 * 1000, max = 5, getKey) => {
  // Allow env overrides and full disable when max <= 0
  const envWindowMs = Number.parseInt(process.env.SENSITIVE_LIMIT_WINDOW_MS || '');
  const envMax = Number.parseInt(process.env.SENSITIVE_LIMIT_MAX || '');
  const effectiveWindowMs = Number.isFinite(envWindowMs) ? envWindowMs : windowMs;
  const effectiveMax = Number.isFinite(envMax) ? envMax : max;

  // If disabled via env, no limiting
  if (!Number.isFinite(effectiveMax) || effectiveMax <= 0) {
    return (_req, _res, next) => next();
  }

  const attempts = new Map();

  return (req, res, next) => {
    const derivedKey = typeof getKey === 'function'
      ? getKey(req)
      : `${req.ip}-${req.user?._id}`;
    const now = Date.now();
    const windowStart = now - effectiveWindowMs;

    // Clean up old entries
    for (const [k, timestamps] of attempts.entries()) {
      attempts.set(k, timestamps.filter(t => t > windowStart));
      if (attempts.get(k).length === 0) {
        attempts.delete(k);
      }
    }

    // Check current attempts
    const userAttempts = attempts.get(derivedKey) || [];
    if (userAttempts.length >= effectiveMax) {
      return res.status(429).json({
        message: 'Too many attempts. Please try again later.',
        retryAfter: Math.ceil((userAttempts[0] + effectiveWindowMs - now) / 1000)
      });
    }

    // Add current attempt
    userAttempts.push(now);
    attempts.set(derivedKey, userAttempts);

    next();
  };
};

export default {
  generateToken,
  authenticateToken,
  verifySocketToken,
  authorize,
  auditMiddleware,
  checkResourceOwnership,
  sensitiveOperationLimit
};
