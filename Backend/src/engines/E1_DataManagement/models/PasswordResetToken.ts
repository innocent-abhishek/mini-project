import { generateObjectIdHex, query } from '../database/database';

export interface IPasswordResetToken {
  _id: string;
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  createdAt: Date;
  save: () => Promise<IPasswordResetToken>;
}

function hydrateToken(row: any): IPasswordResetToken {
  const token: IPasswordResetToken = {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: new Date(row.expires_at),
    usedAt: row.used_at ? new Date(row.used_at) : undefined,
    createdAt: new Date(row.created_at),
    async save() {
      await query(
        `UPDATE password_reset_tokens SET used_at = $2, updated_at = NOW() WHERE id = $1`,
        [token._id, token.usedAt ?? null]
      );
      return token;
    },
  };
  return token;
}

export const PasswordResetToken = {
  async create(data: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<IPasswordResetToken> {
    const id = generateObjectIdHex();
    const res = await query(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, String(data.userId), data.tokenHash, data.expiresAt]
    );
    return hydrateToken(res.rows[0]);
  },

  async findOne(filter: { tokenHash?: string; usedAt?: null }): Promise<IPasswordResetToken | null> {
    const conditions: string[] = [];
    const params: any[] = [];

    if (filter.tokenHash !== undefined) {
      params.push(filter.tokenHash);
      conditions.push(`token_hash = $${params.length}`);
    }
    if (filter.usedAt === null) {
      conditions.push('used_at IS NULL');
    }

    if (conditions.length === 0) return null;

    const res = await query(
      `SELECT * FROM password_reset_tokens WHERE ${conditions.join(' AND ')} LIMIT 1`,
      params
    );
    return res.rows[0] ? hydrateToken(res.rows[0]) : null;
  },

  async deleteOne(filter: { _id?: string; id?: string }): Promise<void> {
    const id = filter._id || filter.id;
    if (!id) return;
    await query('DELETE FROM password_reset_tokens WHERE id = $1', [String(id)]);
  },

  async deleteMany(filter: { userId?: string; usedAt?: null } = {}): Promise<void> {
    const conditions: string[] = [];
    const params: any[] = [];

    if (filter.userId !== undefined) {
      params.push(String(filter.userId));
      conditions.push(`user_id = $${params.length}`);
    }
    if (filter.usedAt === null) {
      conditions.push('used_at IS NULL');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    await query(`DELETE FROM password_reset_tokens ${whereSql}`, params);
  },
};
