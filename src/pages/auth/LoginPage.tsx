import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, LogIn, AlertCircle, CheckCircle2, Mail, Lock, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { apiClient } from '../../lib/apiClient';
import { useAuth } from '../../contexts/AuthContext';

const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Please enter a valid email address')
    .transform((val) => val.trim().toLowerCase()),
  password: z
    .string()
    .min(1, 'Password is required')
    .refine((val) => val.trim().length > 0, 'Password cannot be whitespace only'),
  rememberMe: z.boolean().optional(),
});

type LoginFormData = z.infer<typeof loginSchema>;

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshAuth } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isUnverified, setIsUnverified] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendStatus, setResendStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  // Check if we arrived from another route with a status message
  const stateMessage = (location.state as { message?: string } | null)?.message;

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    setErrorMessage('');
    setIsUnverified(false);
    setResendStatus('idle');

    try {
      const response = await apiClient.post('/auth/login', {
        email: data.email,
        password: data.password,
        rememberMe: data.rememberMe,
      });

      if (response.data.success) {
        toast.success(`Welcome back, ${response.data.user.firstName}!`);
        await refreshAuth();
        const role = response.data.user?.role;
        if (role === 'ADMIN') {
          navigate('/admin', { replace: true });
        } else if (role === 'STUDENT') {
          navigate('/student/dashboard', { replace: true });
        } else if (role === 'RESEARCHER') {
          navigate('/researcher/dashboard', { replace: true });
        } else if (role === 'ATTORNEY') {
          navigate('/attorney/dashboard', { replace: true });
        } else {
          navigate('/app', { replace: true });
        }
      }
    } catch (err: any) {
      const errResponse = err.response?.data;
      const message = errResponse?.message || 'Unable to connect to server. Please check your connection.';
      const code = errResponse?.code;

      if (code === 'EMAIL_NOT_VERIFIED' || message.toLowerCase().includes('not been verified')) {
        setIsUnverified(true);
        setUnverifiedEmail(data.email);
        setErrorMessage('Your email address has not been verified yet. Please verify your email before logging in.');
      } else {
        setErrorMessage(message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    setResendStatus('sending');
    try {
      await apiClient.post('/auth/resend-verification', { email: unverifiedEmail });
      setResendStatus('sent');
      toast.success('Verification instructions sent. Please check your inbox.');
    } catch (err: any) {
      setResendStatus('error');
      const msg = err.response?.data?.message || 'Failed to resend verification email. Please try again later.';
      toast.error(msg);
    }
  };

  return (
    <AuthLayout
      title="Welcome Back"
      subtitle="Sign in to your PatentFind account to continue"
      badge="Authentication"
    >
      {/* State or redirect notice */}
      {stateMessage && (
        <div className="mb-5 p-3.5 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700/50 rounded-xl flex items-start gap-3">
          <AlertCircle size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">{stateMessage}</p>
        </div>
      )}

      {/* Error alert */}
      {errorMessage && (
        <div className="mb-5 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-3 animate-fade-in">
          <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs text-red-700 dark:text-red-300 font-medium leading-relaxed">
              {errorMessage}
            </p>
            {isUnverified && (
              <div className="mt-3 pt-3 border-t border-red-200/60 dark:border-red-800/40">
                {resendStatus === 'sent' ? (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 size={14} /> Verification link sent! Check your spam folder if needed.
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={resendStatus === 'sending'}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={resendStatus === 'sending' ? 'animate-spin' : ''} />
                    {resendStatus === 'sending' ? 'Sending link...' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {/* Email field */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
            Email Address <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Mail size={17} />
            </div>
            <input
              {...register('email')}
              type="email"
              autoComplete="email"
              placeholder="e.g. name@university.edu"
              disabled={isLoading}
              className={`input-field pl-10 text-sm ${
                errors.email ? 'border-red-500 focus:ring-red-500' : ''
              }`}
            />
          </div>
          {errors.email && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errors.email.message}</p>
          )}
        </div>

        {/* Password field */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
              Password <span className="text-red-500">*</span>
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline focus:outline-none"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock size={17} />
            </div>
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={isLoading}
              className={`input-field pl-10 pr-10 text-sm ${
                errors.password ? 'border-red-500 focus:ring-red-500' : ''
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errors.password.message}</p>
          )}
        </div>

        {/* Remember me option */}
        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              {...register('rememberMe')}
              type="checkbox"
              className="w-4 h-4 text-blue-600 border-[var(--color-border)] rounded focus:ring-blue-500 focus:ring-offset-0 transition"
              disabled={isLoading}
            />
            <span className="text-xs text-[var(--color-text-secondary)] font-medium">
              Keep me signed in for 30 days
            </span>
          </label>
        </div>

        {/* Submit button */}
        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full flex items-center justify-center gap-2 mt-4 text-sm"
        >
          {isLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Verifying credentials...</span>
            </>
          ) : (
            <>
              <LogIn size={17} />
              <span>Sign In to PatentFind</span>
            </>
          )}
        </button>
      </form>

      {/* Registration link and Admin link */}
      <div className="mt-8 pt-6 border-t border-[var(--color-border)] space-y-3 text-center">
        <p className="text-xs text-[var(--color-text-secondary)]">
          Don't have an account yet?{' '}
          <Link
            to="/register"
            className="font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Create an account
          </Link>
        </p>
        <p className="text-[11px] text-[var(--color-text-secondary)] pt-1">
          System administrator?{' '}
          <Link
            to="/admin/login"
            className="font-medium text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:underline"
          >
            Administrator Portal &rarr;
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
};

export default LoginPage;
