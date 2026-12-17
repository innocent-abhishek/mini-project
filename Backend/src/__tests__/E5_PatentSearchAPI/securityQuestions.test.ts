/**
 * Security Questions & Password Recovery Unit Tests
 */

import {
  normalizeAnswer,
  hashAnswer,
  verifyAnswer,
} from '../../shared/utils/securityQuestions';
import {
  PREDEFINED_SECURITY_QUESTIONS,
  REQUIRED_SECURITY_QUESTIONS_COUNT,
} from '../../shared/constants/securityQuestions';
import {
  securityQuestionsArraySchema,
  verifySecurityAnswersSchema,
  resetPasswordSchema,
} from '../../engines/E5_PatentSearchAPI/validation/authSchemas';
import {
  getForgotPasswordQuestions,
  verifySecurityAnswers,
  resetPassword,
  getSecurityQuestionsStatus,
  updateSecurityQuestions,
} from '../../engines/E5_PatentSearchAPI/controllers/authController';
import { User } from '../../engines/E1_DataManagement/models/User';
import { PasswordResetToken } from '../../engines/E1_DataManagement/models/PasswordResetToken';
import { RefreshSession } from '../../engines/E1_DataManagement/models/RefreshSession';
import { AuditLog } from '../../engines/E1_DataManagement/models/AuditLog';

