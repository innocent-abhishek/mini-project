import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  FileSearch,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  ExternalLink,
  ChevronRight,
  Database,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import ThemeToggle from '../ui/ThemeToggle';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const navItems = [
  {
    name: 'Dashboard',
    path: '/admin',
    exact: true,
    icon: LayoutDashboard,
    description: 'System metrics & overview',
  },
  {
    name: 'Upload Patents',
    path: '/admin/upload',
    exact: false,
    icon: UploadCloud,
    description: 'Manual entry & bulk CSV import',
  },
  {
    name: 'Manage Patents',
    path: '/admin/patents',
    exact: false,
    icon: FileSearch,
    description: 'Search, filter, view & delete',
  },
];

const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate('/admin/login');
    }
  };

  const isNavActive = (item: typeof navItems[0]) => {
    if (item.exact) {
      return location.pathname === item.path;
    }
    return location.pathname.startsWith(item.path);
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col md:flex-row text-[var(--color-text-primary)]">
      {/* Mobile Top Header */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-[#07162E] text-white border-b border-[#14294E] sticky top-0 z-40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-md">
            <ShieldCheck size={18} className="text-white" />
          </div>
          <div>
            <span className="font-bold text-base tracking-tight text-white">
              Patent<span className="text-blue-400">Find</span>
            </span>
            <span className="ml-2 text-[10px] font-semibold bg-blue-900/60 text-blue-300 px-2 py-0.5 rounded-full border border-blue-700/50">
              Admin
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#0E244F] transition-colors"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#07162E] text-white flex flex-col border-r border-[#14294E] transition-transform duration-300 ease-in-out md:static md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-6 border-b border-[#14294E] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-700 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
              <ShieldCheck size={22} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-xl tracking-tight text-white">
                  Patent<span className="text-blue-400">Find</span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full border border-blue-400/30">
                  Admin
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Management Portal</p>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden text-slate-400 hover:text-white p-1"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Section */}
        <div className="flex-1 px-4 py-6 overflow-y-auto space-y-6">
          <div>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Navigation
            </p>
            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`group flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                      active
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                        : 'text-slate-300 hover:bg-[#0E244F] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-1.5 rounded-lg transition-colors ${
                          active ? 'bg-white/10 text-white' : 'text-slate-400 group-hover:text-blue-400'
                        }`}
                      >
                        <Icon size={18} />
                      </div>
                      <div>
                        <div className="leading-snug">{item.name}</div>
                        <div
                          className={`text-[11px] font-normal line-clamp-1 ${
                            active ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {item.description}
                        </div>
                      </div>
                    </div>
                    {active && <ChevronRight size={14} className="text-white/70" />}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Quick Database Status Widget */}
          <div className="bg-[#0B1F46] rounded-xl p-3.5 border border-[#1A3464]">
            <div className="flex items-center gap-2 mb-2">
              <Database size={14} className="text-emerald-400" />
              <span className="text-xs font-semibold text-slate-200">Database Active</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              PostgreSQL 18 connected. Patent database active.
            </p>
            <div className="mt-2.5 pt-2 border-t border-[#1A3464] flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Database</span>
              <span className="font-mono text-emerald-400 font-medium">patentfind</span>
            </div>
          </div>
        </div>

        {/* Sidebar Footer: Profile & Sign Out */}
        <div className="p-4 border-t border-[#14294E] bg-[#051124]">
          <div className="flex items-center justify-between mb-3 px-2">
            <span className="text-[11px] font-medium text-slate-400">Appearance</span>
            <ThemeToggle />
          </div>

          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B1F46] border border-[#1A3464]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-600/30 border border-blue-500/40 text-blue-300 font-bold text-xs flex items-center justify-center shrink-0">
                {user?.firstName ? user.firstName[0].toUpperCase() : 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out of Admin Portal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
};

export default AdminLayout;
