import { AuditLog } from '../../engines/E1_DataManagement/models/AuditLog';
import { logger } from './logger';

export const createAuditLog = async (
  action: string,
  options: {
    actorId?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
  } = {}
): Promise<void> => {
  try {
    await AuditLog.create({
      action,
      actorId: options.actorId ? String(options.actorId) : undefined,
      targetId: options.targetId ? String(options.targetId) : undefined,
      timestamp: new Date(),
      metadata: options.metadata,
    });
  } catch (error) {
    logger.error('Failed to create audit log:', { action, error });
  }
};
