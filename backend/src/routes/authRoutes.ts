import { Router } from 'express';
import passport from 'passport';
import {
  signup,
  signupValidation,
  login,
  loginValidation,
  linkedinCallback,
  getMe,
} from '../controllers/authController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Traditional signup/login
router.post('/signup', signupValidation, signup);
router.post('/login', loginValidation, login);

// LinkedIn OAuth
router.get(
  '/linkedin',
  passport.authenticate('linkedin', { session: false })
);

router.get(
  '/linkedin/callback',
  passport.authenticate('linkedin', { session: false, failureRedirect: '/login' }),
  linkedinCallback
);

// Get current user (protected route)
router.get('/me', authenticateToken, getMe);

export default router;
