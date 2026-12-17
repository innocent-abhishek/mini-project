import { generateObjectIdHex, isValidId, query } from '../database/database';

export interface IRefreshSession {
  _id: string;
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deviceMetadata?: {
    userAgent?: string;
    ip?: string;
  };
  save: () => Promise<IRefreshSession>;
}

function hydrateSession(row: any): IRefreshSession {
  const session: IRefreshSession = {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: new Date(row.expires_at),
    revokedAt: row.revoked_at ? new Date(row.revoked_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    deviceMetadata: row.device_metadata ?? undefined,
    async save() {
      const res = await query(
        `UPDATE refresh_sessions
         SET revoked_at = $2, expires_at = $3, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [session._id, session.revokedAt ?? null, session.expiresAt]
      );
      if (res.rows[0]) {
        session.updatedAt = new Date(res.rows[0].updated_at);
      }
      return session;
    },
  };
  return session;
}

export const RefreshSession = {
  async create(data: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    deviceMetadata?: { userAgent?: string; ip?: string };
  }): Promise<IRefreshSession> {
    const id = generateObjectIdHex();
    const res = await query(
      `INSERT INTO refresh_sessions (id, user_id, token_hash, expires_at, device_metadata)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        id,
        String(data.userId),
        data.tokenHash,
        data.expiresAt,
        data.deviceMetadata ? JSON.stringify(data.deviceMetadata) : null,
      ]
    );
    return hydrateSession(res.rows[0]);
  },

  async findOne(filter: { tokenHash?: string; userId?: string }): Promise<IRefreshSession | null> {
    const conditions: string[] = [];
    const params: any[] = [];
    if (filter.tokenHash !== undefined) {
      params.push(filter.tokenHash);
      conditions.push(`token_hash = $${params.length}`);
    }
    if (filter.userId !== undefined) {
      params.push(String(filter.userId));
      conditions.push(`user_id = $${params.length}`);
    }
    if (conditions.length === 0) return null;

    const res = await query(
      `SELECT * FROM refresh_sessions WHERE ${conditions.join(' AND ')} LIMIT 1`,
      params
    );
    return res.rows[0] ? hydrateSession(res.rows[0]) : null;
  },

  async findOneAndUpdate(
    filter: { tokenHash: string },
    update: { revokedAt: Date }
  ): Promise<IRefreshSession | null> {
    const res = await query(
      `UPDATE refresh_sessions
       SET revoked_at = $2, updated_at = NOW()
       WHERE token_hash = $1
       RETURNING *`,
      [filter.tokenHash, update.revokedAt]
    );
    return res.rows[0] ? hydrateSession(res.rows[0]) : null;
  },

  async updateMany(
    filter: { userId?: string; revokedAt?: null },
    update: { revokedAt: Date }
  ): Promise<void> {
    const conditions: string[] = [];
    const params: any[] = [update.revokedAt];

    if (filter.userId !== undefined) {
      params.push(String(filter.userId));
      conditions.push(`user_id = $${params.length}`);
    }
    if (filter.revokedAt === null) {
      conditions.push('revoked_at IS NULL');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    await query(
      `UPDATE refresh_sessions SET revoked_at = $1, updated_at = NOW() ${whereSql}`,
      params
    );
  },

  async findByIdAndDelete(id: string): Promise<void> {
    if (!id || !isValidId(id)) return;
    await query('DELETE FROM refresh_sessions WHERE id = $1', [id]);
  },

  async countDocuments(filter: { revokedAt?: null } = {}): Promise<number> {
    const whereSql = filter.revokedAt === null ? 'WHERE revoked_at IS NULL' : '';
    const res = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM refresh_sessions ${whereSql}`
    );
    return parseInt(res.rows[0]?.count || '0', 10);
  },

  async deleteMany(filter: { userId?: string } = {}): Promise<void> {
    if (filter.userId !== undefined) {
      await query('DELETE FROM refresh_sessions WHERE user_id = $1', [String(filter.userId)]);
      return;
    }
    await query('DELETE FROM refresh_sessions');
  },
};
