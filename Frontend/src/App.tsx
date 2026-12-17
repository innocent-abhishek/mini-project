import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import SecurityQuestionsPage from './pages/auth/SecurityQuestionsPage';
import VerifyEmailPage from './pages/auth/VerifyEmailPage';
import AdminLoginPage from './pages/auth/AdminLoginPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import UploadPatentsPage from './pages/admin/UploadPatentsPage';
import ManagePatentsPage from './pages/admin/ManagePatentsPage';
import PatentDetailsPage from './pages/admin/PatentDetailsPage';
import StudentDashboardPage from './pages/student/StudentDashboardPage';
import ResearcherDashboardPage from './pages/researcher/ResearcherDashboardPage';
import AttorneyDashboardPage from './pages/attorney/AttorneyDashboardPage';
import AppPlaceholder from './pages/AppPlaceholder';
import PrivacyPage from './pages/PrivacyPage';
import TermsPage from './pages/TermsPage';
import SearchPerformancePage from './pages/SearchPerformancePage';
import { useAuth } from './contexts/AuthContext';

const RoleBasedRedirect: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  switch (user.role) {
    case 'ADMIN':
      return <Navigate to="/admin" replace />;
    case 'STUDENT':
      return <Navigate to="/student/dashboard" replace />;
    case 'RESEARCHER':
      return <Navigate to="/researcher/dashboard" replace />;
    case 'ATTORNEY':
      return <Navigate to="/attorney/dashboard" replace />;
    default:
      return <Navigate to="/" replace />;
  }
};

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/search-performance" element={<SearchPerformancePage />} />
            <Route path="/privacy-policy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            {/* Authenticated Security Questions Management */}
            <Route
              path="/security-questions"
              element={
                <ProtectedRoute>
                  <SecurityQuestionsPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Login — publicly accessible so admin can log in */}
            <Route path="/admin/login" element={<AdminLoginPage />} />

            {/* Admin Navigation Routes — protected, admin role required */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/upload"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <UploadPatentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/patents"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <ManagePatentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/patents/:id"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'STUDENT', 'RESEARCHER', 'ATTORNEY']}>
                  <PatentDetailsPage />
                </ProtectedRoute>
              }
            />

            {/* Common Patent Details Route for All Authenticated Stakeholders */}
            <Route
              path="/patents/:id"
              element={
                <ProtectedRoute allowedRoles={['ADMIN', 'STUDENT', 'RESEARCHER', 'ATTORNEY']}>
                  <PatentDetailsPage />
                </ProtectedRoute>
              }
            />

            {/* Role-Based Search Dashboards */}
            <Route
              path="/student/dashboard"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/researcher/dashboard"
              element={
                <ProtectedRoute allowedRoles={['RESEARCHER']}>
                  <ResearcherDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/attorney/dashboard"
              element={
                <ProtectedRoute allowedRoles={['ATTORNEY']}>
                  <AttorneyDashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Protected Post-Login Role-Aware Redirect Route */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <RoleBasedRedirect />
                </ProtectedRoute>
              }
            />

            {/* Fallback route */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          {/* Toast Notification Provider */}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: 'var(--color-surface)',
                color: 'var(--color-text-primary)',
                border: '1px solid var(--color-border)',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                borderRadius: '0.75rem',
                fontSize: '0.875rem',
                padding: '0.75rem 1rem',
              },
              success: {
                iconTheme: {
                  primary: '#168653',
                  secondary: '#FFFFFF',
                },
              },
              error: {
                iconTheme: {
                  primary: '#D93646',
                  secondary: '#FFFFFF',
                },
              },
            }}
          />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
