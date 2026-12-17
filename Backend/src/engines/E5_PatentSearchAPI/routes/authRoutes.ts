import { Router } from 'express';
import {
  register,
  login,
  logout,
  refreshTokens,
  verifyEmail,
  resendVerification,
  forgotPassword,
  getForgotPasswordQuestions,
  verifySecurityAnswers,
  resetPassword,
  getMe,
  getSecurityQuestionsStatus,
  updateSecurityQuestions,
} from '../controllers/authController';
import { authenticate } from '../middleware/authenticate';
import rateLimit from 'express-rate-limit';

const router = Router();

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skip: () => process.env.NODE_ENV === 'test',
  message: { success: false, message: 'Too many attempts from this IP. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const strictLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  skip: () => process.env.NODE_ENV === 'test',
  message: { success: false, message: 'Too many attempts from this IP. Please try again in 1 hour.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  skip: () => process.env.NODE_ENV === 'test',
  message: { success: false, message: 'Too many registrations from this IP. Please try again in 1 hour.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public routes
router.post('/register', registerLimiter, register);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.post('/refresh', refreshTokens);
router.get('/verify-email', verifyEmail);
router.post('/resend-verification', authLimiter, resendVerification);
router.post('/forgot-password', strictLimiter, forgotPassword);
router.post('/forgot-password/questions', strictLimiter, getForgotPasswordQuestions);
router.post('/forgot-password/verify-answers', strictLimiter, verifySecurityAnswers);
router.post('/reset-password', strictLimiter, resetPassword);

// Protected routes
router.get('/me', authenticate, getMe);
router.get('/security-questions', authenticate, getSecurityQuestionsStatus);
router.put('/security-questions', authenticate, updateSecurityQuestions);

export default router;
