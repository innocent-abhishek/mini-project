import { generateObjectIdHex, query } from '../database/database';

export interface IEmailVerificationToken {
  _id: string;
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

function hydrateToken(row: any): IEmailVerificationToken {
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: new Date(row.expires_at),
    createdAt: new Date(row.created_at),
  };
}

export const EmailVerificationToken = {
  async create(data: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<IEmailVerificationToken> {
    const id = generateObjectIdHex();
    const res = await query(
      `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, String(data.userId), data.tokenHash, data.expiresAt]
    );
    return hydrateToken(res.rows[0]);
  },

  async findOne(filter: {
    tokenHash?: string;
    userId?: string;
    createdAt?: { $gte: Date };
  }): Promise<IEmailVerificationToken | null> {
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
    if (filter.createdAt?.$gte) {
      params.push(filter.createdAt.$gte);
      conditions.push(`created_at >= $${params.length}`);
    }

    if (conditions.length === 0) return null;

    const res = await query(
      `SELECT * FROM email_verification_tokens WHERE ${conditions.join(' AND ')} LIMIT 1`,
      params
    );
    return res.rows[0] ? hydrateToken(res.rows[0]) : null;
  },

  async deleteOne(filter: { _id?: string; id?: string }): Promise<void> {
    const id = filter._id || filter.id;
    if (!id) return;
    await query('DELETE FROM email_verification_tokens WHERE id = $1', [String(id)]);
  },

  async deleteMany(filter: { userId?: string } = {}): Promise<void> {
    if (filter.userId !== undefined) {
      await query('DELETE FROM email_verification_tokens WHERE user_id = $1', [String(filter.userId)]);
      return;
    }
    await query('DELETE FROM email_verification_tokens');
  },
};
