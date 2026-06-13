import { Router } from 'express';
import {
  getProfile,
  updateProfile,
  updateProfileValidation,
  uploadProfilePicture,
  searchUsers,
  getEventContacts,
} from '../controllers/userController';
import { authenticateToken } from '../middleware/auth';
import { upload } from '../middleware/upload';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Search users
router.get('/search', searchUsers);

// Get users attending the same events (for chat)
router.get('/event-contacts', getEventContacts);

// Get user profile by ID
router.get('/:userId', getProfile);

// Update own profile
router.put('/profile', updateProfileValidation, updateProfile);

// Upload profile picture
router.post('/profile/picture', upload.single('profile_picture'), uploadProfilePicture);

export default router;
