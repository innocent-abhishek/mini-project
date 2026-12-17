import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileSearch, LogOut, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import ThemeToggle from '../components/ui/ThemeToggle';
import toast from 'react-hot-toast';

const AppPlaceholder: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Signed out successfully.');
      navigate('/', { replace: true });
    } catch {
      toast.error('Sign out failed');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] transition-colors duration-200">
      {/* Top Navbar */}
      <header className="w-full flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-navy-800 rounded-lg flex items-center justify-center shadow-md">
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
        </div>

        <div className="flex items-center gap-4">
          <ThemeToggle />
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 rounded-lg transition-colors border border-red-200 dark:border-red-900/40"
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-xl text-center p-8 sm:p-12 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xl space-y-6 animate-fade-in">
          <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <ShieldCheck size={36} />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold border border-emerald-200 dark:border-emerald-800/40">
              <CheckCircle2 size={13} /> Authenticated Session
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
              Authentication successful.
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed max-w-md mx-auto">
              PatentFind workspace will be available in the next development phase.
            </p>
          </div>

          {/* User Profile Summary Card */}
          {user && (
            <div className="p-4 bg-gray-50 dark:bg-slate-800/50 border border-[var(--color-border)] rounded-xl text-left text-xs space-y-2">
              <div className="flex justify-between items-center border-b border-[var(--color-border)] pb-2">
                <span className="font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider text-[10px]">
                  Session Profile
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                  {user.role}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[var(--color-text-primary)]">
                <div>
                  <span className="text-[var(--color-text-secondary)] block text-[11px]">User Name</span>
                  <span className="font-semibold">{user.firstName} {user.lastName}</span>
                </div>
                <div>
                  <span className="text-[var(--color-text-secondary)] block text-[11px]">Account Email</span>
                  <span className="font-semibold truncate block">{user.email}</span>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-center gap-3">
            <Link
              to="/"
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              &larr; View Public Landing Page
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AppPlaceholder;
