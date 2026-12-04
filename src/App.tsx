/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import LandingPage from '@/pages/LandingPage';

// Each page loads only when it's opened, so a shopper opening a store link doesn't download
// the whole merchant dashboard.
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'));
const DashboardLayout = lazy(() => import('@/pages/dashboard/DashboardLayout'));
const OverviewPage = lazy(() => import('@/pages/dashboard/OverviewPage'));
const OnboardingPage = lazy(() => import('@/pages/dashboard/OnboardingPage'));
const ProductsPage = lazy(() => import('@/pages/dashboard/ProductsPage'));
const CustomersPage = lazy(() => import('@/pages/dashboard/CustomersPage'));
const OrdersPage = lazy(() => import('@/pages/dashboard/OrdersPage'));
const AiWorkforcePage = lazy(() => import('@/pages/dashboard/AiWorkforcePage'));
const AiChatPage = lazy(() => import('@/pages/dashboard/AiChatPage'));
const KnowledgeBasePage = lazy(() => import('@/pages/dashboard/KnowledgeBasePage'));
const AnalyticsPage = lazy(() => import('@/pages/dashboard/AnalyticsPage'));
const SalesReportsPage = lazy(() => import('@/pages/dashboard/SalesReportsPage'));
const AutomationsPage = lazy(() => import('@/pages/dashboard/AutomationsPage'));
const SettingsPage = lazy(() => import('@/pages/dashboard/SettingsPage'));
const StorefrontBuilderPage = lazy(() => import('@/pages/dashboard/StorefrontBuilderPage'));
const PayoutsPage = lazy(() => import('@/pages/dashboard/PayoutsPage'));
const SubscriptionsPage = lazy(() => import('@/pages/dashboard/SubscriptionsPage'));
const AdminDashboardPage = lazy(() => import('@/pages/dashboard/AdminDashboardPage'));
const StorefrontPublicPage = lazy(() => import('@/pages/StorefrontPublicPage'));
const FounderFundPage = lazy(() => import('@/pages/FounderFundPage'));

function PageLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">
      <div className="w-8 h-8 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <Router>
            <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/fund" element={<FounderFundPage />} />
              <Route path="/support-founder" element={<FounderFundPage />} />
              <Route path="/store/:businessId" element={<StorefrontPublicPage />} />
              
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard/onboarding" element={<OnboardingPage />} />
                
                <Route path="/dashboard" element={<DashboardLayout />}>
                  <Route index element={<OverviewPage />} />
                  <Route path="products" element={<ProductsPage />} />
                  <Route path="customers" element={<CustomersPage />} />
                  <Route path="orders" element={<OrdersPage />} />
                  <Route path="reports" element={<SalesReportsPage />} />
                  <Route path="ai" element={<AiWorkforcePage />} />
                  <Route path="chat" element={<AiChatPage />} />
                  <Route path="knowledge" element={<KnowledgeBasePage />} />
                  <Route path="automations" element={<AutomationsPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="payouts" element={<PayoutsPage />} />
                  <Route path="subscriptions" element={<SubscriptionsPage />} />
                  <Route path="fund" element={<FounderFundPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="storefront" element={<StorefrontBuilderPage />} />
                  <Route path="admin" element={<AdminDashboardPage />} />
                </Route>
              </Route>
              
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </Router>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

