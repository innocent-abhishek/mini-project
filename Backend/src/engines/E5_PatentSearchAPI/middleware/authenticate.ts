import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../services/authService';
import { User } from '../../E1_DataManagement/models/User';
import { logger } from '../../../shared/utils/logger';

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
    email: string;
  };
}

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.cookies?.accessToken;
    if (!token) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    const payload = verifyAccessToken(token);

    // Verify user still exists and is active
    const user = await User.findById(payload.userId);
    if (!user || user.accountStatus === 'DISABLED' || user.accountStatus === 'SUSPENDED') {
      res.status(401).json({ success: false, message: 'Account unavailable' });
      return;
    }

    req.user = {
      userId: payload.userId,
      role: user.role,
      email: payload.email,
    };
    next();
  } catch (error) {
    logger.debug('Authentication failed:', error);
    res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }
};

export const requireRole = (roles: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: 'Insufficient permissions' });
      return;
    }
    next();
  };
};
