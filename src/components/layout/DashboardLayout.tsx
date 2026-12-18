import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileSearch,
  LogOut,
  GraduationCap,
  FlaskConical,
  Scale,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import ThemeToggle from '../ui/ThemeToggle';
import toast from 'react-hot-toast';

interface DashboardLayoutProps {
  children: React.ReactNode;
  activeRole: 'STUDENT' | 'RESEARCHER' | 'ATTORNEY' | 'ADMIN';
}

const getRoleConfig = (role: 'STUDENT' | 'RESEARCHER' | 'ATTORNEY' | 'ADMIN') => {
  switch (role) {
    case 'STUDENT':
      return {
        label: 'Student Workspace',
        icon: GraduationCap,
        badgeClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        accentColor: 'text-emerald-600',
      };
    case 'RESEARCHER':
      return {
        label: 'Researcher Portal',
        icon: FlaskConical,
        badgeClass: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
        accentColor: 'text-blue-600',
      };
    case 'ATTORNEY':
      return {
        label: 'Patent Attorney Workspace',
        icon: Scale,
        badgeClass: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
        accentColor: 'text-indigo-600',
      };
    case 'ADMIN':
    default:
      return {
        label: 'Admin Workspace',
        icon: Shield,
        badgeClass: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
        accentColor: 'text-red-600',
      };
  }
};

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, activeRole }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const roleConfig = getRoleConfig(activeRole);
  const RoleIcon = roleConfig.icon;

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
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-md shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo + Role Badge */}
            <div className="flex items-center gap-3 sm:gap-4">
              <Link to="/" className="flex items-center gap-2.5 group">
                <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-navy-800 rounded-xl flex items-center justify-center shadow-md shadow-blue-500/10">
                  <FileSearch size={20} className="text-white" />
                </div>
                <div>
                  <span className="font-extrabold text-xl text-[var(--color-primary-navy)] dark:text-white tracking-tight">
                    Patent<span className="text-blue-600 dark:text-blue-400">Find</span>
                  </span>
                  <span className="text-[10px] text-[var(--color-text-secondary)] block -mt-1 font-medium hidden sm:block">
                    Search. Discover. Innovate.
                  </span>
                </div>
              </Link>

              {/* Stakeholder Role Badge */}
              <div className="h-6 w-px bg-[var(--color-border)] hidden sm:block" />

              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${roleConfig.badgeClass}`}
              >
                <RoleIcon size={13} className={roleConfig.accentColor} />
                <span>{roleConfig.label}</span>
              </div>
            </div>

            {/* User Profile & Actions */}
            <div className="flex items-center gap-2 sm:gap-3">
              <ThemeToggle />

              {user && (
                <div className="hidden md:flex flex-col text-right pr-2">
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    {user.firstName} {user.lastName}
                  </span>
                  <span className="text-[10px] text-[var(--color-text-secondary)] truncate max-w-[150px]">
                    {user.email}
                  </span>
                </div>
              )}

              <Link
                to="/security-questions"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg)] rounded-xl transition-colors border border-[var(--color-border)]"
                title="Manage Password Recovery Security Questions"
              >
                <Shield size={13} />
                <span className="hidden sm:inline">Security Questions</span>
              </Link>

              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50/80 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 rounded-xl transition-colors border border-red-200 dark:border-red-900/40"
                title="Sign out of PatentFind"
              >
                <LogOut size={13} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-[var(--color-border)] py-6 bg-[var(--color-surface)]/60 text-center text-xs text-[var(--color-text-secondary)]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} PatentFind. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link to="/privacy-policy" className="hover:text-blue-600 transition-colors">Privacy Policy</Link>
            <span>&bull;</span>
            <Link to="/terms" className="hover:text-blue-600 transition-colors">Terms of Service</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
