import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Clock, Loader2, ArrowRight, RefreshCw, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from './AuthLayout';
import { apiClient } from '../../lib/apiClient';

type VerificationStatus = 'loading' | 'success' | 'expired' | 'error';

const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [status, setStatus] = useState<VerificationStatus>('loading');
  const [statusMessage, setStatusMessage] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setStatusMessage('No verification token provided in the URL.');
      return;
    }

    const verifyToken = async () => {
      try {
        const response = await apiClient.get(`/auth/verify-email?token=${encodeURIComponent(token)}`);
        setStatus('success');
        setStatusMessage(response.data.message || 'Your email has been verified successfully!');
        toast.success('Email verified successfully!');
      } catch (err: any) {
        const errData = err.response?.data;
        const msg = errData?.message || 'Verification failed. The link may be invalid or expired.';
        setStatusMessage(msg);
        if (errData?.code === 'TOKEN_EXPIRED' || msg.toLowerCase().includes('expired')) {
          setStatus('expired');
        } else {
          setStatus('error');
        }
      }
    };

    verifyToken();
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim()) return;

    setIsResending(true);
    try {
      await apiClient.post('/auth/resend-verification', { email: resendEmail.trim() });
      setResendSuccess(true);
      toast.success('If the account exists and is unverified, a new link has been dispatched.');
    } catch (err: any) {
      toast.error('Failed to request new verification link. Please try again.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthLayout
      title="Email Verification"
      subtitle="Validating your email address to activate your PatentFind account"
      badge="Account Activation"
    >
      <div className="py-4 animate-fade-in">
        {/* Loading */}
        {status === 'loading' && (
          <div className="text-center py-8 space-y-4">
            <Loader2 size={38} className="text-blue-600 animate-spin mx-auto" />
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              Verifying token...
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Communicating with security server, please wait a moment.
            </p>
          </div>
        )}

        {/* Success */}
        {status === 'success' && (
          <div className="text-center space-y-5">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400 shadow-inner">
              <CheckCircle2 size={32} />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                Email Address Verified!
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed max-w-sm mx-auto">
                {statusMessage}
              </p>
            </div>

            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-xs text-emerald-800 dark:text-emerald-300">
              Your account status is now <strong>Active</strong>. You can sign in and begin exploring PatentFind.
            </div>

            <div className="pt-2">
              <Link
                to="/login"
                className="btn-primary w-full inline-flex items-center justify-center gap-2 text-sm"
              >
                Sign In to Your Account <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}

        {/* Expired */}
        {status === 'expired' && (
          <div className="text-center space-y-5">
            <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/40 rounded-full flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400 shadow-inner">
              <Clock size={32} />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                Verification Link Expired
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed max-w-sm mx-auto">
                {statusMessage} Verification links expire 24 hours after issuance to maintain account security.
              </p>
            </div>

            {resendSuccess ? (
              <div className="p-4 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 rounded-xl text-xs text-blue-700 dark:text-blue-300">
                A fresh verification link has been sent if an unverified account exists. Please check your inbox.
              </div>
            ) : (
              <form onSubmit={handleResend} className="space-y-3 pt-2 text-left">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Enter your email to receive a new link:
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={resendEmail}
                    onChange={(e) => setResendEmail(e.target.value)}
                    placeholder="name@university.edu"
                    disabled={isResending}
                    className="input-field text-xs flex-1"
                  />
                  <button
                    type="submit"
                    disabled={isResending}
                    className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5 shrink-0"
                  >
                    <RefreshCw size={13} className={isResending ? 'animate-spin' : ''} />
                    {isResending ? 'Sending...' : 'Resend'}
                  </button>
                </div>
              </form>
            )}

            <div className="pt-2">
              <Link to="/login" className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">
                Return to Sign In
              </Link>
            </div>
          </div>
        )}

        {/* Error */}
        {status === 'error' && (
          <div className="text-center space-y-5">
            <div className="w-16 h-16 bg-red-100 dark:bg-red-950/40 rounded-full flex items-center justify-center mx-auto text-red-600 dark:text-red-400 shadow-inner">
              <XCircle size={32} />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                Verification Failed
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed max-w-sm mx-auto">
                {statusMessage}
              </p>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-slate-800/40 border border-[var(--color-border)] rounded-xl text-xs text-[var(--color-text-secondary)]">
              Ensure you opened the full link sent to your registered email address. If the link was previously redeemed, your email is already verified.
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
              <Link
                to="/login"
                className="btn-primary inline-flex items-center justify-center gap-2 text-xs"
              >
                Go to Sign In
              </Link>
              <Link
                to="/register"
                className="btn-secondary inline-flex items-center justify-center gap-2 text-xs"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
};

export default VerifyEmailPage;
