import dns from 'dns';
try {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch {}

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { env, validateEnv } from './shared/config/env';
import {
  connectDatabase,
  disconnectDatabase,
  getDatabaseName,
  isDatabaseConnected,
} from './engines/E1_DataManagement/database/database';
import { User } from './engines/E1_DataManagement/models/User';
import { RefreshSession } from './engines/E1_DataManagement/models/RefreshSession';
import { verifySmtpConnection } from './engines/E5_PatentSearchAPI/services/emailService';
import { logger } from './shared/utils/logger';
import { errorHandler } from './engines/E5_PatentSearchAPI/middleware/errorHandler';
import authRoutes from './engines/E5_PatentSearchAPI/routes/authRoutes';
import adminRoutes from './engines/E5_PatentSearchAPI/routes/adminRoutes';
import patentRoutes from './engines/E5_PatentSearchAPI/routes/patentRoutes';
import { getPublicSearchPerformance, spellCheckPatents } from './engines/E5_PatentSearchAPI/controllers/patentController';
import { searchIndexService } from './engines/E2_IndexingMapping/indexService';
import { spellingService } from './engines/E3_QueryRetrieval/spellingService';
import { workerPool } from './engines/E4_MultiProcessCommunication/workerPool';

// Validate environment variables on startup
validateEnv();

const app = express();

// Trust proxy (needed for rate limiting behind reverse proxy)
app.set('trust proxy', 1);

// Security middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  })
);

// CORS
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Cookie parser
app.use(cookieParser());

// HTTP request logging
app.use(
  morgan('combined', {
    stream: { write: (message: string) => logger.info(message.trim()) },
    skip: (req) => req.url === '/health',
  })
);

// Global rate limiter
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    skip: () => env.NODE_ENV === 'test',
    message: { success: false, message: 'Too many requests from this IP. Please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// Root API info
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'PatentFind API',
    status: 'ok',
    version: '1.0.0',
    health: '/health',
  });
});

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// Dev-only diagnostic endpoint — never expose in production
if (env.NODE_ENV !== 'production') {
  app.get('/api/dev/status', async (_req, res) => {
    try {
      const connected = isDatabaseConnected();
      const dbName = getDatabaseName();

      let userCount = 0;
      let sessionCount = 0;
      let pendingVerificationCount = 0;

      if (connected) {
        userCount = await User.countDocuments();
        sessionCount = await RefreshSession.countDocuments({ revokedAt: null });
        pendingVerificationCount = await User.countDocuments({ accountStatus: 'PENDING_VERIFICATION' });
      }

      res.json({
        success: true,
        database: {
          status: connected ? 'connected' : 'disconnected',
          connected,
          database: dbName,
        },
        collections: {
          users: userCount,
          activeSessions: sessionCount,
          pendingVerification: pendingVerificationCount,
        },
        environment: {
          nodeEnv: env.NODE_ENV,
          requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
          port: env.PORT,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: 'Diagnostic failed', error: err.message });
    }
  });
}

// API routes
app.get('/api/public/search-performance', getPublicSearchPerformance);
app.get('/api/public/spellcheck', spellCheckPatents);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/patents', patentRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Centralized error handler
app.use(errorHandler);

// Database connection + server start
const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();
    await verifySmtpConnection();
    // Initialize persistent inverted index and spelling service
    searchIndexService
      .initialize()
      .then(() => {
        spellingService.initialize().catch((err) => {
          logger.error('Failed to initialize spelling service:', err);
        });
      })
      .catch((err) => {
        logger.error('Failed to initialize search index:', err);
      });
    // Initialize child process search worker pool (non-blocking)
    workerPool.initialize().catch((err) => {
      logger.error('Failed to initialize search worker pool:', err);
    });
    app.listen(env.PORT, () => {
      logger.info(`PatentFind API server running on port ${env.PORT} [${env.NODE_ENV}]`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  await workerPool.shutdown().catch(() => {});
  await disconnectDatabase().catch(() => {});
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  await workerPool.shutdown().catch(() => {});
  await disconnectDatabase().catch(() => {});
  process.exit(0);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

if (env.NODE_ENV !== 'test') {
  startServer();
}

export default app;
