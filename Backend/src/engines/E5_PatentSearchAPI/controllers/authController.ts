import { Request, Response, NextFunction } from 'express';
import { User } from '../../E1_DataManagement/models/User';
import { RefreshSession } from '../../E1_DataManagement/models/RefreshSession';
import { EmailVerificationToken } from '../../E1_DataManagement/models/EmailVerificationToken';
import { PasswordResetToken } from '../../E1_DataManagement/models/PasswordResetToken';
import {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  createRefreshSession,
  rotateRefreshToken,
  revokeAllUserSessions,
} from '../services/authService';
import {
  sendVerificationEmail,
  sendResendVerificationEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
  sendRegistrationConfirmationEmail,
} from '../services/emailService';
import { generateSecureToken, hashToken } from '../../../shared/utils/crypto';
import { createAuditLog } from '../../../shared/utils/auditLog';
import { env, isSmtpConfigured } from '../../../shared/config/env';
import { logger } from '../../../shared/utils/logger';
import { hashAnswer, verifyAnswer } from '../../../shared/utils/securityQuestions';
import {
  loginSchema,
  studentRegistrationSchema,
  researcherRegistrationSchema,
  attorneyRegistrationSchema,
  forgotPasswordSchema,
  forgotPasswordQuestionsSchema,
  verifySecurityAnswersSchema,
  updateSecurityQuestionsSchema,
  resetPasswordSchema,
  resendVerificationSchema,
} from '../validation/authSchemas';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
};

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { role } = req.body;

    // Reject admin role from public registration
    if (role === 'ADMIN') {
      res.status(403).json({ success: false, message: 'Administrator registration is not available through this endpoint.' });
      return;
    }

    let validatedData: any;
    let roleSpecificDetails: any = {};

    if (role === 'STUDENT') {
      validatedData = studentRegistrationSchema.parse(req.body);
      roleSpecificDetails = {
        universityName: validatedData.universityName,
        universityEmail: validatedData.universityEmail || undefined,
        rollNumber: validatedData.rollNumber,
        department: validatedData.department,
        programme: validatedData.programme,
        yearOfStudy: validatedData.yearOfStudy,
        expectedGraduationYear: validatedData.expectedGraduationYear,
        areaOfInterest: validatedData.areaOfInterest || undefined,
      };
    } else if (role === 'RESEARCHER') {
      validatedData = researcherRegistrationSchema.parse(req.body);
      roleSpecificDetails = {
        institution: validatedData.institution,
        designation: validatedData.designation,
        department: validatedData.department,
        primaryDomain: validatedData.primaryDomain,
        secondaryInterests: validatedData.secondaryInterests || [],
        orcidId: validatedData.orcidId || undefined,
        institutionalEmail: validatedData.institutionalEmail || undefined,
        researchProfileUrl: validatedData.researchProfileUrl || undefined,
        highestQualification: validatedData.highestQualification,
      };
    } else if (role === 'ATTORNEY') {
      validatedData = attorneyRegistrationSchema.parse(req.body);
      roleSpecificDetails = {
        fullProfessionalName: validatedData.fullProfessionalName,
        jurisdiction: validatedData.jurisdiction,
        enrollmentNumber: validatedData.enrollmentNumber,
        registrationState: validatedData.registrationState,
        lawFirm: validatedData.lawFirm || undefined,
        designation: validatedData.designation,
        yearsOfExperience: validatedData.yearsOfExperience,
        practiceAreas: validatedData.practiceAreas,
        professionalEmail: validatedData.professionalEmail,
        professionalProfileUrl: validatedData.professionalProfileUrl || undefined,
      };
    } else {
      res.status(400).json({ success: false, message: 'Invalid role specified.' });
      return;
    }

    const normalizedEmail = validatedData.email.toLowerCase().trim();

    // Check for duplicate email
    const existingUser = await User.findOne({ normalizedEmail });
    if (existingUser) {
      res.status(409).json({ success: false, message: 'An account with this email address already exists.' });
      return;
    }

    const passwordHash = await hashPassword(validatedData.password);

    // Hash all 5 security questions securely using Argon2id
    const securityQuestions = await Promise.all(
      validatedData.securityQuestions.map(async (item: { question: string; answer: string }) => ({
        question: item.question.trim(),
        answerHash: await hashAnswer(item.answer),
      }))
    );

    const user = await User.create({
      firstName: validatedData.firstName,
      lastName: validatedData.lastName,
      email: validatedData.email,
      normalizedEmail,
      phone: validatedData.phone,
      passwordHash,
      role: validatedData.role,
      country: validatedData.country,
      state: validatedData.state,
      city: validatedData.city,
      organization: validatedData.organization || undefined,
      roleSpecificDetails,
      securityQuestions,
      isEmailVerified: false,
      accountStatus: 'PENDING_VERIFICATION',
    });

    // Generate verification token
    const verificationToken = generateSecureToken();
    const tokenHash = hashToken(verificationToken);
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + env.VERIFICATION_TOKEN_EXPIRY_HOURS);

    await EmailVerificationToken.deleteMany({ userId: user._id });
    await EmailVerificationToken.create({ userId: user._id, tokenHash, expiresAt });

    // Send emails
    let emailNotice: string | undefined;
    if (!isSmtpConfigured()) {
      emailNotice = 'Notice: SMTP is not configured on the server. Verification email could not be sent to real inbox.';
      logger.warn(`[Registration] ${emailNotice} for ${user.email}`);
    } else {
      try {
        await sendVerificationEmail(user.email, user.firstName, verificationToken);
        await sendRegistrationConfirmationEmail(user.email, user.firstName, role);
      } catch (emailError: any) {
        logger.error('Registration email delivery failed:', emailError);
        emailNotice = 'Notice: Verification email delivery failed. You may use resend verification once mail service is available.';
      }
    }

    await createAuditLog('USER_REGISTERED', { actorId: user._id, metadata: { role } });

    res.status(201).json({
      success: true,
      message: emailNotice
        ? `Account created successfully. ${emailNotice}`
        : 'Account created successfully. Please check your email to verify your account.',
      emailWarning: emailNotice,
      userId: user._id,
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const validatedData = loginSchema.parse(req.body);
    const { email, password, rememberMe } = validatedData;

    const user = await User.findOne({ normalizedEmail: email });

    // Generic error — do not reveal existence
    if (!user) {
      await createAuditLog('LOGIN_FAILED_UNKNOWN_EMAIL', { metadata: { email } });
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }

    const passwordValid = await verifyPassword(user.passwordHash, password);
    if (!passwordValid) {
      await createAuditLog('LOGIN_FAILED_WRONG_PASSWORD', { actorId: user._id });
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }

    if (!user.isEmailVerified) {
      if (env.REQUIRE_EMAIL_VERIFICATION) {
        res.status(403).json({
          success: false,
          message: 'Your email address has not been verified. Please check your inbox for the verification email.',
          code: 'EMAIL_NOT_VERIFIED',
        });
        return;
      } else {
        // Dev mode: auto-activate account without email verification
        user.isEmailVerified = true;
        if (user.accountStatus === 'PENDING_VERIFICATION') {
          user.accountStatus = 'ACTIVE';
        }
        await user.save();
        logger.info('Auto-activated account (REQUIRE_EMAIL_VERIFICATION=false):', { email: user.normalizedEmail });
      }
    }

    if (user.accountStatus === 'SUSPENDED') {
      res.status(403).json({ success: false, message: 'Your account has been suspended. Please contact support.' });
      return;
    }

    if (user.accountStatus === 'DISABLED') {
      res.status(403).json({ success: false, message: 'Your account has been disabled.' });
      return;
    }

    const deviceMetadata = {
      userAgent: req.headers['user-agent']?.substring(0, 500),
      ip: req.ip,
    };

    const accessToken = generateAccessToken({
      userId: user._id.toString(),
      role: user.role,
      email: user.normalizedEmail,
    });

    const refreshToken = await createRefreshSession(
      user._id,
      deviceMetadata
    );

    user.lastLoginAt = new Date();
    await user.save();

    await createAuditLog('LOGIN_SUCCESS', { actorId: user._id });

    const refreshMaxAge = rememberMe
      ? env.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
      : undefined;

    res.cookie('accessToken', accessToken, {
      ...COOKIE_OPTIONS,
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', refreshToken, {
      ...COOKIE_OPTIONS,
      maxAge: refreshMaxAge,
      path: '/api/auth/refresh',
    });

    res.json({
      success: true,
      message: 'Login successful',
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await RefreshSession.findOneAndUpdate({ tokenHash }, { revokedAt: new Date() });
    }
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken', { path: '/api/auth/refresh' });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

export const refreshTokens = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) {
      res.status(401).json({ success: false, message: 'No refresh token provided' });
      return;
    }

    const oldTokenHash = hashToken(refreshToken);
    const session = await RefreshSession.findOne({ tokenHash: oldTokenHash });

    if (!session) {
      res.status(401).json({ success: false, message: 'Invalid session' });
      return;
    }

    const deviceMetadata = {
      userAgent: req.headers['user-agent']?.substring(0, 500),
      ip: req.ip,
    };

    const { newToken, reused } = await rotateRefreshToken(
      oldTokenHash,
      session.userId,
      deviceMetadata
    );

    if (reused) {
      res.clearCookie('accessToken');
      res.clearCookie('refreshToken', { path: '/api/auth/refresh' });
      res.status(401).json({ success: false, message: 'Session compromised. Please login again.' });
      return;
    }

    if (!newToken) {
      res.status(401).json({ success: false, message: 'Session expired. Please login again.' });
      return;
    }

    const user = await User.findById(session.userId);
    if (!user) {
      res.status(401).json({ success: false, message: 'User not found' });
      return;
    }

    const accessToken = generateAccessToken({
      userId: session.userId.toString(),
      role: user.role,
      email: user.normalizedEmail,
    });

    res.cookie('accessToken', accessToken, {
      ...COOKIE_OPTIONS,
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', newToken, {
      ...COOKIE_OPTIONS,
      maxAge: env.REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
      path: '/api/auth/refresh',
    });

    res.json({ success: true, message: 'Token refreshed' });
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { token } = req.query;
    if (!token || typeof token !== 'string') {
      res.status(400).json({ success: false, message: 'Invalid verification token.' });
      return;
    }

    const tokenHash = hashToken(token);
    const verificationToken = await EmailVerificationToken.findOne({ tokenHash });

    if (!verificationToken) {
      res.status(400).json({ success: false, message: 'Invalid or expired verification link.' });
      return;
    }

    if (verificationToken.expiresAt < new Date()) {
      await EmailVerificationToken.deleteOne({ _id: verificationToken._id });
      res.status(400).json({ success: false, message: 'Verification link has expired. Please request a new one.', code: 'TOKEN_EXPIRED' });
      return;
    }

    await User.findByIdAndUpdate(verificationToken.userId, {
      isEmailVerified: true,
      accountStatus: 'ACTIVE',
    });

    await EmailVerificationToken.deleteOne({ _id: verificationToken._id });
    await createAuditLog('EMAIL_VERIFIED', { actorId: verificationToken.userId });

    res.json({ success: true, message: 'Email verified successfully. You can now log in.' });
  } catch (error) {
    next(error);
  }
};