describe('Security Questions & Password Recovery System', () => {
  beforeEach(() => {
    jest.spyOn(RefreshSession, 'updateMany').mockResolvedValue({} as any);
    jest.spyOn(AuditLog, 'create').mockResolvedValue({} as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('1. Predefined Questions & Constants', () => {
    it('should provide exactly 10 predefined security questions', () => {
      expect(PREDEFINED_SECURITY_QUESTIONS).toHaveLength(10);
      expect(REQUIRED_SECURITY_QUESTIONS_COUNT).toBe(5);
    });

    it('should include all required personal questions from specification', () => {
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was the name of your first school?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was the name of your childhood best friend?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('In which city were you born?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain("What was your first pet's name?");
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was your favourite childhood subject?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was the name of your first teacher?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was your favourite childhood game?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was the first book you remember reading?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was the name of the street where you grew up?');
      expect(PREDEFINED_SECURITY_QUESTIONS).toContain('What was your childhood nickname?');
    });
  });

  describe('2. Answer Normalization & Argon2id Hashing', () => {
    it('should normalize answers consistently (trim whitespace, lower-case, collapse inner spaces)', () => {
      expect(normalizeAnswer('  St. Mary High School   ')).toBe('st. mary high school');
      expect(normalizeAnswer('ST. MARY   HIGH  SCHOOL')).toBe('st. mary high school');
      expect(normalizeAnswer('BENGALURU')).toBe('bengaluru');
      expect(normalizeAnswer('')).toBe('');
    });

    it('should securely hash answers using Argon2id and never store plain text', async () => {
      const rawAnswer = 'St. Joseph High School';
      const hash = await hashAnswer(rawAnswer);

      expect(typeof hash).toBe('string');
      expect(hash).toContain('$argon2id$');
      expect(hash).not.toContain(rawAnswer);
    });

    it('should verify correct normalized answers case-insensitively with variable spacing', async () => {
      const storedHash = await hashAnswer('Hubli City');

      expect(await verifyAnswer(storedHash, 'Hubli City')).toBe(true);
      expect(await verifyAnswer(storedHash, 'hubli city')).toBe(true);
      expect(await verifyAnswer(storedHash, '  HUBLI   CITY  ')).toBe(true);
      expect(await verifyAnswer(storedHash, 'Dharwad City')).toBe(false);
      expect(await verifyAnswer(storedHash, '')).toBe(false);
    });
  });

  describe('3. Zod Validation Rules', () => {
    const validQuestions = [
      { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: 'Answer 1' },
      { question: PREDEFINED_SECURITY_QUESTIONS[1], answer: 'Answer 2' },
      { question: PREDEFINED_SECURITY_QUESTIONS[2], answer: 'Answer 3' },
      { question: PREDEFINED_SECURITY_QUESTIONS[3], answer: 'Answer 4' },
      { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: 'Answer 5' },
    ];

    it('should accept valid 5 distinct approved security questions', () => {
      const result = securityQuestionsArraySchema.safeParse(validQuestions);
      expect(result.success).toBe(true);
    });

    it('should reject if fewer than 5 questions are provided', () => {
      const result = securityQuestionsArraySchema.safeParse(validQuestions.slice(0, 4));
      expect(result.success).toBe(false);
    });

    it('should reject if more than 5 questions are provided', () => {
      const extra = [
        ...validQuestions,
        { question: PREDEFINED_SECURITY_QUESTIONS[5], answer: 'Answer 6' },
      ];
      const result = securityQuestionsArraySchema.safeParse(extra);
      expect(result.success).toBe(false);
    });

    it('should reject duplicate question selection', () => {
      const duplicates = [
        { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: 'Answer 1' },
        { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: 'Answer 2' }, // duplicate question
        { question: PREDEFINED_SECURITY_QUESTIONS[2], answer: 'Answer 3' },
        { question: PREDEFINED_SECURITY_QUESTIONS[3], answer: 'Answer 4' },
        { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: 'Answer 5' },
      ];
      const result = securityQuestionsArraySchema.safeParse(duplicates);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.errors[0].message).toContain('different');
      }
    });

    it('should reject question not in approved predefined list', () => {
      const unapproved = [
        ...validQuestions.slice(0, 4),
        { question: 'What is your mother maiden name?', answer: 'Unapproved' },
      ];
      const result = securityQuestionsArraySchema.safeParse(unapproved);
      expect(result.success).toBe(false);
    });

    it('should reject empty answers', () => {
      const emptyAnswer = [
        ...validQuestions.slice(0, 4),
        { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: '   ' },
      ];
      const result = securityQuestionsArraySchema.safeParse(emptyAnswer);
      expect(result.success).toBe(false);
    });
  });

  describe('4. getForgotPasswordQuestions Controller', () => {
    it('should return 404 if email does not exist', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue(null as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = { body: { email: 'unknown@example.com' } } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await getForgotPasswordQuestions(req, res, next);

      expect(responseStatus).toBe(404);
      expect(responsePayload.code).toBe('ACCOUNT_NOT_FOUND');
    });

    it('should return 400 with NO_SECURITY_QUESTIONS if existing user has not configured questions', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue({
        email: 'legacy@example.com',
        securityQuestions: [],
      } as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = { body: { email: 'legacy@example.com' } } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await getForgotPasswordQuestions(req, res, next);

      expect(responseStatus).toBe(400);
      expect(responsePayload.code).toBe('NO_SECURITY_QUESTIONS');
      expect(responsePayload.message).toContain('not configured security questions');
    });

    it('should return question strings ONLY without exposing answer hashes', async () => {
      jest.spyOn(User, 'findOne').mockResolvedValue({
        email: 'student@example.com',
        securityQuestions: [
          { question: PREDEFINED_SECURITY_QUESTIONS[0], answerHash: '$argon2id$v=19$secret1' },
          { question: PREDEFINED_SECURITY_QUESTIONS[1], answerHash: '$argon2id$v=19$secret2' },
          { question: PREDEFINED_SECURITY_QUESTIONS[2], answerHash: '$argon2id$v=19$secret3' },
          { question: PREDEFINED_SECURITY_QUESTIONS[3], answerHash: '$argon2id$v=19$secret4' },
          { question: PREDEFINED_SECURITY_QUESTIONS[4], answerHash: '$argon2id$v=19$secret5' },
        ],
      } as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = { body: { email: 'student@example.com' } } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await getForgotPasswordQuestions(req, res, next);

      expect(responseStatus).toBe(200);
      expect(responsePayload.success).toBe(true);
      expect(responsePayload.questions).toHaveLength(5);
      expect(responsePayload.questions[0]).toBe(PREDEFINED_SECURITY_QUESTIONS[0]);
      // Verify no hash or answer properties are returned
      expect(JSON.stringify(responsePayload)).not.toContain('secret1');
      expect(JSON.stringify(responsePayload)).not.toContain('answerHash');
    });
  });

  describe('5. verifySecurityAnswers Controller', () => {
    it('should reject with generic message if any one of the five answers is incorrect', async () => {
      const hash1 = await hashAnswer('Ans1');
      const hash2 = await hashAnswer('Ans2');
      const hash3 = await hashAnswer('Ans3');
      const hash4 = await hashAnswer('Ans4');
      const hash5 = await hashAnswer('Ans5');

      jest.spyOn(User, 'findOne').mockResolvedValue({
        _id: '507f1f77bcf86cd799439011',
        email: 'user@example.com',
        securityQuestions: [
          { question: PREDEFINED_SECURITY_QUESTIONS[0], answerHash: hash1 },
          { question: PREDEFINED_SECURITY_QUESTIONS[1], answerHash: hash2 },
          { question: PREDEFINED_SECURITY_QUESTIONS[2], answerHash: hash3 },
          { question: PREDEFINED_SECURITY_QUESTIONS[3], answerHash: hash4 },
          { question: PREDEFINED_SECURITY_QUESTIONS[4], answerHash: hash5 },
        ],
      } as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = {
        body: {
          email: 'user@example.com',
          answers: [
            { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: 'Ans1' },
            { question: PREDEFINED_SECURITY_QUESTIONS[1], answer: 'Ans2' },
            { question: PREDEFINED_SECURITY_QUESTIONS[2], answer: 'Ans3' },
            { question: PREDEFINED_SECURITY_QUESTIONS[3], answer: 'Ans4' },
            { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: 'WRONG_ANSWER' }, // Incorrect 5th answer
          ],
        },
      } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await verifySecurityAnswers(req, res, next);

      expect(responseStatus).toBe(400);
      expect(responsePayload.success).toBe(false);
      // Generic error message: must NOT reveal which answer was incorrect
      expect(responsePayload.message).toBe(
        'Security question verification failed. One or more answers are incorrect.'
      );
      expect(responsePayload.resetToken).toBeUndefined();
    });

    it('should issue a single-use authorization token when all five answers are correct', async () => {
      const hash1 = await hashAnswer('Delhi Public School');
      const hash2 = await hashAnswer('Rohit');
      const hash3 = await hashAnswer('Bengaluru');
      const hash4 = await hashAnswer('Tommy');
      const hash5 = await hashAnswer('Physics');

      jest.spyOn(User, 'findOne').mockResolvedValue({
        _id: '507f1f77bcf86cd799439011',
        email: 'user@example.com',
        securityQuestions: [
          { question: PREDEFINED_SECURITY_QUESTIONS[0], answerHash: hash1 },
          { question: PREDEFINED_SECURITY_QUESTIONS[1], answerHash: hash2 },
          { question: PREDEFINED_SECURITY_QUESTIONS[2], answerHash: hash3 },
          { question: PREDEFINED_SECURITY_QUESTIONS[3], answerHash: hash4 },
          { question: PREDEFINED_SECURITY_QUESTIONS[4], answerHash: hash5 },
        ],
      } as any);

      jest.spyOn(PasswordResetToken, 'deleteMany').mockResolvedValue({} as any);
      jest.spyOn(PasswordResetToken, 'create').mockResolvedValue({} as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = {
        body: {
          email: 'user@example.com',
          answers: [
            { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: 'delhi public school' }, // case-insensitive match
            { question: PREDEFINED_SECURITY_QUESTIONS[1], answer: '  ROHIT ' }, // whitespace trimmed
            { question: PREDEFINED_SECURITY_QUESTIONS[2], answer: 'bengaluru' },
            { question: PREDEFINED_SECURITY_QUESTIONS[3], answer: 'Tommy' },
            { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: 'physics' },
          ],
        },
      } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await verifySecurityAnswers(req, res, next);

      expect(responseStatus).toBe(200);
      expect(responsePayload.success).toBe(true);
      expect(typeof responsePayload.resetToken).toBe('string');
      expect(responsePayload.resetToken.length).toBeGreaterThan(16);
      expect(PasswordResetToken.create).toHaveBeenCalled();
    });
  });

  describe('6. resetPassword Controller', () => {
    it('should reject reset attempt with invalid or non-existent token', async () => {
      jest.spyOn(PasswordResetToken, 'findOne').mockResolvedValue(null as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = {
        body: {
          token: 'invalid_nonexistent_token_123',
          password: 'NewStrongPassword123!',
          confirmPassword: 'NewStrongPassword123!',
        },
      } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await resetPassword(req, res, next);

      expect(responseStatus).toBe(400);
      expect(responsePayload.success).toBe(false);
      expect(responsePayload.message).toContain('Invalid or expired');
    });

    it('should reject reset attempt if token was already used', async () => {
      jest.spyOn(PasswordResetToken, 'findOne').mockResolvedValue({
        usedAt: new Date(Date.now() - 60000), // Already used
      } as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = {
        body: {
          token: 'already_used_token_123',
          password: 'NewStrongPassword123!',
          confirmPassword: 'NewStrongPassword123!',
        },
      } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await resetPassword(req, res, next);

      expect(responseStatus).toBe(400);
      expect(responsePayload.message).toContain('already been used');
    });

    it('should successfully update password and invalidate authorization token', async () => {
      const mockToken = {
        _id: 'token_id_123',
        userId: '507f1f77bcf86cd799439011',
        usedAt: null,
        expiresAt: new Date(Date.now() + 600000), // unexpired
        save: jest.fn().mockResolvedValue(true),
      };
      const mockUser = {
        _id: '507f1f77bcf86cd799439011',
        email: 'user@example.com',
        firstName: 'John',
        passwordHash: 'old_hash',
        save: jest.fn().mockResolvedValue(true),
      };

      jest.spyOn(PasswordResetToken, 'findOne').mockResolvedValue(mockToken as any);
      jest.spyOn(PasswordResetToken, 'deleteMany').mockResolvedValue({} as any);
      jest.spyOn(User, 'findById').mockResolvedValue(mockUser as any);

      let responseStatus = 200;
      let responsePayload: any = null;
      const req = {
        body: {
          token: 'valid_token_1234567890abcdef',
          password: 'NewStrongPassword123!',
          confirmPassword: 'NewStrongPassword123!',
        },
      } as any;
      const res = {
        status: (s: number) => {
          responseStatus = s;
          return res;
        },
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await resetPassword(req, res, next);

      expect(responseStatus).toBe(200);
      expect(responsePayload.success).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
      expect(mockToken.usedAt).toBeInstanceOf(Date);
      expect(mockToken.save).toHaveBeenCalled();
    });
  });

  describe('7. Authenticated Security Questions Management (Existing Users)', () => {
    it('should report not configured for existing users without security questions', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue({
        securityQuestions: [],
      } as any);

      let responsePayload: any = null;
      const req = { user: { userId: '507f1f77bcf86cd799439011' } } as any;
      const res = {
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await getSecurityQuestionsStatus(req, res, next);

      expect(responsePayload.success).toBe(true);
      expect(responsePayload.hasConfigured).toBe(false);
      expect(responsePayload.questions).toHaveLength(0);
    });

    it('should allow existing users to securely configure five security questions', async () => {
      const mockUser: any = {
        _id: '507f1f77bcf86cd799439011',
        securityQuestions: [],
        save: jest.fn().mockResolvedValue(true),
      };
      jest.spyOn(User, 'findById').mockResolvedValue(mockUser as any);

      let responsePayload: any = null;
      const req = {
        user: { userId: '507f1f77bcf86cd799439011' },
        body: {
          securityQuestions: [
            { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: 'First School' },
            { question: PREDEFINED_SECURITY_QUESTIONS[1], answer: 'Best Friend' },
            { question: PREDEFINED_SECURITY_QUESTIONS[2], answer: 'Birth City' },
            { question: PREDEFINED_SECURITY_QUESTIONS[3], answer: 'First Pet' },
            { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: 'Fav Subject' },
          ],
        },
      } as any;
      const res = {
        json: (d: any) => {
          responsePayload = d;
          return res;
        },
      } as any;
      const next = jest.fn();

      await updateSecurityQuestions(req, res, next);

      expect(responsePayload.success).toBe(true);
      expect(mockUser.save).toHaveBeenCalled();
      expect(mockUser.securityQuestions).toHaveLength(5);
      expect(mockUser.securityQuestions[0].answerHash).toContain('$argon2id$');
    });
  });
});
