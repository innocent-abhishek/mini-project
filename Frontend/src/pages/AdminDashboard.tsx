import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Users, FileText, Settings, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    window.location.href = '/admin/login';
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col">
      {/* Admin header */}
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center">
            <ShieldCheck size={20} className="text-white" />
          </div>
          <div>
            <span className="font-bold text-[var(--color-text-primary)] text-lg">
              Patent<span className="text-blue-600">Find</span>
            </span>
            <span className="ml-2 text-xs font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-700/50">
              Admin
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-[var(--color-text-secondary)]">
            {user?.firstName} {user?.lastName}
          </span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-semibold transition-colors"
          >
            <LogOut size={14} />
            Sign out
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)] mb-2">
            Administration Dashboard
          </h1>
          <p className="text-[var(--color-text-secondary)] mb-8">
            System overview and management tools for PatentFind platform.
          </p>

          {/* Status cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            {[
              { label: 'Platform Status', value: 'Operational', color: 'emerald', icon: '' },
              { label: 'Logged in as', value: `${user?.firstName} ${user?.lastName}`, color: 'blue', icon: '' },
              { label: 'Role', value: 'Administrator', color: 'amber', icon: '' },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-[var(--color-surface)] rounded-xl border border-[var(--color-border)] p-5"
              >
                <p className="text-xs text-[var(--color-text-secondary)] font-semibold uppercase tracking-wide mb-1">
                  {item.label}
                </p>
                <p className="text-base font-bold text-[var(--color-text-primary)]">
                  {item.icon ? `${item.icon} ` : ''}{item.value}
                </p>
              </div>
            ))}
          </div>

          {/* Admin tools placeholder */}
          <div className="bg-[var(--color-surface)] rounded-xl border border-[var(--color-border)] p-8 text-center">
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/40 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Settings size={28} className="text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-2">
              Administration Tools
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] max-w-md mx-auto mb-6">
              Full administrative features including user management, patent data configuration, and system settings will be implemented in Phase 2.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
              {[
                { icon: Users, label: 'User Management', desc: 'Coming in Phase 2' },
                { icon: FileText, label: 'Patent Data', desc: 'Coming in Phase 2' },
                { icon: Settings, label: 'System Settings', desc: 'Coming in Phase 2' },
              ].map(({ icon: Icon, label, desc }) => (
                <div
                  key={label}
                  className="p-4 rounded-xl border border-dashed border-[var(--color-border)] text-center opacity-60"
                >
                  <Icon size={22} className="text-[var(--color-text-secondary)] mx-auto mb-2" />
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">{label}</p>
                  <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Dev diagnostic link */}
          <div className="mt-6 p-4 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-700/50">
            <p className="text-xs text-[var(--color-text-secondary)]">
              <span className="font-semibold text-[var(--color-text-primary)]">Developer Tools:</span>{' '}
              <a
                href="/api/dev/status"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                MongoDB Status &amp; Diagnostic
              </a>
              {' '}·{' '}
              <Link to="/" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
                Return to Landing Page
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
