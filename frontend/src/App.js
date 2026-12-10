import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { LazyMotion, MotionConfig, domAnimation } from 'framer-motion';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { isAdmin } from './utils/roles';
import LoginPage from './pages/auth/LoginPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import TicketsPage from './pages/tickets/TicketsPage';
import NewTicketPage from './pages/tickets/NewTicketPage';
import ProfilePage from './pages/profile/ProfilePage';
import MainLayout from './components/layout/MainLayout';
import AgentsPage from './pages/users/AgentsPage';
import TicketView from './pages/tickets/TicketView';
import DepartmentsPage from './pages/departments/DepartmentsPage';
import TeamsPage from './pages/teams/TeamsPage';
import CategoriesPage from './pages/categories/CategoriesPage';
import SupportEmailsPage from './pages/settings/SupportEmailsPage';
import AdminSettingsPage from './pages/settings/AdminSettingsPage';

const PrivateRoute = ({ children, requireAdmin }) => {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#F4F6FA] dark:bg-[#090B10]">
        <div className="animate-spin rounded-full h-7 w-7 border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-white"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && !isAdmin(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

const DefaultRoute = () => {
  const { loading } = useAuth();

  if (loading) {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get('sso_data')) {
    return null;
  }

  return <Navigate to="/dashboard" replace />;
};

function App() {
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <ThemeProvider>
            <Router>
              <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/"
              element={
                <PrivateRoute>
                  <MainLayout>
                    <DefaultRoute />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <PrivateRoute>
                  <MainLayout>
                    <DashboardPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/tickets"
              element={
                <PrivateRoute>
                  <MainLayout>
                    <TicketsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/tickets/:id"
              element={
                <PrivateRoute>
                  <MainLayout>
                    <TicketView />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/tickets/new"
              element={
                <PrivateRoute>
                  <MainLayout>
                    <NewTicketPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <PrivateRoute>
                  <MainLayout>
                    <ProfilePage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/agents"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <AgentsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/employees"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <AgentsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/departments"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <DepartmentsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/teams"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <TeamsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/categories"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <CategoriesPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/support-emails"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <SupportEmailsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <PrivateRoute requireAdmin>
                  <MainLayout>
                    <AdminSettingsPage />
                  </MainLayout>
                </PrivateRoute>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
              <ToastContainer position="top-right" autoClose={3000} hideProgressBar newestOnTop style={{ zIndex: 9999 }} />
            </Router>
          </ThemeProvider>
        </AuthProvider>
      </MotionConfig>
    </LazyMotion>
  );
}

export default App;