export const resendVerification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const validatedData = resendVerificationSchema.parse(req.body);
    const { email } = validatedData;

    // Generic response to prevent enumeration
    const genericResponse = () => res.json({
      success: true,
      message: 'If your account exists and is unverified, a new verification email has been sent.',
    });

    const user = await User.findOne({ normalizedEmail: email });
    if (!user || user.isEmailVerified) {
      genericResponse();
      return;
    }

    // Rate limit: check if token was created in last 2 minutes
    const recentToken = await EmailVerificationToken.findOne({
      userId: user._id,
      createdAt: { $gte: new Date(Date.now() - 2 * 60 * 1000) },
    });

    if (recentToken) {
      genericResponse();
      return;
    }

    const verificationToken = generateSecureToken();
    const tokenHash = hashToken(verificationToken);
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + env.VERIFICATION_TOKEN_EXPIRY_HOURS);

    await EmailVerificationToken.deleteMany({ userId: user._id });
    await EmailVerificationToken.create({ userId: user._id, tokenHash, expiresAt });

    if (!isSmtpConfigured()) {
      logger.warn(`[Resend Verification] SMTP not configured. Token created for ${user.email} but outbound email could not be dispatched.`);
    } else {
      try {
        await sendResendVerificationEmail(user.email, user.firstName, verificationToken);
      } catch (emailError: any) {
        logger.error('Resend verification email failed:', emailError);
      }
    }

    genericResponse();
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  return getForgotPasswordQuestions(req, res, next);
};

