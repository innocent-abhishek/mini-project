import { generateObjectIdHex, isValidId, query, withTransaction } from '../database/database';

export type UserRole = 'ADMIN' | 'STUDENT' | 'RESEARCHER' | 'ATTORNEY';
export type AccountStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DISABLED';

export interface IStudentDetails {
  universityName: string;
  universityEmail?: string;
  rollNumber: string;
  department: string;
  programme: 'DIPLOMA' | 'UNDERGRADUATE' | 'POSTGRADUATE' | 'DOCTORAL' | 'OTHER';
  yearOfStudy: number;
  expectedGraduationYear: number;
  areaOfInterest?: string;
}

export interface IResearcherDetails {
  institution: string;
  designation: 'RESEARCH_SCHOLAR' | 'RESEARCH_ASSISTANT' | 'RESEARCH_ASSOCIATE' | 'FACULTY' | 'INDEPENDENT_RESEARCHER' | 'OTHER';
  department: string;
  primaryDomain: string;
  secondaryInterests?: string[];
  orcidId?: string;
  institutionalEmail?: string;
  researchProfileUrl?: string;
  highestQualification: string;
}

export interface IAttorneyDetails {
  fullProfessionalName: string;
  jurisdiction: string;
  enrollmentNumber: string;
  registrationState: string;
  lawFirm?: string;
  designation: string;
  yearsOfExperience: number;
  practiceAreas: string[];
  professionalEmail: string;
  professionalProfileUrl?: string;
}

export interface ISecurityQuestionAnswer {
  question: string;
  answerHash: string;
}

export interface IUser {
  _id: string;
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  normalizedEmail: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  country: string;
  state: string;
  city: string;
  organization?: string;
  roleSpecificDetails?: IStudentDetails | IResearcherDetails | IAttorneyDetails;
  securityQuestions?: ISecurityQuestionAnswer[];
  recoveryAttempts?: number;
  isEmailVerified: boolean;
  accountStatus: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
  save: () => Promise<IUser>;
  toJSON: () => Record<string, any>;
}

function sanitizeUserObject(user: Record<string, any>): Record<string, any> {
  const copy: Record<string, any> = { ...user };
  delete copy.passwordHash;
  delete copy.save;
  delete copy.toJSON;
  if (Array.isArray(copy.securityQuestions)) {
    copy.securityQuestions = copy.securityQuestions.map((q: any) => ({
      question: q.question,
    }));
  }
  return copy;
}

function hydrateUser(row: any, secQuestions: ISecurityQuestionAnswer[] = []): IUser {
  const user: IUser = {
    _id: row.id,
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    normalizedEmail: row.normalized_email,
    phone: row.phone,
    passwordHash: row.password_hash,
    role: row.role,
    country: row.country,
    state: row.state,
    city: row.city,
    organization: row.organization ?? undefined,
    roleSpecificDetails: row.role_specific_details ?? undefined,
    securityQuestions: secQuestions,
    recoveryAttempts: row.recovery_attempts ?? 0,
    isEmailVerified: Boolean(row.is_email_verified),
    accountStatus: row.account_status,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at) : undefined,
    async save() {
      const updated = await withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE users SET
            first_name = $2,
            last_name = $3,
            email = $4,
            normalized_email = $5,
            phone = $6,
            password_hash = $7,
            role = $8,
            country = $9,
            state = $10,
            city = $11,
            organization = $12,
            role_specific_details = $13,
            recovery_attempts = $14,
            is_email_verified = $15,
            account_status = $16,
            last_login_at = $17,
            updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            user._id,
            user.firstName,
            user.lastName,
            user.email,
            user.normalizedEmail.toLowerCase().trim(),
            user.phone,
            user.passwordHash,
            user.role,
            user.country,
            user.state,
            user.city,
            user.organization ?? null,
            user.roleSpecificDetails ? JSON.stringify(user.roleSpecificDetails) : null,
            user.recoveryAttempts ?? 0,
            user.isEmailVerified,
            user.accountStatus,
            user.lastLoginAt ?? null,
          ]
        );

        if (Array.isArray(user.securityQuestions)) {
          await client.query('DELETE FROM user_security_questions WHERE user_id = $1', [user._id]);
          for (let i = 0; i < user.securityQuestions.length; i++) {
            const sq = user.securityQuestions[i];
            await client.query(
              `INSERT INTO user_security_questions (user_id, question, answer_hash, position)
               VALUES ($1, $2, $3, $4)`,
              [user._id, sq.question, sq.answerHash, i]
            );
          }
        }
        return res.rows[0];
      });

      if (updated) {
        user.updatedAt = new Date(updated.updated_at);
      }
      return user;
    },
    toJSON() {
      return sanitizeUserObject(user);
    },
  };

  return user;
}

