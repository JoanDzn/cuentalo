import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { GoogleOAuthProvider } from '@react-oauth/google';
import LandingPage from './components/LandingPage';
import AuthScreen from './components/AuthScreen';
import CookieBanner from './components/CookieBanner';
import OfflineBanner from './components/OfflineBanner';
import ProtectedRoute from './components/ProtectedRoute';
import PublicRoute from './components/PublicRoute';
import { isNativeMobileApp } from './utils/nativePlatform';
import { authService, User } from './services/authService';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MobilePreviewPage = lazy(() => import('./pages/MobilePreviewPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const LegalPage = lazy(() => import('./components/LegalPage'));
const NotFoundPage = lazy(() => import('./components/NotFoundPage'));

const AdminLayout = lazy(() => import('./pages/admin/Layout'));
const AdminLoginPage = lazy(() => import('./pages/admin/LoginPage'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const AdminVoiceAudit = lazy(() => import('./pages/admin/VoiceAudit'));
const AdminLogs = lazy(() => import('./pages/admin/Logs'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));

const RouteFallback = () => (
  <div className="min-h-screen w-full flex items-center justify-center bg-[#F5F5F5] dark:bg-[#0C0C0E]">
    <div className="w-7 h-7 rounded-full border-2 border-neutral-300 dark:border-white/20 border-t-neutral-900 dark:border-t-white animate-spin" />
  </div>
);

const NativeHomeRedirect: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return authService.onAuthStateChange((currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
  }, []);

  if (loading) return <RouteFallback />;
  return <Navigate to={user ? '/dashboard' : '/auth'} replace />;
};

const AnimatedRoutes = () => {
  const location = useLocation();
  const isNativeApp = isNativeMobileApp();

  const showCookieBanner = !isNativeApp && location.pathname !== '/mobile' && location.pathname !== '/preview';

  return (
    <>
      <Suspense fallback={<RouteFallback />}>
        <AnimatePresence mode="wait">
          <div
            key={location.pathname}
            className={isNativeApp ? 'w-full h-[100dvh] overflow-hidden' : 'w-full min-h-screen'}
          >
          <Routes location={location}>
            <Route
              path="/"
              element={
                isNativeApp ? (
                  <NativeHomeRedirect />
                ) : (
                  <PublicRoute>
                    <LandingPage />
                  </PublicRoute>
                )
              }
            />
            <Route path="/mobile" element={<MobilePreviewPage />} />
            <Route path="/preview" element={<Navigate to="/mobile" replace />} />
            <Route path="/login" element={<Navigate to="/auth" replace />} />
            <Route path="/app" element={<Navigate to="/dashboard" replace />} />
            <Route
              path="/auth"
              element={
                <PublicRoute>
                  <AuthScreen />
                </PublicRoute>
              }
            />
            <Route
              path="/auth/forgot-password"
              element={
                <PublicRoute>
                  <ForgotPasswordPage />
                </PublicRoute>
              }
            />
            <Route
              path="/auth/reset-password/:token"
              element={
                <PublicRoute>
                  <ResetPasswordPage />
                </PublicRoute>
              }
            />

            <Route path="/privacidad" element={<LegalPage section="privacy" />} />
            <Route path="/terminos" element={<LegalPage section="terms" />} />

            <Route path="/admin/login" element={<AdminLoginPage />} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="logs" element={<AdminLogs />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="voice" element={<AdminVoiceAudit />} />
            </Route>

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </AnimatePresence>
    </Suspense>
      {showCookieBanner && <CookieBanner />}
    </>
  );
};

function App() {
  const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
  const isNativeApp = isNativeMobileApp();

  useEffect(() => {
    document.documentElement.classList.toggle('cuentalo-mobile-lock', isNativeApp);
    return () => {
      document.documentElement.classList.remove('cuentalo-mobile-lock');
    };
  }, [isNativeApp]);

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <BrowserRouter>
        <OfflineBanner />
        <AnimatedRoutes />
      </BrowserRouter>
    </GoogleOAuthProvider>
  );
}

export default App;
