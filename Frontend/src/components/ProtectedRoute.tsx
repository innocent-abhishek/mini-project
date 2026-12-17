import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, AuthUser } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: AuthUser['role'][];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={36} className="text-blue-600 animate-spin" />
          <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
            Validating session...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const loginPath = allowedRoles?.includes('ADMIN') ? '/admin/login' : '/login';
    return <Navigate to={loginPath} state={{ from: location, message: 'Please sign in to access this page.' }} replace />;
  }

  // Role check
  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    // Admin trying to access regular app → redirect to admin dashboard
    if (user.role === 'ADMIN') {
      return <Navigate to="/admin" replace />;
    }
    // Regular user trying to access admin → back to their app
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