export const getForgotPasswordQuestions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const validatedData = forgotPasswordQuestionsSchema.parse(req.body);
    const { email } = validatedData;

    const user = await User.findOne({ normalizedEmail: email });

    if (!user) {
      res.status(404).json({
        success: false,
        code: 'ACCOUNT_NOT_FOUND',
        message: 'No account found with this email address. Please check your spelling or register.',
      });
      return;
    }

    if (!user.securityQuestions || user.securityQuestions.length < 5) {
      res.status(400).json({
        success: false,
        code: 'NO_SECURITY_QUESTIONS',
        message: 'This account has not configured security questions yet. Please log in to set up your security questions or contact your administrator.',
      });
      return;
    }

    // Return ONLY the question texts — NEVER hashes or answers
    res.json({
      success: true,
      questions: user.securityQuestions.map((q) => q.question),
    });
  } catch (error) {
    next(error);
  }
};

export const verifySecurityAnswers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const validatedData = verifySecurityAnswersSchema.parse(req.body);
    const { email, answers } = validatedData;

    const user = await User.findOne({ normalizedEmail: email });

    // Generic verification failure message
    const genericFailure = () =>
      res.status(400).json({
        success: false,
        message: 'Security question verification failed. One or more answers are incorrect.',
      });

    if (!user || !user.securityQuestions || user.securityQuestions.length < 5) {
      genericFailure();
      return;
    }

    // Map stored questions to their Argon2id hashes
    const storedMap = new Map<string, string>();
    for (const sq of user.securityQuestions) {
      storedMap.set(sq.question.trim(), sq.answerHash);
    }

    // Verify all 5 answers
    let allValid = true;
    for (const item of answers) {
      const storedHash = storedMap.get(item.question.trim());
      if (!storedHash) {
        allValid = false;
        break;
      }
      const isMatch = await verifyAnswer(storedHash, item.answer);
      if (!isMatch) {
        allValid = false;
        break;
      }
    }

    if (!allValid) {
      await createAuditLog('SECURITY_QUESTIONS_VERIFICATION_FAILED', {
        actorId: user._id,
      });
      genericFailure();
      return;
    }

    // All 5 answers are correct! Generate short-lived single-use reset authorization token
    const resetToken = generateSecureToken();
    const tokenHash = hashToken(resetToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await PasswordResetToken.deleteMany({ userId: user._id, usedAt: null });
    await PasswordResetToken.create({ userId: user._id, tokenHash, expiresAt });

    await createAuditLog('SECURITY_QUESTIONS_VERIFIED', {
      actorId: user._id,
    });

    res.json({
      success: true,
      resetToken,
      message: 'Identity verified successfully. You may now enter your new password.',
    });
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const validatedData = resetPasswordSchema.parse(req.body);
    const { token, password } = validatedData;

    const tokenHash = hashToken(token);
    const resetToken = await PasswordResetToken.findOne({ tokenHash });

    if (!resetToken) {
      res.status(400).json({ success: false, message: 'Invalid or expired password reset authorization token.' });
      return;
    }

    if (resetToken.usedAt) {
      res.status(400).json({ success: false, message: 'This password reset authorization token has already been used.' });
      return;
    }

    if (resetToken.expiresAt < new Date()) {
      await PasswordResetToken.deleteOne({ _id: resetToken._id });
      res.status(400).json({ success: false, message: 'Password reset authorization token has expired. Please verify your security questions again.' });
      return;
    }

    const user = await User.findById(resetToken.userId);
    if (!user) {
      res.status(400).json({ success: false, message: 'Invalid password reset token.' });
      return;
    }

    const newPasswordHash = await hashPassword(password);
    user.passwordHash = newPasswordHash;
    await user.save();

    // Mark token as used
    resetToken.usedAt = new Date();
    await resetToken.save();

    // Delete any pending unused reset tokens for this user
    await PasswordResetToken.deleteMany({ userId: user._id, usedAt: null });

    // Revoke all existing sessions
    await revokeAllUserSessions(user._id);

    // Optional email notification if SMTP happens to be configured, non-blocking and safe
    if (isSmtpConfigured()) {
      sendPasswordChangedEmail(user.email, user.firstName).catch((emailErr) => {
        logger.warn('Password changed email could not be sent:', emailErr);
      });
    }

    await createAuditLog('PASSWORD_RESET_COMPLETED', { actorId: user._id });

    res.json({ success: true, message: 'Password reset successful. You can now log in with your new password.' });
  } catch (error) {
    next(error);
  }
};

export const getSecurityQuestionsStatus = async (req: any, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const hasConfigured = Array.isArray(user.securityQuestions) && user.securityQuestions.length === 5;
    const questions = hasConfigured ? user.securityQuestions!.map((q) => q.question) : [];

    res.json({
      success: true,
      hasConfigured,
      questions,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSecurityQuestions = async (req: any, res: Response, next: NextFunction): Promise<void> => {
  try {
    const validatedData = updateSecurityQuestionsSchema.parse(req.body);
    const user = await User.findById(req.user.userId);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const hashedQuestions = await Promise.all(
      validatedData.securityQuestions.map(async (item: { question: string; answer: string }) => ({
        question: item.question.trim(),
        answerHash: await hashAnswer(item.answer),
      }))
    );

    user.securityQuestions = hashedQuestions;
    await user.save();

    await createAuditLog('SECURITY_QUESTIONS_UPDATED', { actorId: user._id });

    res.json({
      success: true,
      message: 'Security questions have been successfully configured.',
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req: any, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }
    res.json({ success: true, user });
  } catch (error) {
    next(error);
  }
};
