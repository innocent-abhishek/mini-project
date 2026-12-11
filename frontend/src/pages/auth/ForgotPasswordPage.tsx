import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  HelpCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import PasswordStrength from '../../components/ui/PasswordStrength';
import { apiClient } from '../../lib/apiClient';

type RecoveryStep = 'EMAIL' | 'QUESTIONS' | 'NEW_PASSWORD' | 'SUCCESS';

const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();

  const [step, setStep] = useState<RecoveryStep>('EMAIL');
  const [email, setEmail] = useState('');
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>(['', '', '', '', '']);
  const [resetToken, setResetToken] = useState('');

  // Password fields
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [hasNoQuestionsError, setHasNoQuestionsError] = useState(false);

  // Step 1: Submit email to retrieve the 5 security questions
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setHasNoQuestionsError(false);

    try {
      const res = await apiClient.post('/auth/forgot-password/questions', { email: trimmedEmail });
      if (res.data.success && Array.isArray(res.data.questions) && res.data.questions.length === 5) {
        setQuestions(res.data.questions);
        setAnswers(['', '', '', '', '']);
        setStep('QUESTIONS');
        toast.success('Account verified. Please answer your 5 security questions.');
      } else {
        setErrorMessage('Unexpected response from server. Please try again.');
      }
    } catch (err: any) {
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || 'Failed to verify account. Please check your email.';

      if (code === 'NO_SECURITY_QUESTIONS') {
        setHasNoQuestionsError(true);
        setErrorMessage(msg);
      } else if (err.response?.status === 404 || code === 'ACCOUNT_NOT_FOUND') {
        setErrorMessage('No account was found with this email address. Please check your spelling or register.');
      } else if (err.response?.status === 429) {
        setErrorMessage('Too many attempts from this IP. Please wait a few minutes before trying again.');
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Submit 5 answers to verify identity
  const handleAnswersSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const allAnswered = answers.every((a) => a.trim().length > 0);
    if (!allAnswered) {
      setErrorMessage('Please provide answers for all 5 security questions.');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        email: email.trim().toLowerCase(),
        answers: questions.map((q, idx) => ({
          question: q,
          answer: answers[idx].trim(),
        })),
      };

      const res = await apiClient.post('/auth/forgot-password/verify-answers', payload);
      if (res.data.success && res.data.resetToken) {
        setResetToken(res.data.resetToken);
        setStep('NEW_PASSWORD');
        toast.success('Identity verified! Please set your new password.');
      } else {
        setErrorMessage('Verification failed. One or more answers are incorrect.');
      }
    } catch (err: any) {
      if (err.response?.status === 429) {
        setErrorMessage('Too many verification attempts. Please wait 15 minutes before trying again.');
      } else {
        // Generic failure message — do not reveal which answer was incorrect
        setErrorMessage(
          err.response?.data?.message ||
            'Security question verification failed. One or more answers are incorrect.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Submit new password using authorization token
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    // Password strength requirements
    const isLengthValid = newPassword.length >= 12;
    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasDigit = /[0-9]/.test(newPassword);
    const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);

    if (!isLengthValid || !hasUpper || !hasLower || !hasDigit || !hasSpecial) {
      setErrorMessage(
        'Password must be at least 12 characters and include uppercase, lowercase, numbers, and special characters.'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiClient.post('/auth/reset-password', {
        token: resetToken,
        password: newPassword,
        confirmPassword,
      });

      if (res.data.success) {
        setStep('SUCCESS');
        toast.success('Password updated successfully!');
      } else {
        setErrorMessage(res.data.message || 'Failed to update password.');
      }
    } catch (err: any) {
      setErrorMessage(
        err.response?.data?.message ||
          'Failed to reset password. Your reset authorization token may have expired. Please start over.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Render Step 4: SUCCESS
  // -------------------------------------------------------------
  if (step === 'SUCCESS') {
    return (
      <AuthLayout
        title="Password Reset Complete"
        subtitle="Your password has been successfully updated"
        badge="Success"
      >
        <div className="text-center py-6 space-y-5 animate-fade-in">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400 shadow-inner">
            <CheckCircle2 size={32} />
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
              Credentials Updated
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed max-w-sm mx-auto">
              Your password has been successfully reset. You can now sign in using your new credentials without requiring email or SMTP verification.
            </p>
          </div>

          <div className="pt-2">
            <Link
              to="/login"
              className="btn-primary w-full inline-flex items-center justify-center gap-2 text-sm"
            >
              <KeyRound size={16} /> Sign In With New Password
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  // -------------------------------------------------------------
  // Render Step 3: SET NEW PASSWORD
  // -------------------------------------------------------------
  if (step === 'NEW_PASSWORD') {
    return (
      <AuthLayout
        title="Create New Password"
        subtitle="Identity verified via security questions. Enter your new password."
        badge="Step 3 of 3"
      >
        {errorMessage && (
          <div className="mb-5 p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-2.5 animate-fade-in">
            <AlertCircle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <p className="text-xs text-red-700 dark:text-red-300 font-medium leading-relaxed">
              {errorMessage}
            </p>
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          {/* New Password */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
              New Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Lock size={16} />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 12 characters"
                disabled={isLoading}
                className="input-field pl-10 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <PasswordStrength password={newPassword} />
          </div>

          {/* Confirm Password */}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
              Confirm New Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Lock size={16} />
              </div>
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                disabled={isLoading}
                className="input-field pl-10 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600"
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary w-full flex items-center justify-center gap-2 mt-4 text-sm"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Updating Password...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                <span>Update Password</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[var(--color-border)] text-center">
          <button
            type="button"
            onClick={() => {
              setStep('EMAIL');
              setErrorMessage('');
            }}
            className="text-xs text-[var(--color-text-secondary)] hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft size={13} /> Cancel and start over
          </button>
        </div>
      </AuthLayout>
    );
  }

  // -------------------------------------------------------------
  // Render Step 2: ANSWER 5 SECURITY QUESTIONS
  // -------------------------------------------------------------
  if (step === 'QUESTIONS') {
    return (
      <AuthLayout
        title="Verify Security Questions"
        subtitle={`Answer the five security questions registered for ${email}`}
        badge="Step 2 of 3"
      >
        {errorMessage && (
          <div className="mb-5 p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-2.5 animate-fade-in">
            <AlertCircle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <p className="text-xs text-red-700 dark:text-red-300 font-medium leading-relaxed">
              {errorMessage}
            </p>
          </div>
        )}

        <form onSubmit={handleAnswersSubmit} className="space-y-4">
          <div className="space-y-4">
            {questions.map((questionText, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl space-y-2"
              >
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <label className="text-xs font-semibold text-[var(--color-text-primary)] leading-snug">
                    {questionText}
                  </label>
                </div>

                <input
                  type="text"
                  value={answers[idx]}
                  onChange={(e) => {
                    const updated = [...answers];
                    updated[idx] = e.target.value;
                    setAnswers(updated);
                    setErrorMessage('');
                  }}
                  placeholder={`Enter your answer for question #${idx + 1}`}
                  disabled={isLoading}
                  className="input-field text-xs sm:text-sm h-10 w-full"
                />
              </div>
            ))}
          </div>

          <p className="text-[11px] text-[var(--color-text-secondary)] italic">
            Answers are case-insensitive. All 5 answers must be correct to unlock password reset.
          </p>

          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary w-full flex items-center justify-center gap-2 mt-4 text-sm"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Verifying answers...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={16} />
                <span>Verify Answers & Proceed</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[var(--color-border)] flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => {
              setStep('EMAIL');
              setErrorMessage('');
            }}
            className="text-[var(--color-text-secondary)] hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft size={13} /> Change email address
          </button>

          <Link to="/login" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
            Back to Sign In
          </Link>
        </div>
      </AuthLayout>
    );
  }

  // -------------------------------------------------------------
  // Render Step 1: ENTER ACCOUNT EMAIL
  // -------------------------------------------------------------
  return (
    <AuthLayout
      title="Recover Your Account"
      subtitle="Enter your registered email address to verify your security questions"
      badge="Step 1 of 3"
    >
      {errorMessage && (
        <div className="mb-5 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-3 animate-fade-in">
          <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs text-red-700 dark:text-red-300 font-semibold leading-relaxed">
              {errorMessage}
            </p>
            {hasNoQuestionsError && (
              <p className="text-xs text-red-600/90 dark:text-red-400/90 leading-relaxed">
                If you are an existing user who registered before security questions were introduced, please contact an administrator or sign in to configure your 5 recovery questions in Security Settings.
              </p>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleEmailSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
            Registered Email Address <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Mail size={17} />
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrorMessage('');
                setHasNoQuestionsError(false);
              }}
              autoComplete="email"
              placeholder="name@university.edu or attorney@gmail.com"
              disabled={isLoading}
              className="input-field pl-10 text-sm w-full"
            />
          </div>
        </div>

        <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 rounded-xl space-y-1 text-xs text-blue-800 dark:text-blue-300">
          <p className="font-semibold flex items-center gap-1.5">
            <HelpCircle size={14} className="text-blue-600 dark:text-blue-400" />
            No Email Required for Reset
          </p>
          <p className="text-blue-700/90 dark:text-blue-300/90 leading-relaxed">
            PatentFind verifies your identity directly using your 5 configured personal security questions. No recovery emails or SMTP servers are needed.
          </p>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full flex items-center justify-center gap-2 mt-4 text-sm"
        >
          {isLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Verifying account...</span>
            </>
          ) : (
            <>
              <span>Continue to Security Questions</span>
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </form>

      <div className="mt-8 pt-6 border-t border-[var(--color-border)] text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
        >
          <ArrowLeft size={14} /> Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
};

export default ForgotPasswordPage;
