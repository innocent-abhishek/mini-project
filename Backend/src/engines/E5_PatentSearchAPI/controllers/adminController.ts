import { Response, NextFunction } from 'express';
import { isValidId } from '../../E1_DataManagement/database/database';
import { User } from '../../E1_DataManagement/models/User';
import { createAuditLog } from '../../../shared/utils/auditLog';
import { revokeAllUserSessions } from '../services/authService';
import { AuthenticatedRequest } from '../middleware/authenticate';
import { searchIndexService } from '../../E2_IndexingMapping/indexService';
import { SearchIndexMeta } from '../../E1_DataManagement/models/SearchIndex';
import { workerPool } from '../../E4_MultiProcessCommunication/workerPool';

// GET /api/admin/worker-pool/status
export const getWorkerPoolStatus = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const stats = workerPool.getStats();
    res.json({
      success: true,
      data: {
        ...stats,
        maxWorkers: workerPool.getMaxWorkers(),
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/search-index/status
export const getSearchIndexStatus = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const memoryStatus = searchIndexService.getStatus();
    const meta = await SearchIndexMeta.findOne().sort({ buildTimestamp: -1 }).lean();

    res.json({
      success: true,
      data: {
        ...memoryStatus,
        lastBuild: meta
          ? {
              version: meta.indexVersion,
              status: meta.buildStatus,
              documentCount: meta.documentCount,
              totalTerms: meta.totalTerms,
              timestamp: meta.buildTimestamp,
              durationMs: meta.lastBuildDurationMs,
              error: meta.buildError,
            }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/search-index/rebuild
export const rebuildSearchIndex = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const status = searchIndexService.getStatus();
    if (status.isBuilding) {
      res.status(409).json({
        success: false,
        message: 'Search index build is already in progress.',
      });
      return;
    }

    // Trigger async index build so HTTP response returns promptly
    searchIndexService
      .buildIndex({ force: true })
      .then((result) => {
        createAuditLog('SEARCH_INDEX_REBUILT', {
          actorId: req.user?.userId,
          metadata: result,
        });
      })
      .catch(() => {
        // logged internally
      });

    res.json({
      success: true,
      message: 'Inverted index rebuild initiated successfully in the background.',
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/users
export const listUsers = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const filter = {
      role: req.query.role ? String(req.query.role) : undefined,
      accountStatus: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    };

    const [users, total] = await Promise.all([
      User.listPaginated(filter, skip, limit),
      User.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/users/:id
export const getUserById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = req.params.id as string;
    if (!id || !isValidId(id)) {
      res.status(400).json({ success: false, message: 'Invalid user ID' });
      return;
    }

    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/users/:id/status
export const updateUserStatus = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { status, reason } = req.body;

    const validStatuses = ['ACTIVE', 'SUSPENDED', 'DISABLED'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
      return;
    }

    if (!id || !isValidId(id)) {
      res.status(400).json({ success: false, message: 'Invalid user ID' });
      return;
    }

    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    // Prevent admin from disabling themselves
    if (user._id.toString() === req.user?.userId) {
      res.status(400).json({ success: false, message: 'You cannot change your own account status.' });
      return;
    }

    const previousStatus = user.accountStatus;
    user.accountStatus = status;
    await user.save();

    // Revoke sessions if suspending or disabling
    if (status === 'SUSPENDED' || status === 'DISABLED') {
      await revokeAllUserSessions(user._id);
    }

    await createAuditLog('ADMIN_USER_STATUS_CHANGED', {
      actorId: req.user?.userId as string,
      targetId: user._id,
      metadata: { previousStatus, newStatus: status, reason },
    });

    res.json({ success: true, message: `User status updated to ${status}`, data: { id: user._id, accountStatus: user.accountStatus } });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/stats
export const getStats = async (_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const stats = await User.getStats();

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};
