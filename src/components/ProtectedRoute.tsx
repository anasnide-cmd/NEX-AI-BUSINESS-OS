import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';

export default function ProtectedRoute() {
  const { user, loading: authLoading, business, businessLoading } = useAuth();
  const location = useLocation();
  
  if (authLoading || (user && businessLoading)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-900 mb-4" />
        <p className="text-sm text-zinc-500">Checking your workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // If they don't have a business, and they aren't already on the onboarding page, redirect them to it
  if (!business && location.pathname !== '/dashboard/onboarding') {
    return <Navigate to="/dashboard/onboarding" replace />;
  }

  return <Outlet />;
}
