import express from 'express';
import joi from 'joi';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import { authorize, auditMiddleware, sensitiveOperationLimit } from '../middleware/auth.js';

const router = express.Router();

// Validation schemas
const createUserSchema = joi.object({
  name: joi.string().min(2).max(100).required(),
  email: joi.string().email().required(),
  password: joi.string().min(6).required(),
  role: joi.string().valid('tester', 'doctor', 'admin').required(),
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

const updateUserSchema = joi.object({
  name: joi.string().min(2).max(100).optional(),
  email: joi.string().email().optional(),
  role: joi.string().valid('tester', 'doctor', 'admin').optional(),
  phoneNumber: joi.string().optional(),
  specialization: joi.string().optional(),
  licenseNumber: joi.string().optional(),
  isActive: joi.boolean().optional()
});

// @route   GET /api/users
// @desc    Get all users (Admin only)
// @access  Private (Admin)
router.get('/', 
  authorize('admin'),
  auditMiddleware('view_user'),
  async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;
      
      let query = {};
      
      // Apply filters
      if (req.query.role) {
        query.role = req.query.role;
      }
      
      if (req.query.isActive !== undefined) {
        query.isActive = req.query.isActive === 'true';
      }
      
      if (req.query.search) {
        query.$or = [
          { name: { $regex: req.query.search, $options: 'i' } },
          { email: { $regex: req.query.search, $options: 'i' } }
        ];
      }

      const users = await User.find(query)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      const total = await User.countDocuments(query);

      res.json({
        users,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch users',
        error: error.message
      });
    }
  }
);

// @route   GET /api/users/:id
// @desc    Get a specific user
// @access  Private (Admin or Self)
router.get('/:id',
  auditMiddleware('view_user'),
  async (req, res) => {
    try {
      // Users can only view their own profile, admins can view any
      if (req.user.role !== 'admin' && req.user._id.toString() !== req.params.id) {
        return res.status(403).json({
          message: 'Access denied'
        });
      }

      const user = await User.findById(req.params.id).select('-passwordHash');
      
      if (!user) {
        return res.status(404).json({
          message: 'User not found'
        });
      }

      res.json({ user });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch user',
        error: error.message
      });
    }
  }
);

// @route   POST /api/users
// @desc    Create a new user (Admin only)
// @access  Private (Admin)
router.post('/',
  authorize('admin'),
  sensitiveOperationLimit(),
  auditMiddleware('create_user'),
  async (req, res) => {
    try {
      const { error, value } = createUserSchema.validate(req.body);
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

      // Log user creation
      await AuditLog.createLog({
        userId: req.user._id,
        action: 'create_user',
        targetUserId: user._id,
        details: { 
          role, 
          createdBy: req.user.name,
          creationMethod: 'admin_panel'
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'info',
        success: true
      });

      res.status(201).json({
        message: 'User created successfully',
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          specialization: user.specialization,
          licenseNumber: user.licenseNumber,
          isActive: user.isActive,
          createdAt: user.createdAt
        }
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to create user',
        error: error.message
      });
    }
  }
);

// @route   PUT /api/users/:id
// @desc    Update a user
// @access  Private (Admin or Self for limited fields)
router.put('/:id',
  auditMiddleware('update_user'),
  async (req, res) => {
    try {
      const isAdmin = req.user.role === 'admin';
      const isSelf = req.user._id.toString() === req.params.id;

      if (!isAdmin && !isSelf) {
        return res.status(403).json({
          message: 'Access denied'
        });
      }

      const { error, value } = updateUserSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          message: 'Validation error',
          details: error.details.map(d => d.message)
        });
      }

      // Non-admin users can only update limited fields
      const allowedFields = isAdmin 
        ? Object.keys(value)
        : ['name', 'phoneNumber', 'specialization']; // Users can't change their role, email, or active status

      const updates = {};
      allowedFields.forEach(field => {
        if (value[field] !== undefined) {
          updates[field] = value[field];
        }
      });

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({
          message: 'No valid fields to update'
        });
      }

      // Check if email is being changed and if it already exists
      if (updates.email) {
        const existingUser = await User.findOne({ 
          email: updates.email.toLowerCase(),
          _id: { $ne: req.params.id }
        });
        if (existingUser) {
          return res.status(400).json({
            message: 'Email already exists'
          });
        }
        updates.email = updates.email.toLowerCase();
      }

      const user = await User.findByIdAndUpdate(
        req.params.id,
        updates,
        { new: true, runValidators: true }
      ).select('-passwordHash');

      if (!user) {
        return res.status(404).json({
          message: 'User not found'
        });
      }

      // Log user update
      await AuditLog.createLog({
        userId: req.user._id,
        action: 'update_user',
        targetUserId: user._id,
        details: { 
          updatedFields: Object.keys(updates),
          updatedBy: req.user.name,
          isSelfUpdate: isSelf
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'info',
        success: true
      });

      res.json({
        message: 'User updated successfully',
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
        message: 'Failed to update user',
        error: error.message
      });
    }
  }
);

