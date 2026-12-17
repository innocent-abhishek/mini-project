import { generateObjectIdHex, query } from '../database/database';

export interface IAuditLog {
  _id: string;
  id: string;
  actorId?: string;
  action: string;
  targetId?: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

export const AuditLog = {
  async create(data: {
    actorId?: string;
    action: string;
    targetId?: string;
    timestamp?: Date;
    metadata?: Record<string, unknown>;
  }): Promise<IAuditLog> {
    const id = generateObjectIdHex();
    const ts = data.timestamp || new Date();
    const res = await query(
      `INSERT INTO audit_logs (id, actor_id, action, target_id, timestamp, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        id,
        data.actorId ? String(data.actorId) : null,
        data.action,
        data.targetId ? String(data.targetId) : null,
        ts,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ]
    );
    const row = res.rows[0];
    return {
      _id: row.id,
      id: row.id,
      actorId: row.actor_id ?? undefined,
      action: row.action,
      targetId: row.target_id ?? undefined,
      timestamp: new Date(row.timestamp),
      metadata: row.metadata ?? undefined,
    };
  },

  async countDocuments(): Promise<number> {
    const res = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM audit_logs');
    return parseInt(res.rows[0]?.count || '0', 10);
  },
};
