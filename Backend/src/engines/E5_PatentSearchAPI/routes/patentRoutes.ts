import { Router } from 'express';
import {
  listPatents,
  optimalSearchPatents,
  multiProcessSearchPatents,
  getPublicSearchPerformance,
  getFilterOptions,
  getPatentById,
  spellCheckPatents,
} from '../controllers/patentController';
import { authenticate } from '../middleware/authenticate';
import rateLimit from 'express-rate-limit';

const router = Router();

// Public, unauthenticated search performance dashboard endpoint
router.get('/public/search-performance', getPublicSearchPerformance);

// Spelling detection & correction suggestion endpoint (available across all roles)
const spellCheckLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1200, // Higher ceiling to support debounced interactive typing
  message: { success: false, message: 'Too many spelling check requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
router.get('/spellcheck', spellCheckLimiter, spellCheckPatents);

const patentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { success: false, message: 'Too many search requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// All patent search/view routes require authenticated session (any valid role: ADMIN, STUDENT, RESEARCHER, ATTORNEY)
router.use(authenticate, patentLimiter);

router.get('/filter-options', getFilterOptions);
router.get('/multiprocess', multiProcessSearchPatents);
router.get('/optimal', optimalSearchPatents);
router.get('/', listPatents);
router.get('/:id', getPatentById);

export default router;