// @route   DELETE /api/users/:id
// @desc    Delete a user (Admin only)
// @access  Private (Admin)
router.delete('/:id',
  authorize('admin'),
  sensitiveOperationLimit(15 * 60 * 1000, 3), // 3 deletions per 15 minutes
  auditMiddleware('delete_user'),
  async (req, res) => {
    try {
      // Prevent admin from deleting themselves
      if (req.user._id.toString() === req.params.id) {
        return res.status(400).json({
          message: 'Cannot delete your own account'
        });
      }

      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          message: 'User not found'
        });
      }

      await User.findByIdAndDelete(req.params.id);

      // Log user deletion
      await AuditLog.createLog({
        userId: req.user._id,
        action: 'delete_user',
        targetUserId: user._id,
        details: { 
          deletedUser: {
            name: user.name,
            email: user.email,
            role: user.role
          },
          deletedBy: req.user.name
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'warning',
        success: true
      });

      res.json({
        message: 'User deleted successfully'
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to delete user',
        error: error.message
      });
    }
  }
);

// @route   POST /api/users/:id/toggle-active
// @desc    Toggle user active status (Admin only)
// @access  Private (Admin)
router.post('/:id/toggle-active',
  authorize('admin'),
  auditMiddleware('update_user'),
  async (req, res) => {
    try {
      // Prevent admin from deactivating themselves
      if (req.user._id.toString() === req.params.id) {
        return res.status(400).json({
          message: 'Cannot change your own active status'
        });
      }

      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          message: 'User not found'
        });
      }

      user.isActive = !user.isActive;
      await user.save();

      // Log status change
      await AuditLog.createLog({
        userId: req.user._id,
        action: 'update_user',
        targetUserId: user._id,
        details: { 
          action: user.isActive ? 'activated' : 'deactivated',
          changedBy: req.user.name
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        severity: 'info',
        success: true
      });

      res.json({
        message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
        isActive: user.isActive
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to toggle user status',
        error: error.message
      });
    }
  }
);

// @route   GET /api/users/stats/overview
// @desc    Get user statistics (Admin only)
// @access  Private (Admin)
router.get('/stats/overview',
  authorize('admin'),
  async (req, res) => {
    try {
      const stats = await Promise.all([
        // Total users
        User.countDocuments({}),
        
        // Users by role
        User.aggregate([
          { $group: { _id: '$role', count: { $sum: 1 } } }
        ]),
        
        // Active vs inactive users
        User.aggregate([
          { $group: { _id: '$isActive', count: { $sum: 1 } } }
        ]),
        
        // Recent users (last 30 days)
        User.countDocuments({
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }),
        
        // Users with recent login (last 7 days)
        User.countDocuments({
          lastLogin: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        })
      ]);

      res.json({
        totalUsers: stats[0],
        usersByRole: stats[1],
        usersByStatus: stats[2],
        recentUsers: stats[3],
        activeUsers: stats[4]
      });
    } catch (error) {
      res.status(500).json({
        message: 'Failed to fetch user statistics',
        error: error.message
      });
    }
  }
);

export default router;