async function fetchSecurityQuestionsForUsers(
  userIds: string[]
): Promise<Map<string, ISecurityQuestionAnswer[]>> {
  const map = new Map<string, ISecurityQuestionAnswer[]>();
  if (userIds.length === 0) return map;

  const res = await query<{ user_id: string; question: string; answer_hash: string }>(
    `SELECT user_id, question, answer_hash
     FROM user_security_questions
     WHERE user_id = ANY($1::text[])
     ORDER BY position ASC, id ASC`,
    [userIds]
  );

  for (const row of res.rows) {
    let list = map.get(row.user_id);
    if (!list) {
      list = [];
      map.set(row.user_id, list);
    }
    list.push({ question: row.question, answerHash: row.answer_hash });
  }
  return map;
}

function buildUserWhereClause(filter: {
  role?: string;
  accountStatus?: string;
  search?: string;
}): { whereSql: string; params: any[] } {
  const conditions: string[] = [];
  const params: any[] = [];

  if (filter.role) {
    params.push(filter.role);
    conditions.push(`role = $${params.length}`);
  }
  if (filter.accountStatus) {
    params.push(filter.accountStatus);
    conditions.push(`account_status = $${params.length}`);
  }
  if (filter.search) {
    params.push(`%${filter.search}%`);
    const idx = params.length;
    conditions.push(
      `(first_name ILIKE $${idx} OR last_name ILIKE $${idx} OR normalized_email ILIKE $${idx})`
    );
  }

  return {
    whereSql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

export const User = {
  async findOne(filter: {
    normalizedEmail?: string;
    email?: string;
    role?: UserRole;
  }): Promise<IUser | null> {
    const conditions: string[] = [];
    const params: any[] = [];

    if (filter.normalizedEmail !== undefined) {
      params.push(filter.normalizedEmail.toLowerCase().trim());
      conditions.push(`normalized_email = $${params.length}`);
    }
    if (filter.email !== undefined) {
      params.push(filter.email.trim());
      conditions.push(`email = $${params.length}`);
    }
    if (filter.role !== undefined) {
      params.push(filter.role);
      conditions.push(`role = $${params.length}`);
    }

    if (conditions.length === 0) return null;

    const res = await query(
      `SELECT * FROM users WHERE ${conditions.join(' AND ')} LIMIT 1`,
      params
    );
    if (res.rows.length === 0) return null;

    const row = res.rows[0];
    const sqMap = await fetchSecurityQuestionsForUsers([row.id]);
    return hydrateUser(row, sqMap.get(row.id) || []);
  },

  async findById(id: string): Promise<IUser | null> {
    if (!id || !isValidId(id)) return null;
    const res = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    if (res.rows.length === 0) return null;

    const row = res.rows[0];
    const sqMap = await fetchSecurityQuestionsForUsers([row.id]);
    return hydrateUser(row, sqMap.get(row.id) || []);
  },

  async findByIdAndUpdate(
    id: string,
    update: Partial<Pick<IUser, 'isEmailVerified' | 'accountStatus' | 'lastLoginAt' | 'passwordHash'>>
  ): Promise<IUser | null> {
    if (!id || !isValidId(id)) return null;
    const sets: string[] = ['updated_at = NOW()'];
    const params: any[] = [id];

    if (update.isEmailVerified !== undefined) {
      params.push(update.isEmailVerified);
      sets.push(`is_email_verified = $${params.length}`);
    }
    if (update.accountStatus !== undefined) {
      params.push(update.accountStatus);
      sets.push(`account_status = $${params.length}`);
    }
    if (update.lastLoginAt !== undefined) {
      params.push(update.lastLoginAt);
      sets.push(`last_login_at = $${params.length}`);
    }
    if (update.passwordHash !== undefined) {
      params.push(update.passwordHash);
      sets.push(`password_hash = $${params.length}`);
    }

    const res = await query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    const sqMap = await fetchSecurityQuestionsForUsers([row.id]);
    return hydrateUser(row, sqMap.get(row.id) || []);
  },

  async create(data: {
    _id?: string;
    firstName: string;
    lastName: string;
    email: string;
    normalizedEmail: string;
    phone: string;
    passwordHash: string;
    role: UserRole;
    country: string;
    state: string;
    city: string;
    organization?: string;
    roleSpecificDetails?: IStudentDetails | IResearcherDetails | IAttorneyDetails;
    securityQuestions?: ISecurityQuestionAnswer[];
    isEmailVerified?: boolean;
    accountStatus?: AccountStatus;
    lastLoginAt?: Date;
  }): Promise<IUser> {
    const id = data._id || generateObjectIdHex();
    const normalizedEmail = data.normalizedEmail.toLowerCase().trim();

    const row = await withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO users (
          id, first_name, last_name, email, normalized_email, phone, password_hash,
          role, country, state, city, organization, role_specific_details,
          is_email_verified, account_status, last_login_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        RETURNING *`,
        [
          id,
          data.firstName.trim(),
          data.lastName.trim(),
          data.email.trim(),
          normalizedEmail,
          data.phone.trim(),
          data.passwordHash,
          data.role,
          data.country.trim(),
          data.state.trim(),
          data.city.trim(),
          data.organization?.trim() || null,
          data.roleSpecificDetails ? JSON.stringify(data.roleSpecificDetails) : null,
          data.isEmailVerified ?? false,
          data.accountStatus ?? 'PENDING_VERIFICATION',
          data.lastLoginAt ?? null,
        ]
      );

      if (Array.isArray(data.securityQuestions) && data.securityQuestions.length > 0) {
        for (let i = 0; i < data.securityQuestions.length; i++) {
          const sq = data.securityQuestions[i];
          await client.query(
            `INSERT INTO user_security_questions (user_id, question, answer_hash, position)
             VALUES ($1, $2, $3, $4)`,
            [id, sq.question.trim(), sq.answerHash, i]
          );
        }
      }

      return res.rows[0];
    });

    return hydrateUser(row, data.securityQuestions || []);
  },

  async listPaginated(
    filter: { role?: string; accountStatus?: string; search?: string },
    skip: number,
    limit: number
  ): Promise<Array<Record<string, any>>> {
    const { whereSql, params } = buildUserWhereClause(filter);
    params.push(limit, skip);
    const res = await query(
      `SELECT * FROM users ${whereSql} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const ids = res.rows.map((r) => r.id);
    const sqMap = await fetchSecurityQuestionsForUsers(ids);
    return res.rows.map((row) => hydrateUser(row, sqMap.get(row.id) || []).toJSON());
  },

  async countDocuments(filter: {
    role?: string;
    accountStatus?: string;
    search?: string;
  } = {}): Promise<number> {
    const { whereSql, params } = buildUserWhereClause(filter);
    const res = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users ${whereSql}`,
      params
    );
    return parseInt(res.rows[0]?.count || '0', 10);
  },

  async getStats(): Promise<{
    totalUsers: number;
    byRole: Record<string, number>;
    byStatus: Record<string, number>;
  }> {
    const [totalRes, roleRes, statusRes] = await Promise.all([
      query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users'),
      query<{ role: string; count: string }>('SELECT role, COUNT(*)::text AS count FROM users GROUP BY role'),
      query<{ account_status: string; count: string }>(
        'SELECT account_status, COUNT(*)::text AS count FROM users GROUP BY account_status'
      ),
    ]);

    const byRole: Record<string, number> = {};
    for (const r of roleRes.rows) byRole[r.role] = parseInt(r.count, 10);

    const byStatus: Record<string, number> = {};
    for (const s of statusRes.rows) byStatus[s.account_status] = parseInt(s.count, 10);

    return {
      totalUsers: parseInt(totalRes.rows[0]?.count || '0', 10),
      byRole,
      byStatus,
    };
  },

  async deleteMany(filter: Record<string, any> = {}): Promise<void> {
    if (Object.keys(filter).length === 0) {
      await query('DELETE FROM users');
      return;
    }
    if (filter.normalizedEmail) {
      await query('DELETE FROM users WHERE normalized_email = $1', [
        String(filter.normalizedEmail).toLowerCase().trim(),
      ]);
    }
  },
};
