import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, LogIn, AlertCircle, ShieldCheck, Lock, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { apiClient } from '../../lib/apiClient';
import { useAuth } from '../../contexts/AuthContext';

const adminLoginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Please enter a valid email address')
    .transform((val) => val.trim().toLowerCase()),
  password: z
    .string()
    .min(1, 'Password is required')
    .refine((val) => val.trim().length > 0, 'Password cannot be whitespace only'),
});

type AdminLoginFormData = z.infer<typeof adminLoginSchema>;

const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminLoginFormData>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: AdminLoginFormData) => {
    setIsLoading(true);
    setErrorMessage('');

    try {
      const response = await apiClient.post('/auth/login', {
        email: data.email,
        password: data.password,
        rememberMe: false,
      });

      if (response.data.success) {
        const user = response.data.user;
        if (user.role !== 'ADMIN') {
          // Log them out immediately — they are not an admin
          await apiClient.post('/auth/logout').catch(() => {});
          setErrorMessage('This portal is restricted to administrators only. Please use the regular login page.');
          return;
        }
        toast.success(`Welcome, Administrator ${user.firstName}!`);
        await refreshAuth();
        navigate('/admin', { replace: true });
      }
    } catch (err: any) {
      const message = err.response?.data?.message || 'Unable to connect to server. Please check your connection.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Administrator Login"
      subtitle="Restricted access — for system administrators only"
      badge="Admin Portal"
    >
      {/* Admin notice */}
      <div className="mb-5 p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50 rounded-xl flex items-start gap-3">
        <ShieldCheck size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-700 dark:text-amber-300 font-medium leading-relaxed">
          This is a restricted administrator portal. Unauthorized access attempts are logged.
          Regular users should{' '}
          <a href="/login" className="underline font-bold">
            sign in here instead
          </a>
          .
        </p>
      </div>

      {/* Error alert */}
      {errorMessage && (
        <div className="mb-5 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-3 animate-fade-in">
          <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <p className="text-xs text-red-700 dark:text-red-300 font-medium leading-relaxed">
            {errorMessage}
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {/* Email field */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
            Administrator Email <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Mail size={17} />
            </div>
            <input
              {...register('email')}
              type="email"
              autoComplete="email"
              placeholder="admin123@gmail.com"
              disabled={isLoading}
              className={`input-field pl-10 text-sm ${errors.email ? 'border-red-500 focus:ring-red-500' : ''}`}
            />
          </div>
          {errors.email && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errors.email.message}</p>
          )}
        </div>

        {/* Password field */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider">
            Admin Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock size={17} />
            </div>
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Administrator password"
              disabled={isLoading}
              className={`input-field pl-10 pr-10 text-sm ${errors.password ? 'border-red-500 focus:ring-red-500' : ''}`}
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

        {/* Submit button */}
        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full flex items-center justify-center gap-2 mt-4 text-sm"
        >
          {isLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Authenticating...</span>
            </>
          ) : (
            <>
              <LogIn size={17} />
              <span>Access Admin Portal</span>
            </>
          )}
        </button>
      </form>

      {/* Back to regular login */}
      <div className="mt-8 pt-6 border-t border-[var(--color-border)] text-center">
        <p className="text-xs text-[var(--color-text-secondary)]">
          Not an administrator?{' '}
          <a href="/login" className="font-bold text-blue-600 dark:text-blue-400 hover:underline">
            Return to user login
          </a>
        </p>
      </div>
    </AuthLayout>
  );
};

export default AdminLoginPage;
