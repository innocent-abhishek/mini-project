import { Router } from 'express';
import multer from 'multer';
import {
  listUsers,
  getUserById,
  updateUserStatus,
  getStats,
  getSearchIndexStatus,
  rebuildSearchIndex,
  getWorkerPoolStatus,
} from '../controllers/adminController';
import {
  getPatentStats,
  getPatentMetadata,
  createPatent,
  validateCsv,
  importCsv,
  listPatents,
  optimalSearchPatents,
  multiProcessSearchPatents,
  getFilterOptions,
  getPatentById,
  deletePatent,
  spellCheckPatents,
} from '../controllers/patentController';
import { authenticate, requireRole } from '../middleware/authenticate';
import rateLimit from 'express-rate-limit';

const router = Router();

// Multer memory storage configuration for CSV upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB maximum file size
  },
  fileFilter: (_req, file, cb) => {
    // Check extension
    if (file.originalname.toLowerCase().endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only .csv files are supported'));
    }
  },
});

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { success: false, message: 'Too many admin requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// All admin routes require authentication and ADMIN role
router.use(authenticate, requireRole(['ADMIN']), adminLimiter);

// System & User Administration
router.get('/stats', getStats);
router.get('/users', listUsers);
router.get('/users/:id', getUserById);
router.patch('/users/:id/status', updateUserStatus);

// Patent Administration
router.get('/patents/stats', getPatentStats);
router.get('/patents/metadata', getPatentMetadata);
router.get('/patents/filter-options', getFilterOptions);
router.get('/patents/spellcheck', spellCheckPatents);
router.get('/patents/multiprocess', multiProcessSearchPatents);
router.get('/patents/optimal', optimalSearchPatents);
router.post('/patents/validate-csv', upload.single('file'), validateCsv);
router.post('/patents/import-csv', upload.single('file'), importCsv);
router.post('/patents', createPatent);
router.get('/patents', listPatents);
router.get('/patents/:id', getPatentById);
router.delete('/patents/:id', deletePatent);

// Inverted Index & Worker Pool Administration
router.get('/worker-pool/status', getWorkerPoolStatus);
router.get('/search-index/status', getSearchIndexStatus);
router.post('/search-index/rebuild', rebuildSearchIndex);

export default router;
