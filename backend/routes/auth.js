import express from 'express';
import bcrypt from 'bcryptjs';
import joi from 'joi';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken, authenticateToken, auditMiddleware, sensitiveOperationLimit } from '../middleware/auth.js';

// Never let audit logging break auth flows
const safeCreateLog = async (data) => {
  try { await AuditLog.createLog(data); } catch (err) { console.error('Audit log error:', err?.message || err); }
};

const router = express.Router();

// Validation schemas
const registerSchema = joi.object({
  name: joi.string().min(2).max(100).required(),
  email: joi.string().email().required(),
  password: joi.string().min(6).required(),
  role: joi.string().valid('tester', 'doctor').default('tester'),
  phoneNumber: joi.string().optional(),
  specialization: joi.string().when('role', {
    is: 'doctor',
    then: joi.required(),
    otherwise: joi.optional()
  }),
  licenseNumber: joi.string().when('role', {
    is: 'doctor',
    then: joi.required(),
    otherwise: joi.optional()
  })
});

const loginSchema = joi.object({
  email: joi.string().email().required(),
  password: joi.string().required()
});

const changePasswordSchema = joi.object({
  currentPassword: joi.string().required(),
  newPassword: joi.string().min(6).required()
});

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public (but only admins can create admin accounts)
router.post('/register', auditMiddleware('create_user'), async (req, res) => {
  try {
    const { error, value } = registerSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        message: 'Validation error',
        details: error.details.map(d => d.message)
      });
    }

    const { name, email, password, role, phoneNumber, specialization, licenseNumber } = value;

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        message: 'User already exists with this email'
      });
    }

    // Create new user
    const user = new User({
      name,
      email: email.toLowerCase(),
      passwordHash: password, // Will be hashed by pre-save middleware
      role,
      phoneNumber,
      specialization,
      licenseNumber
    });

    await user.save();

    // Generate token
    const token = generateToken(user);

    // Log successful registration
    await safeCreateLog({
      userId: user._id,
      action: 'create_user',
      targetUserId: user._id,
      details: { role, registrationMethod: 'self' },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      severity: 'info',
      success: true
    });

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        specialization: user.specialization,
        licenseNumber: user.licenseNumber
      }
    });
  } catch (error) {
    res.status(500).json({
      message: 'Registration failed',
      error: error.message
    });
  }
});

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
// Use rate limiter keyed by email+IP in development to avoid shared IP lockouts
router.post('/login', sensitiveOperationLimit(15 * 60 * 1000, 5, (req) => {
  const email = (req.body?.email || '').toLowerCase();
  return `${req.ip}-${email}`;
}), auditMiddleware('login'), async (req, res) => {
  try {
    const { error, value } = loginSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        message: 'Validation error',
        details: error.details.map(d => d.message)
      });
    }

    const { email, password } = value;

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Log failed login attempt
      await safeCreateLog({
        userId: null,
        action: 'failed_login',
        details: { email, reason: 'user_not_found' },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'warning',
        success: false,
        errorMessage: 'Invalid credentials'
      });

      return res.status(401).json({
        message: 'Invalid credentials'
      });
    }

    // Check if account is active
    if (!user.isActive) {
      await safeCreateLog({
        userId: user._id,
        action: 'failed_login',
        details: { email, reason: 'account_inactive' },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'warning',
        success: false,
        errorMessage: 'Account is deactivated'
      });

      return res.status(401).json({
        message: 'Account is deactivated'
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      await safeCreateLog({
        userId: user._id,
        action: 'failed_login',
        details: { email, reason: 'invalid_password' },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'warning',
        success: false,
        errorMessage: 'Invalid credentials'
      });

      return res.status(401).json({
        message: 'Invalid credentials'
      });
    }

    // Update last login
    await user.updateLastLogin();

    // Generate token
    const token = generateToken(user);

    // Log successful login
    await safeCreateLog({
      userId: user._id,
      action: 'login',
      details: { loginMethod: 'email_password' },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      severity: 'info',
      success: true
    });

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        specialization: user.specialization,
        licenseNumber: user.licenseNumber,
        lastLogin: user.lastLogin
      }
    });
  } catch (error) {
    res.status(500).json({
      message: 'Login failed',
      error: error.message
    });
  }
});

// @route   POST /api/auth/logout
// @desc    Logout user (client-side token removal)
// @access  Private
router.post('/logout', authenticateToken, auditMiddleware('logout'), async (req, res) => {
  try {
    await AuditLog.createLog({
      userId: req.user._id,
      action: 'logout',
      details: {},
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      severity: 'info',
      success: true
    });

    res.json({
      message: 'Logout successful'
    });
  } catch (error) {
    res.status(500).json({
      message: 'Logout failed',
      error: error.message
    });
  }
});

// @route   GET /api/auth/me
// @desc    Get current user profile
// @access  Private
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-passwordHash');
    
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phoneNumber: user.phoneNumber,
        specialization: user.specialization,
        licenseNumber: user.licenseNumber,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({
      message: 'Failed to get user profile',
      error: error.message
    });
  }
});

// @route   PUT /api/auth/change-password
// @desc    Change user password
// @access  Private
router.put('/change-password', 
  authenticateToken, 
  sensitiveOperationLimit(15 * 60 * 1000, 3), // 3 attempts per 15 minutes
  auditMiddleware('change_password'), 
  async (req, res) => {
    try {
      const { error, value } = changePasswordSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      const { currentPassword, newPassword } = value;

      // Get user with password
      const user = await User.findById(req.user._id);
      
      // Verify current password
      const isCurrentPasswordValid = await user.comparePassword(currentPassword);
      if (!isCurrentPasswordValid) {
        return res.status(400).json({
          message: 'Current password is incorrect'
        });
      }

      // Update password
      user.passwordHash = newPassword; // Will be hashed by pre-save middleware
      await user.save();

      res.json({
        message: 'Password changed successfully'
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to change password',
        error: error.message
      });
    }
  }
);

// @route   PUT /api/auth/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', authenticateToken, auditMiddleware('update_profile'), async (req, res) => {
  try {
    const allowedFields = ['name', 'phoneNumber'];
    if (req.user.role === 'doctor') {
      allowedFields.push('specialization');
    }

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'No valid fields to update'
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    ).select('-passwordHash');

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phoneNumber: user.phoneNumber,
        specialization: user.specialization,
        licenseNumber: user.licenseNumber,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({
      message: 'Failed to update profile',
      error: error.message
    });
  }
});

export default router;
