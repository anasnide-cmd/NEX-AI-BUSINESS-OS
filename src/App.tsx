/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import DashboardLayout from '@/pages/dashboard/DashboardLayout';
import OverviewPage from '@/pages/dashboard/OverviewPage';
import OnboardingPage from '@/pages/dashboard/OnboardingPage';
import ProductsPage from '@/pages/dashboard/ProductsPage';
import CustomersPage from '@/pages/dashboard/CustomersPage';
import OrdersPage from '@/pages/dashboard/OrdersPage';
import AiWorkforcePage from '@/pages/dashboard/AiWorkforcePage';
import AiChatPage from '@/pages/dashboard/AiChatPage';
import KnowledgeBasePage from '@/pages/dashboard/KnowledgeBasePage';
import AnalyticsPage from '@/pages/dashboard/AnalyticsPage';
import AutomationsPage from '@/pages/dashboard/AutomationsPage';
import SettingsPage from '@/pages/dashboard/SettingsPage';
import StorefrontBuilderPage from '@/pages/dashboard/StorefrontBuilderPage';
import PayoutsPage from '@/pages/dashboard/PayoutsPage';
import SubscriptionsPage from '@/pages/dashboard/SubscriptionsPage';
import AdminDashboardPage from '@/pages/dashboard/AdminDashboardPage';
import StorefrontPublicPage from '@/pages/StorefrontPublicPage';
import FounderFundPage from '@/pages/FounderFundPage';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <Router>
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
          </Router>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

