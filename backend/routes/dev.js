import express from 'express';
import { seedDefaultUsers } from '../utils/seed.js';
import User from '../models/User.js';

const router = express.Router();

// POST /api/dev/seed - seed demo users (dev only)
router.post('/seed', async (req, res) => {
  try {
    await seedDefaultUsers();
    const count = await User.countDocuments();
    res.json({ message: 'Seeding complete', userCount: count });
  } catch (error) {
    res.status(500).json({ message: 'Seeding failed', error: error.message });
  }
});

export default router;

