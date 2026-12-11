import React from 'react';
import { Link } from 'react-router-dom';
import { FileSearch, Sparkles, ShieldCheck, Database, Award, ArrowLeft } from 'lucide-react';
import ThemeToggle from '../../components/ui/ThemeToggle';

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: string;
  layout?: 'split' | 'centered';
  maxWidthClass?: string;
}

const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  title,
  subtitle,
  badge,
  layout = 'split',
  maxWidthClass,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] transition-colors duration-200">
      {/* Top Bar */}
      <header className="w-full flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-navy-800 rounded-lg flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
            <FileSearch size={20} className="text-white" />
          </div>
          <div>
            <span className="font-extrabold text-xl text-[var(--color-primary-navy)] dark:text-white tracking-tight">
              Patent<span className="text-blue-600 dark:text-blue-400">Find</span>
            </span>
            <span className="text-[10px] text-[var(--color-text-secondary)] block -mt-1 font-medium">
              Search. Discover. Innovate.
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Home
          </Link>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Container */}
      {layout === 'centered' ? (
        <main className="flex-1 py-8 sm:py-12 lg:py-14 px-4 sm:px-6 lg:px-8 flex justify-center items-start">
          <div className={`w-full ${maxWidthClass || 'max-w-[1100px]'} bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xl p-6 sm:p-10 lg:p-12 transition-all`}>
            {badge && (
              <div className="inline-block px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-semibold uppercase tracking-wider mb-3">
                {badge}
              </div>
            )}
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-[var(--color-text-secondary)] mt-1.5 mb-8">
              {subtitle}
            </p>

            {children}
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col lg:flex-row">
          {/* Left Column: Visual Brand & Innovation Highlights */}
          <div className="hidden lg:flex lg:w-5/12 bg-gradient-to-br from-[#0B1F46] via-[#0E2A5D] to-[#1266D5] p-12 text-white flex-col justify-between relative overflow-hidden">
            {/* Subtle geometric pattern overlay */}
            <div
              className="absolute inset-0 opacity-10 pointer-events-none"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(255,255,255,0.2) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.15) 1px, transparent 1px)',
                backgroundSize: '32px 32px',
                backgroundPosition: '0 0, 16px 16px',
              }}
            />

            {/* Top highlight */}
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-medium text-blue-200 mb-6">
                <Sparkles size={14} className="text-blue-300" />
                <span>Next-Generation Patent Platform</span>
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight leading-tight text-white mb-4">
                Empowering Researchers, Students & IP Attorneys
              </h2>
              <p className="text-blue-100/80 text-sm leading-relaxed max-w-md">
                Secure, role-based access designed to accelerate intellectual property analysis, prior art exploration, and scholarly innovation.
              </p>
            </div>

            {/* Middle feature cards */}
            <div className="relative z-10 space-y-4 my-8">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                  <Database size={16} className="text-blue-300" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Verified Data Infrastructure</h4>
                  <p className="text-xs text-blue-100/70 mt-0.5">
                    Consistent schema architecture supporting multi-jurisdictional patent specifications and classifications.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                  <Award size={16} className="text-blue-300" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Tailored Stakeholder Roles</h4>
                  <p className="text-xs text-blue-100/70 mt-0.5">
                    Specific verification flows for Students, Researchers, and Bar Council registered Attorneys.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                  <ShieldCheck size={16} className="text-blue-300" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Enterprise-Grade Security</h4>
                  <p className="text-xs text-blue-100/70 mt-0.5">
                    Argon2id cryptographic hashing, refresh token rotation, and HTTP-only cookie isolation.
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom badge */}
            <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-blue-200/70">
              <span>PatentFind v1.0 • Phase 1</span>
              <span>Search. Discover. Innovate.</span>
            </div>
          </div>

          {/* Right Column: Form Area */}
          <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
            <div className="w-full max-w-lg bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xl p-6 sm:p-10">
              {badge && (
                <div className="inline-block px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-semibold uppercase tracking-wider mb-3">
                  {badge}
                </div>
              )}
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
                {title}
              </h1>
              <p className="text-sm text-[var(--color-text-secondary)] mt-1 mb-6">
                {subtitle}
              </p>

              {children}
            </div>
          </div>
        </main>
      )}
    </div>
  );
};

export default AuthLayout;
