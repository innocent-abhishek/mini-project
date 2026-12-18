import React, { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowRight, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import PasswordStrength from '../../components/ui/PasswordStrength';
import { apiClient } from '../../lib/apiClient';

const passwordValidation = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character')
  .refine((val) => val === val.trim(), 'Password cannot contain leading or trailing spaces');

const resetPasswordSchema = z
  .object({
    password: passwordValidation,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

const ResetPasswordPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const passwordValue = watch('password', '');

  const onSubmit = async (data: ResetPasswordFormData) => {
    if (!token) {
      setErrorMessage('Reset token is missing from the link URL.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      const response = await apiClient.post('/auth/reset-password', {
        token,
        password: data.password,
        confirmPassword: data.confirmPassword,
      });

      if (response.data.success) {
        setIsSuccess(true);
        toast.success('Your password has been successfully updated.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to reset password. The link may have expired or was already used.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <AuthLayout
        title="Password Updated"
        subtitle="Your new credentials are now active across PatentFind"
        badge="Success"
      >
        <div className="text-center py-4 space-y-5 animate-fade-in">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400 shadow-inner">
            <CheckCircle2 size={32} />
          </div>

          <div className="space-y-2">
            <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
              Password Reset Complete
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed max-w-sm mx-auto">
              Your password has been safely updated. In accordance with security best practices, all prior active sessions have been automatically terminated.
            </p>
          </div>

          <div className="pt-2">
            <Link
              to="/login"
              className="btn-primary w-full inline-flex items-center justify-center gap-2 text-sm"
            >
              Sign In with New Password <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create New Password"
      subtitle="Ensure your new password meets the security requirements below"
      badge="Password Recovery"
    >
      {errorMessage && (
        <div className="mb-5 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-3 animate-fade-in">
          <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs text-red-700 dark:text-red-300 font-medium leading-relaxed">
              {errorMessage}
            </p>
            {errorMessage.toLowerCase().includes('expired') || errorMessage.toLowerCase().includes('invalid') ? (
              <Link
                to="/forgot-password"
                className="mt-2 inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Request a new password reset link &rarr;
              </Link>
            ) : null}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {/* New Password */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
            New Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock size={17} />
            </div>
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Enter new strong password"
              disabled={isLoading}
              className={`input-field pl-10 pr-10 text-sm ${
                errors.password ? 'border-red-500 focus:ring-red-500' : ''
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errors.password.message}</p>
          )}
        </div>

        {/* Real-time Password Strength Meter */}
        <PasswordStrength password={passwordValue} />

        {/* Confirm Password */}
        <div className="space-y-1 pt-1">
          <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
            Confirm New Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock size={17} />
            </div>
            <input
              {...register('confirmPassword')}
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter new password"
              disabled={isLoading}
              className={`input-field pl-10 pr-10 text-sm ${
                errors.confirmPassword ? 'border-red-500 focus:ring-red-500' : ''
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errors.confirmPassword.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full flex items-center justify-center gap-2 mt-4 text-sm"
        >
          {isLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Updating password...</span>
            </>
          ) : (
            <>
              <KeyRound size={17} />
              <span>Set New Password</span>
            </>
          )}
        </button>
      </form>

      <div className="mt-8 pt-6 border-t border-[var(--color-border)] text-center">
        <Link
          to="/login"
          className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
        >
          Return to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
};

export default ResetPasswordPage;
