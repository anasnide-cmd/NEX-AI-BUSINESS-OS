import { useState, useEffect, Suspense } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Package, 
  Users, 
  ShoppingCart, 
  Bot, 
  BookOpen, 
  Workflow, 
  BarChart, 
  TrendingUp,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  ShieldAlert,
  Megaphone,
  CreditCard,
  AlertTriangle,
  Info,
  Sun,
  Moon,
  Heart,
  Repeat
} from 'lucide-react';
import { logOut } from '@/services/auth';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { db, useFirestoreConnectionTest } from '@/services/firestore';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import nexLogo from '@/assets/nex-logo.png';

export interface AnnouncementItem {
  id: string;
  message: string;
  urgency?: 'urgent' | 'normal' | 'info';
  targetAudience?: 'all' | 'specific_user' | 'specific_business' | 'admin_only';
  targetValue?: string;
  status?: 'active' | 'archived';
  startDate?: string;
  endDate?: string;
  createdBy?: string;
  createdAt?: string;
}

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, business, isAdmin } = useAuth();
  const { theme, toggleTheme, effectiveTheme } = useTheme();
  
  const businessName = business?.name || 'NEX Workspace';
  const businessInitial = businessName.charAt(0).toUpperCase();


  // Test the connection when entering the dashboard
  useFirestoreConnectionTest();

  // Listen for platform broadcast announcements
  useEffect(() => {
    try {
      const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(30));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AnnouncementItem));
        setAnnouncements(list);
      }, (err) => {
        console.warn("Announcements fetch warning:", err);
      });
      return () => unsubscribe();
    } catch (err) {
      console.warn("Failed to subscribe to announcements:", err);
    }
  }, []);

  // Filter visible announcements for current user session
  const now = new Date();
  const visibleAnnouncements = announcements.filter(a => {
    // 1. Dismissed check
    if (dismissedIds.includes(a.id)) return false;

    // 2. Archived check
    if (a.status === 'archived') return false;

    // 3. Time window check (Start date & Expiration date)
    if (a.startDate) {
      const start = new Date(a.startDate);
      if (now < start) return false;
    }
    if (a.endDate) {
      const end = new Date(a.endDate);
      if (now > end) return false;
    }

    // 4. Target audience check
    if (a.targetAudience === 'specific_user') {
      const targetVal = (a.targetValue || '').toLowerCase().trim();
      const userEmail = (user?.email || '').toLowerCase().trim();
      const userId = (user?.uid || '').toLowerCase().trim();
      if (!targetVal || (targetVal !== userEmail && targetVal !== userId)) return false;
    } else if (a.targetAudience === 'specific_business') {
      const targetVal = (a.targetValue || '').toLowerCase().trim();
      const bizName = (business?.name || '').toLowerCase().trim();
      const bizId = (business?.id || '').toLowerCase().trim();
      if (!targetVal || (targetVal !== bizName && targetVal !== bizId)) return false;
    } else if (a.targetAudience === 'admin_only') {
      if (!isAdmin) return false;
    }

    return true;
  });

  // Sort visible announcements: Urgent > Normal > Info, then newest first
  visibleAnnouncements.sort((a, b) => {
    const priorityMap = { urgent: 3, normal: 2, info: 1 };
    const pA = priorityMap[a.urgency || 'normal'] || 2;
    const pB = priorityMap[b.urgency || 'normal'] || 2;
    if (pA !== pB) return pB - pA;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });

  const activeAnnouncement = visibleAnnouncements[0] || null;

  const handleDismiss = (id: string) => {
    setDismissedIds(prev => [...prev, id]);
  };

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Storefront', href: '/dashboard/storefront', icon: Store },
    { name: 'AI Chat', href: '/dashboard/chat', icon: Bot },
    { name: 'Products', href: '/dashboard/products', icon: Package },
    { name: 'Customers', href: '/dashboard/customers', icon: Users },
    { name: 'Orders', href: '/dashboard/orders', icon: ShoppingCart },
    { name: 'Sales Reports', href: '/dashboard/reports', icon: TrendingUp },
    { name: 'AI Workforce', href: '/dashboard/ai', icon: Bot },
    { name: 'Knowledge Base', href: '/dashboard/knowledge', icon: BookOpen },
    { name: 'Automations', href: '/dashboard/automations', icon: Workflow },
    { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart },
    { name: 'Payouts', href: '/dashboard/payouts', icon: CreditCard },
    { name: 'Subscriptions', href: '/dashboard/subscriptions', icon: Repeat, badge: 'PayPal' },
    { name: 'Support Founder', href: '/dashboard/fund', icon: Heart, badge: 'Fund' },
    ...(isAdmin ? [{ name: 'Admin Portal', href: '/dashboard/admin', icon: ShieldAlert }] : []),
  ];

  const handleLogout = async () => {
    try {
      await logOut();
      navigate('/login');
    } catch (error) {
      console.error("Error logging out", error);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col md:flex-row transition-colors duration-150">
      {/* Mobile header */}
      <div className="md:hidden flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-3">
          <img src={nexLogo} alt="NEX" className="h-7 w-auto object-contain max-w-[90px] dark:invert dark:brightness-200" />
          <div className="w-6 h-6 bg-zinc-100 dark:bg-zinc-800 rounded flex-shrink-0 flex items-center justify-center overflow-hidden border border-zinc-200 dark:border-zinc-700">
            {business?.logoUrl ? (
              <img src={business.logoUrl} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center">
                <span className="text-white dark:text-zinc-900 font-bold text-xs leading-none">{businessInitial}</span>
              </div>
            )}
          </div>
          <span className="font-semibold text-xs text-zinc-900 dark:text-white truncate max-w-[130px]">{businessName}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            aria-label={`Switch to ${effectiveTheme === 'dark' ? 'light' : 'dark'} mode`}
            className="p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg"
            title={`Switch to ${effectiveTheme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {effectiveTheme === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-zinc-700" />}
          </button>
          <button onClick={() => setSidebarOpen(true)} aria-label="Open menu" aria-expanded={sidebarOpen} className="p-2 -mr-2 text-zinc-600 dark:text-zinc-300">
            <Menu className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* Sidebar overlay for mobile */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-zinc-900/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col transition-transform duration-200 ease-in-out md:static md:translate-x-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="h-16 flex items-center justify-between px-6 border-b border-zinc-200 dark:border-zinc-800">
          <Link to="/dashboard" className="flex items-center gap-3 overflow-hidden">
            <img src={nexLogo} alt="NEX" className="h-7 w-auto object-contain max-w-[90px] dark:invert dark:brightness-200" />
            <div className="flex items-center gap-2 overflow-hidden border-l border-zinc-200 dark:border-zinc-800 pl-3">
              <div className="w-6 h-6 bg-zinc-100 dark:bg-zinc-800 rounded flex-shrink-0 flex items-center justify-center overflow-hidden border border-zinc-200 dark:border-zinc-700">
                {business?.logoUrl ? (
                  <img src={business.logoUrl} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center">
                    <span className="text-white dark:text-zinc-900 font-bold text-xs leading-none">{businessInitial}</span>
                  </div>
                )}
              </div>
              <span className="font-semibold text-xs text-zinc-900 dark:text-white truncate" title={businessName}>{businessName}</span>
            </div>
          </Link>
          <button onClick={() => setSidebarOpen(false)} aria-label="Close menu" className="md:hidden p-2 -mr-2 text-zinc-600 dark:text-zinc-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {navigation.map((item) => {
            const isActive = location.pathname === item.href;
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`
                  flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors
                  ${isActive 
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white' 
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }
                  ${item.badge ? 'group' : ''}
                `}
              >
                <div className="flex items-center gap-3">
                  <item.icon className={`w-5 h-5 ${
                    item.badge 
                      ? 'text-rose-500 fill-rose-500/20 group-hover:scale-110 transition-transform' 
                      : isActive 
                      ? 'text-zinc-900 dark:text-white' 
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`} />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span className="text-xs uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40 animate-pulse">
                    {item.badge}
                  </span>
                )}
              </Link>
            )
          })}
        </div>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
          >
            <div className="flex items-center gap-3">
              {effectiveTheme === 'dark' ? (
                <Moon className="w-5 h-5 text-indigo-400" />
              ) : (
                <Sun className="w-5 h-5 text-amber-500" />
              )}
              <span>Theme</span>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 capitalize">
              {theme}
            </span>
          </button>

          <Link
            to="/dashboard/settings"
            className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
          >
            <Settings className="w-5 h-5 text-zinc-500 dark:text-zinc-400" />
            Settings
          </Link>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
          >
            <LogOut className="w-5 h-5 text-red-500 dark:text-red-400" />
            Log out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Platform Broadcast Banner */}
        {activeAnnouncement && (
          <div className={`
            px-4 py-3 flex items-center justify-between gap-3 border-b shadow-xs transition-all animate-in fade-in slide-in-from-top-1
            ${activeAnnouncement.urgency === 'urgent' 
              ? 'bg-gradient-to-r from-rose-950 via-red-900 to-rose-950 text-white border-red-700/70' 
              : activeAnnouncement.urgency === 'info'
              ? 'bg-gradient-to-r from-blue-950 via-indigo-900 to-blue-950 text-white border-blue-800/60'
              : 'bg-gradient-to-r from-zinc-900 via-zinc-850 to-zinc-900 text-white border-zinc-700/50'}
          `}>
            <div className="flex items-center gap-3 overflow-hidden max-w-6xl mx-auto w-full">
              {activeAnnouncement.urgency === 'urgent' ? (
                <div className="p-1.5 bg-red-500/20 text-red-300 rounded-lg shrink-0 border border-red-400/30">
                  <AlertTriangle className="w-4 h-4 animate-pulse" />
                </div>
              ) : activeAnnouncement.urgency === 'info' ? (
                <div className="p-1.5 bg-blue-500/20 text-blue-300 rounded-lg shrink-0 border border-blue-400/30">
                  <Info className="w-4 h-4" />
                </div>
              ) : (
                <div className="p-1.5 bg-amber-500/20 text-amber-400 rounded-lg shrink-0 border border-amber-400/30">
                  <Megaphone className="w-4 h-4" />
                </div>
              )}

              <div className="text-xs sm:text-sm truncate flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <span className={`font-bold uppercase tracking-wider text-xs sm:text-xs px-2 py-0.5 rounded shrink-0 ${
                  activeAnnouncement.urgency === 'urgent' ? 'bg-red-500/30 text-red-200 border border-red-400/40' :
                  activeAnnouncement.urgency === 'info' ? 'bg-blue-500/30 text-blue-200 border border-blue-400/40' :
                  'bg-amber-500/30 text-amber-200 border border-amber-400/40'
                }`}>
                  {activeAnnouncement.urgency === 'urgent' ? '🚨 URGENT' :
                   activeAnnouncement.urgency === 'info' ? 'ℹ️ NOTICE' :
                   '📣 ANNOUNCEMENT'}
                </span>
                <span className="text-zinc-100 font-medium truncate">{activeAnnouncement.message}</span>

                {visibleAnnouncements.length > 1 && (
                  <span className="text-xs bg-white/10 text-zinc-300 px-1.5 py-0.5 rounded shrink-0 hidden sm:inline-block">
                    +{visibleAnnouncements.length - 1} more
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => handleDismiss(activeAnnouncement.id)}
              aria-label="Dismiss announcement"
              className="text-zinc-400 hover:text-white p-1 rounded-md transition-colors shrink-0"
              title="Dismiss announcement"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="max-w-6xl mx-auto">
            {/* Keeps the sidebar on screen while the next dashboard page loads. */}
            <Suspense fallback={<div className="py-24 flex justify-center" role="status" aria-live="polite"><div className="w-6 h-6 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" /><span className="sr-only">Loading…</span></div>}>
              <Outlet />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
