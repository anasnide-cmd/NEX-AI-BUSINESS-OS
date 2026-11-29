import React, { useState, useEffect } from 'react';
import { Activity, CreditCard, DollarSign, Users, TrendingUp, Plus, ArrowUpRight, Eye, Globe, Laptop, Smartphone, ExternalLink, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/services/firestore';
import { collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { countsAsRevenue } from '@/lib/orders';

export default function OverviewPage() {
  const { user, business, businessLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    totalCustomers: 0,
    totalChats: 0,
  });

  // Real-time Live Storefront Visitor state
  const [rawVisitors, setRawVisitors] = useState<any[]>([]);
  const [liveViewersCount, setLiveViewersCount] = useState(0);
  const [lastSecondUpdate, setLastSecondUpdate] = useState<number>(0);

  const businessName = business?.name || 'Business Owner';

  // 1. Subscribe to real-time storefront visitors in Firestore
  useEffect(() => {
    if (!business?.id) return;

    const q = query(
      collection(db, 'storefront_visitors'),
      where('businessId', '==', business.id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRawVisitors(docs);
    }, (err) => {
      console.warn("Real-time storefront visitors subscription error:", err);
    });

    return () => unsubscribe();
  }, [business?.id]);

  // 2. Second-by-second real-time calculation ticker
  useEffect(() => {
    const calculateActive = () => {
      const now = Date.now();
      // Active if pinged within last 12 seconds
      const active = rawVisitors.filter((v: any) => v.lastSeenTimestamp && (now - v.lastSeenTimestamp <= 75000));
      setLiveViewersCount(active.length);
      setLastSecondUpdate(prev => (prev + 1) % 60);
    };

    calculateActive();
    const interval = setInterval(calculateActive, 1000); // Ticks sec by sec
    return () => clearInterval(interval);
  }, [rawVisitors]);

  useEffect(() => {
    async function loadDashboardMetrics() {
      if (!user) {
        setLoading(false);
        return;
      }
      let rev = 0;
      let orderCount = 0;
      let customerCount = 0;
      let chatCount = 0;

      // 1. Query orders
      try {
        const ordersQ = query(collection(db, 'orders'), where('userId', '==', user.uid));
        const ordersSnap = await getDocs(ordersQ);
        const paidOrders = ordersSnap.docs.filter(doc => countsAsRevenue(doc.data()));
        orderCount = paidOrders.length;
        paidOrders.forEach(doc => {
          const data = doc.data();
          rev += Number(data.total) || 0;
        });
      } catch (err) {
        console.warn("Could not load orders metrics:", err);
      }

      // 2. Query customers
      try {
        const customersQ = query(collection(db, 'customers'), where('userId', '==', user.uid));
        const customersSnap = await getDocs(customersQ);
        customerCount = customersSnap.size;
      } catch (err) {
        console.warn("Could not load customers metrics:", err);
      }

      // 3. Query AI conversations
      try {
        const chatsQ = query(collection(db, 'ai_chats'), where('userId', '==', user.uid));
        const chatsSnap = await getDocs(chatsQ);
        chatCount = chatsSnap.size;
      } catch (err) {
        console.warn("Could not load chats metrics:", err);
      }

      setStats({
        totalRevenue: rev,
        totalOrders: orderCount,
        totalCustomers: customerCount,
        totalChats: chatCount,
      });
      setLoading(false);
    }

    loadDashboardMetrics();
  }, [user]);

  // Devices breakdown
  const mobileCount = rawVisitors.filter((v: any) => v.device === 'Mobile').length;
  const desktopCount = rawVisitors.filter((v: any) => v.device !== 'Mobile').length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
          Good day, {businessLoading ? <span className="animate-pulse text-zinc-300 dark:text-zinc-700">...</span> : businessName}.
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 mt-1">Here is a real-time summary of your NEX business operations.</p>
      </div>

      {/* Real-time Storefront Viewers Banner */}
      {business?.id && (
        <div className="bg-gradient-to-r from-zinc-900 via-zinc-800 to-zinc-900 text-white p-5 rounded-2xl shadow-md border border-zinc-700/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
                Real-Time Storefront Traffic
              </span>
              <span className="text-[10px] text-zinc-400 font-mono bg-zinc-800/80 px-2 py-0.5 rounded border border-zinc-700">
                Sync sec-by-sec ({lastSecondUpdate}s)
              </span>
            </div>
            <div className="flex items-baseline gap-3 pt-1">
              <h2 className="text-3xl font-extrabold text-white flex items-center gap-2">
                <Eye className="w-7 h-7 text-emerald-400" />
                {liveViewersCount} {liveViewersCount === 1 ? 'Live Visitor' : 'Live Visitors'}
              </h2>
              <span className="text-xs text-zinc-300 font-medium">currently browsing your online store</span>
            </div>
          </div>

          <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-zinc-700/80 pt-3 md:pt-0 md:pl-6 w-full md:w-auto justify-between md:justify-end">
            <div className="text-xs space-y-0.5">
              <div className="flex items-center gap-1.5 text-zinc-300">
                <Smartphone className="w-3.5 h-3.5 text-zinc-400" /> Mobile: <span className="font-bold text-white">{mobileCount}</span>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-300">
                <Laptop className="w-3.5 h-3.5 text-zinc-400" /> Desktop: <span className="font-bold text-white">{desktopCount}</span>
              </div>
            </div>

            <Link to={`/store/${business.id}`} target="_blank" rel="noopener noreferrer">
              <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-bold gap-1.5 text-xs shadow">
                <Globe className="w-3.5 h-3.5" /> Test Live View <ExternalLink className="w-3 h-3" />
              </Button>
            </Link>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="p-6 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center justify-between pb-2">
            <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Total Revenue</h3>
            <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white">
            {loading ? '...' : `RM ${stats.totalRevenue.toFixed(2)}`}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex items-center">
            {stats.totalOrders > 0 ? `${stats.totalOrders} total paid order(s)` : 'Clean baseline (0 orders)'}
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center justify-between pb-2">
            <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Orders</h3>
            <CreditCard className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white">
            {loading ? '...' : stats.totalOrders}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex items-center">
            {stats.totalOrders > 0 ? 'Active customer purchases' : 'No sales recorded yet'}
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center justify-between pb-2">
            <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Customers</h3>
            <Users className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white">
            {loading ? '...' : stats.totalCustomers}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex items-center">
            {stats.totalCustomers > 0 ? 'Registered user contacts' : 'No customer records yet'}
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center justify-between pb-2">
            <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">AI Conversations</h3>
            <Activity className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-white">
            {loading ? '...' : stats.totalChats}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex items-center">
            {stats.totalChats > 0 ? 'AI agent customer interactions' : 'Clean baseline (0 chats)'}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <div className="lg:col-span-4 p-6 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">Revenue Overview</h3>
            <Link to="/dashboard/analytics" className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1 font-medium">
              View Analytics <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-[280px] flex flex-col items-center justify-center text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950/40 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
            <TrendingUp className="w-8 h-8 mb-2 text-zinc-300 dark:text-zinc-600" />
            <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">Revenue Tracking Ready</p>
            <p className="text-xs text-zinc-400 dark:text-zinc-500 max-w-xs mt-1">
              {stats.totalOrders > 0
                ? `Total generated revenue to date is RM ${stats.totalRevenue.toFixed(2)}.`
                : 'Create orders or launch your storefront to visualize live sales charts.'}
            </p>
            <div className="mt-4 flex gap-2">
              <Link to="/dashboard/orders">
                <Button size="sm" variant="outline" className="text-xs gap-1">
                  <Plus className="w-3.5 h-3.5" /> Log Order
                </Button>
              </Link>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 p-6 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-white mb-4">AI Workforce Status</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                <span className="font-medium text-sm text-zinc-900 dark:text-zinc-200">Sales Agent</span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded">Active</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                <span className="font-medium text-sm text-zinc-900 dark:text-zinc-200">Support Agent</span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded">Active</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-blue-500 rounded-full" />
                <span className="font-medium text-sm text-zinc-900 dark:text-zinc-200">Marketing Agent</span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded">Ready</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                <span className="font-medium text-sm text-zinc-900 dark:text-zinc-200">Analyst Agent</span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded">Active</span>
            </div>
          </div>
          <Link to="/dashboard/ai-workforce">
            <Button variant="outline" className="w-full mt-6 text-sm">Manage Agents</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
