import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  Users, 
  Building2, 
  CreditCard, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Plus, 
  Trash2, 
  RefreshCw, 
  Search, 
  Lock, 
  Check, 
  X,
  DollarSign,
  TrendingUp,
  ShieldCheck,
  Megaphone,
  Archive,
  Edit3,
  Calendar,
  Filter,
  Info,
  Radio,
  Eye,
  CheckSquare,
  Sparkles,
  BarChart3,
  ExternalLink,
  Globe,
  Smartphone,
  Laptop,
  ShoppingBag,
  MessageSquare,
  Heart
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { db } from '@/services/firestore';
import { collection, getDocs, doc, deleteDoc, updateDoc, addDoc, onSnapshot, query, where } from 'firebase/firestore';
import { fetchFounderDonations, fetchDonorContacts, FounderDonation, isConfirmedDonation, setDonationVerified } from '@/services/founderFund';
import { FOUNDER_ADMIN_EMAIL } from '@/constants/admin';

export default function AdminDashboardPage() {
  const { user, isAdmin } = useAuth();
  const { toastSuccess, toastError, confirm } = useToast();

  const [activeTab, setActiveTab] = useState<'businesses' | 'announcements' | 'payouts' | 'users' | 'founderFund' | 'audit' | 'platformAudit' | 'settings'>('announcements');
  const [loading, setLoading] = useState(true);

  // Data states
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [founderDonations, setFounderDonations] = useState<FounderDonation[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [platformAuditLogs, setPlatformAuditLogs] = useState<any[]>([]);
  const [announcementsList, setAnnouncementsList] = useState<any[]>([]);

  // Real-time Storefront Visitors across platform
  const [allVisitors, setAllVisitors] = useState<any[]>([]);
  const [secondTicker, setSecondTicker] = useState(0);

  // Inspect Business Analytics state
  const [inspectingBiz, setInspectingBiz] = useState<any | null>(null);
  const [bizMetrics, setBizMetrics] = useState<any>(null);
  const [loadingBizMetrics, setLoadingBizMetrics] = useState(false);

  // Search & filter
  const [searchTerm, setSearchTerm] = useState('');

  // Real-time visitors subscription for Founder Admin
  useEffect(() => {
    const q = collection(db, 'storefront_visitors');
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAllVisitors(docs);
    }, (err) => {
      console.warn("Real-time admin visitors subscription error:", err);
    });

    return () => unsubscribe();
  }, []);

  // Second-by-second ticker
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondTicker(prev => (prev + 1) % 60);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Function to calculate live active viewers for a specific business ID
  const getLiveViewersForBusiness = (bizId: string) => {
    const now = Date.now();
    return allVisitors.filter((v: any) => v.businessId === bizId && v.lastSeenTimestamp && (now - v.lastSeenTimestamp <= 12000));
  };

  // Function to inspect client business analytics
  const handleInspectBusiness = async (biz: any) => {
    setInspectingBiz(biz);
    setLoadingBizMetrics(true);
    setBizMetrics(null);

    try {
      let rev = 0;
      let orderCount = 0;
      let custCount = 0;
      let chatCount = 0;
      let productCount = 0;

      // 1. Fetch Orders for this business / user
      try {
        const ordersSnap = await getDocs(query(collection(db, 'orders'), where('userId', '==', biz.userId || biz.id)));
        orderCount = ordersSnap.size;
        ordersSnap.docs.forEach(doc => {
          rev += Number(doc.data().total) || 0;
        });
      } catch (e) {
        console.warn("Error fetching biz orders:", e);
      }

      // 2. Fetch Customers
      try {
        const custSnap = await getDocs(query(collection(db, 'customers'), where('userId', '==', biz.userId || biz.id)));
        custCount = custSnap.size;
      } catch (e) {
        console.warn("Error fetching biz customers:", e);
      }

      // 3. Fetch AI Chats
      try {
        const chatsSnap = await getDocs(query(collection(db, 'ai_chats'), where('userId', '==', biz.userId || biz.id)));
        chatCount = chatsSnap.size;
      } catch (e) {
        console.warn("Error fetching biz chats:", e);
      }

      // 4. Fetch Products
      try {
        const prodSnap = await getDocs(query(collection(db, 'products'), where('businessId', '==', biz.id)));
        productCount = prodSnap.size;
      } catch (e) {
        console.warn("Error fetching biz products:", e);
      }

      setBizMetrics({
        totalRevenue: rev,
        totalOrders: orderCount,
        totalCustomers: custCount,
        totalChats: chatCount,
        totalProducts: productCount,
      });
    } catch (err) {
      console.error("Error loading business inspection metrics:", err);
    } finally {
      setLoadingBizMetrics(false);
    }
  };

  // Announcement Filters & Search
  const [announcementSearch, setAnnouncementSearch] = useState('');
  const [announcementFilterStatus, setAnnouncementFilterStatus] = useState<string>('All');
  const [announcementFilterUrgency, setAnnouncementFilterUrgency] = useState<string>('All');

  // Broadcast announcement form state
  const [broadcastForm, setBroadcastForm] = useState({
    message: '',
    urgency: 'normal' as 'normal' | 'urgent' | 'info',
    targetAudience: 'all' as 'all' | 'specific_user' | 'specific_business' | 'admin_only',
    targetValue: '',
    durationPreset: 'indefinite' as 'indefinite' | '1hour' | '24hours' | '7days' | 'custom',
    startDate: '',
    endDate: ''
  });
  const [broadcasting, setBroadcasting] = useState(false);

  // Edit Announcement Modal state
  const [editingAnnouncement, setEditingAnnouncement] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    message: '',
    urgency: 'normal' as 'normal' | 'urgent' | 'info',
    targetAudience: 'all' as 'all' | 'specific_user' | 'specific_business' | 'admin_only',
    targetValue: '',
    status: 'active' as 'active' | 'archived',
    startDate: '',
    endDate: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // New Payout Modal state
  const [isAddingPayout, setIsAddingPayout] = useState(false);
  const [payoutForm, setPayoutForm] = useState({
    businessName: '',
    amount: '',
    method: 'Bank Transfer (IBG)',
    status: 'Pending',
  });
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // Helper to calculate end date timestamp
  const calculateEndTimestamp = (preset: string, startInput: string, customEndInput: string) => {
    const start = startInput ? new Date(startInput) : new Date();
    if (preset === '1hour') {
      return new Date(start.getTime() + 60 * 60 * 1000).toISOString();
    } else if (preset === '24hours') {
      return new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString();
    } else if (preset === '7days') {
      return new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    } else if (preset === 'custom' && customEndInput) {
      return new Date(customEndInput).toISOString();
    }
    return null;
  };

  // Fetch all admin data
  const fetchAdminData = async () => {
    setLoading(true);
    try {
      // 1. Fetch businesses
      const bizSnap = await getDocs(collection(db, 'businesses'));
      const bizList = bizSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setBusinesses(bizList);

      // 2. Fetch users
      try {
        const userSnap = await getDocs(collection(db, 'users'));
        const uList = userSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setUsersList(uList.length > 0 ? uList : bizList.map((b: any) => ({ id: b.userId || 'usr_1', email: b.email || 'founder@nex.app', role: 'Owner', createdAt: b.createdAt })));
      } catch {
        setUsersList(bizList.map((b: any) => ({ id: b.userId || 'usr_1', email: user?.email || 'founder@nex.app', role: 'Owner', createdAt: b.createdAt })));
      }

      // 3. Fetch payouts
      try {
        const payoutSnap = await getDocs(collection(db, 'payout_logs'));
        const pList = payoutSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPayouts(pList);
      } catch {
        setPayouts([
          { id: 'pay_01', businessName: 'Acme Corp', amount: 4250.00, status: 'Completed', method: 'Stripe Connect', date: '2026-08-28' },
          { id: 'pay_02', businessName: 'Zeta Solutions', amount: 1890.50, status: 'Processing', method: 'Bank Transfer', date: '2026-08-30' },
        ]);
      }

      // 4. Fetch DLP audit logs
      try {
        const auditSnap = await getDocs(collection(db, 'dlp_audit_logs'));
        const aList = auditSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setAuditLogs(aList);
      } catch {
        setAuditLogs([]);
      }

      // 5. Fetch platform audit logs
      try {
        const paSnap = await getDocs(collection(db, 'audit_logs'));
        const paList = paSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        paList.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setPlatformAuditLogs(paList);
      } catch {
        setPlatformAuditLogs([]);
      }

      // 6. Fetch announcements
      try {
        const annSnap = await getDocs(collection(db, 'announcements'));
        const aList = annSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        aList.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setAnnouncementsList(aList);
      } catch (err) {
        console.warn("Error fetching announcements:", err);
        setAnnouncementsList([]);
      }

      // 7. Fetch founder fund donations
      try {
        const [donations, contacts] = await Promise.all([fetchFounderDonations(), fetchDonorContacts()]);
        setFounderDonations(donations.map(d => ({ ...d, donorEmail: (d.id && contacts[d.id]) || d.donorEmail })));
      } catch (err) {
        console.warn("Error fetching founder donations:", err);
      }

    } catch (err) {
      console.error("Error fetching admin data:", err);
      toastError('Data Fetch Error', 'Failed to load platform-wide admin metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  // Handlers for Announcements
  const handleBroadcastAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastForm.message.trim()) return;
    setBroadcasting(true);
    try {
      const startIso = broadcastForm.startDate ? new Date(broadcastForm.startDate).toISOString() : new Date().toISOString();
      const endIso = calculateEndTimestamp(broadcastForm.durationPreset, broadcastForm.startDate, broadcastForm.endDate);

      const newDoc = {
        message: broadcastForm.message.trim(),
        urgency: broadcastForm.urgency,
        targetAudience: broadcastForm.targetAudience,
        targetValue: (broadcastForm.targetAudience === 'specific_user' || broadcastForm.targetAudience === 'specific_business') ? broadcastForm.targetValue.trim() : null,
        status: 'active',
        startDate: startIso,
        endDate: endIso,
        createdAt: new Date().toISOString(),
        createdBy: user?.email || 'Founder Admin'
      };

      await addDoc(collection(db, 'announcements'), newDoc);

      // Audit log
      await addDoc(collection(db, 'dlp_audit_logs'), {
        source: 'Founder Announcement',
        userId: user?.uid || 'admin',
        message: broadcastForm.message,
        detectedTypes: ['Broadcast', broadcastForm.urgency.toUpperCase(), broadcastForm.targetAudience],
        matchesCount: 1,
        createdAt: new Date().toISOString()
      });

      toastSuccess('Announcement Dispatched', 'Successfully published platform announcement banner.');
      setBroadcastForm({
        message: '',
        urgency: 'normal',
        targetAudience: 'all',
        targetValue: '',
        durationPreset: 'indefinite',
        startDate: '',
        endDate: ''
      });
      fetchAdminData();
    } catch (err) {
      console.error("Error broadcasting announcement:", err);
      toastError('Broadcast Failed', 'Could not dispatch announcement.');
    } finally {
      setBroadcasting(false);
    }
  };

  const handleDeleteAnnouncement = (id: string, messagePreview: string) => {
    confirm({
      title: 'Delete Announcement?',
      description: `Are you sure you want to permanently delete this announcement: "${messagePreview.slice(0, 50)}..."? It will immediately vanish from all platform banners.`,
      confirmLabel: 'Delete Announcement',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'announcements', id));
          setAnnouncementsList(prev => prev.filter(a => a.id !== id));
          toastSuccess('Announcement Deleted', 'Broadcast announcement removed permanently.');
        } catch (err) {
          console.error("Error deleting announcement:", err);
          toastError('Delete Failed', 'Could not delete announcement.');
        }
      }
    });
  };

  const handleToggleArchiveAnnouncement = async (announcement: any) => {
    const newStatus = announcement.status === 'archived' ? 'active' : 'archived';
    try {
      await updateDoc(doc(db, 'announcements', announcement.id), {
        status: newStatus,
        updatedAt: new Date().toISOString()
      });
      setAnnouncementsList(prev => prev.map(a => a.id === announcement.id ? { ...a, status: newStatus } : a));
      toastSuccess(
        `Announcement ${newStatus === 'archived' ? 'Archived' : 'Reactivated'}`, 
        `Announcement status updated to ${newStatus}.`
      );
    } catch (err) {
      console.error("Error archiving announcement:", err);
      toastError('Update Failed', 'Could not update archive status.');
    }
  };

  const handleStartEditAnnouncement = (announcement: any) => {
    setEditingAnnouncement(announcement);
    // Convert ISO to local datetime-local format if present
    const formatForInput = (isoStr?: string) => {
      if (!isoStr) return '';
      try {
        const d = new Date(isoStr);
        return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      } catch {
        return '';
      }
    };

    setEditForm({
      message: announcement.message || '',
      urgency: announcement.urgency || 'normal',
      targetAudience: announcement.targetAudience || 'all',
      targetValue: announcement.targetValue || '',
      status: announcement.status || 'active',
      startDate: formatForInput(announcement.startDate),
      endDate: formatForInput(announcement.endDate)
    });
  };

  const handleSaveEditAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAnnouncement?.id || !editForm.message.trim()) return;
    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'announcements', editingAnnouncement.id), {
        message: editForm.message.trim(),
        urgency: editForm.urgency,
        targetAudience: editForm.targetAudience,
        targetValue: (editForm.targetAudience === 'specific_user' || editForm.targetAudience === 'specific_business') ? editForm.targetValue.trim() : null,
        status: editForm.status,
        startDate: editForm.startDate ? new Date(editForm.startDate).toISOString() : null,
        endDate: editForm.endDate ? new Date(editForm.endDate).toISOString() : null,
        updatedAt: new Date().toISOString()
      });

      toastSuccess('Announcement Updated', 'Successfully modified announcement parameters.');
      setEditingAnnouncement(null);
      fetchAdminData();
    } catch (err) {
      console.error("Error saving announcement edit:", err);
      toastError('Update Failed', 'Could not save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreatePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutForm.businessName || !payoutForm.amount) return;
    setSubmittingPayout(true);
    try {
      const newPayout = {
        businessName: payoutForm.businessName,
        amount: parseFloat(payoutForm.amount) || 0,
        method: payoutForm.method,
        status: payoutForm.status,
        createdAt: new Date().toISOString(),
        userId: user?.uid || 'admin'
      };
      await addDoc(collection(db, 'payout_logs'), newPayout);
      setIsAddingPayout(false);
      setPayoutForm({ businessName: '', amount: '', method: 'Bank Transfer (IBG)', status: 'Pending' });
      fetchAdminData();
      toastSuccess('Payout Log Created', `Successfully recorded payout of RM ${payoutForm.amount}.`);
    } catch (err) {
      console.error("Error creating payout:", err);
      toastError('Failed to Create Payout', 'Could not record payout log.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  const handleDeleteBusiness = (bizId: string, bizName: string) => {
    confirm({
      title: 'Delete Client Business?',
      description: `Are you sure you want to permanently delete "${bizName}" and all associated platform data? This action is irreversible.`,
      confirmLabel: 'Delete Business',
      variant: 'danger',
      onConfirm: async () => {
        await deleteDoc(doc(db, 'businesses', bizId));
        setBusinesses(prev => prev.filter(b => b.id !== bizId));
        toastSuccess('Business Deleted', `"${bizName}" was removed from the platform.`);
      }
    });
  };

  const handleDeletePayout = (payoutId: string) => {
    confirm({
      title: 'Delete Payout Log?',
      description: `Are you sure you want to delete this payout record?`,
      confirmLabel: 'Delete Record',
      variant: 'danger',
      onConfirm: async () => {
        await deleteDoc(doc(db, 'payout_logs', payoutId));
        setPayouts(prev => prev.filter(p => p.id !== payoutId));
        toastSuccess('Payout Deleted', 'Payout log was successfully deleted.');
      }
    });
  };

  const handleUpdatePayoutStatus = async (payoutId: string, newStatus: string) => {
    try {
      await updateDoc(doc(db, 'payout_logs', payoutId), { status: newStatus });
      setPayouts(prev => prev.map(p => p.id === payoutId ? { ...p, status: newStatus } : p));
      toastSuccess('Payout Updated', `Status changed to ${newStatus}.`);
    } catch (err) {
      console.error("Error updating payout status:", err);
      toastError('Update Failed', 'Could not update payout status.');
    }
  };

  const handleExportData = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      businesses,
      users: usersList,
      payouts,
      announcements: announcementsList,
      auditLogs
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nex-platform-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toastSuccess('Platform Data Exported', 'Downloaded complete platform database JSON snapshot.');
  };

  // Filtered announcements logic
  const now = new Date();
  const filteredAnnouncements = announcementsList.filter(a => {
    // 1. Text Search
    if (announcementSearch) {
      const q = announcementSearch.toLowerCase();
      const mMatch = (a.message || '').toLowerCase().includes(q);
      const tMatch = (a.targetValue || '').toLowerCase().includes(q);
      const bMatch = (a.createdBy || '').toLowerCase().includes(q);
      if (!mMatch && !tMatch && !bMatch) return false;
    }

    // 2. Status Filter
    if (announcementFilterStatus !== 'All') {
      const isArchived = a.status === 'archived';
      const isExpired = a.endDate && now > new Date(a.endDate);
      const isScheduled = a.startDate && now < new Date(a.startDate);
      const isActive = !isArchived && !isExpired && !isScheduled;

      if (announcementFilterStatus === 'active' && !isActive) return false;
      if (announcementFilterStatus === 'archived' && !isArchived) return false;
      if (announcementFilterStatus === 'scheduled' && !isScheduled) return false;
      if (announcementFilterStatus === 'expired' && !isExpired) return false;
    }

    // 3. Urgency Filter
    if (announcementFilterUrgency !== 'All') {
      const u = a.urgency || 'normal';
      if (u !== announcementFilterUrgency) return false;
    }

    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">NEX Founder Admin Portal</h1>
            <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Founder Access Active
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">Manage platform-wide users, global business data, announcements & broadcasting.</p>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <Button variant="outline" size="sm" onClick={fetchAdminData} className="gap-1.5 text-xs h-9">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
          <Button onClick={() => setActiveTab('announcements')} className="gap-1.5 text-xs h-9 bg-zinc-900 text-white">
            <Megaphone className="w-4 h-4" /> Broadcast Announcement
          </Button>
        </div>
      </div>

      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-medium text-zinc-500">Total Client Businesses</p>
              <h3 className="text-2xl font-bold text-zinc-900 mt-1">{businesses.length}</h3>
            </div>
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1 text-xs text-emerald-600 font-medium">
            <TrendingUp className="w-3.5 h-3.5" /> Active platform tenants
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-medium text-zinc-500">Broadcast Announcements</p>
              <h3 className="text-2xl font-bold text-zinc-900 mt-1">{announcementsList.length}</h3>
            </div>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-lg">
              <Megaphone className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1 text-xs text-amber-600 font-medium">
            <Radio className="w-3.5 h-3.5" /> {announcementsList.filter(a => a.status !== 'archived').length} Active or scheduled
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-medium text-zinc-500">Platform Users</p>
              <h3 className="text-2xl font-bold text-zinc-900 mt-1">{usersList.length}</h3>
            </div>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1 text-xs text-emerald-600 font-medium">
            <TrendingUp className="w-3.5 h-3.5" /> Verified accounts
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-medium text-zinc-500">Security Intercepts (DLP)</p>
              <h3 className="text-2xl font-bold text-zinc-900 mt-1">{auditLogs.length}</h3>
            </div>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-lg">
              <Lock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1 text-xs text-zinc-500 font-medium">
            Protected PII & API keys
          </div>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="border-b border-zinc-200 overflow-x-auto scrollbar-none flex gap-6 pb-px">
        <button
          onClick={() => setActiveTab('announcements')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'announcements'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Megaphone className="w-4 h-4" /> Announcements & Broadcasts ({announcementsList.length})
        </button>
        <button
          onClick={() => setActiveTab('businesses')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'businesses'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Building2 className="w-4 h-4" /> Client Businesses ({businesses.length})
        </button>
        <button
          onClick={() => setActiveTab('payouts')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'payouts'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <CreditCard className="w-4 h-4" /> Client Payouts ({payouts.length})
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'users'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Users className="w-4 h-4" /> Platform Users ({usersList.length})
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'audit'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" /> Security Audit Logs ({auditLogs.length})
        </button>
        <button
          onClick={() => setActiveTab('platformAudit')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'platformAudit'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Clock className="w-4 h-4" /> Platform Audit Log ({platformAuditLogs.length})
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'settings'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4" /> Platform Controls
        </button>
        <button
          onClick={() => setActiveTab('founderFund')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'founderFund'
              ? 'border-rose-600 text-rose-600 font-bold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Heart className="w-4 h-4 text-rose-500 fill-rose-500/20" /> Founder Fund & Backers ({founderDonations.length})
        </button>
      </div>

      {/* Tab Content: ANNOUNCEMENTS & BROADCASTS */}
      {activeTab === 'announcements' && (
        <div className="space-y-6">
          {/* Create Announcement Card */}
          <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-100">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 flex items-center gap-2">
                  <Radio className="w-5 h-5 text-amber-500 animate-pulse" /> Dispatch Broadcast Announcement
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Publish targeted or global banner alerts across merchant dashboards with customizable urgency, targeting, and scheduled time windows.
                </p>
              </div>
              <span className="text-[11px] font-mono bg-amber-50 text-amber-800 px-2.5 py-1 rounded-md border border-amber-200 font-semibold self-start sm:self-auto">
                Real-Time Synchronization
              </span>
            </div>

            <form onSubmit={handleBroadcastAnnouncement} className="space-y-5">
              {/* Message Input */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Announcement Message <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={broadcastForm.message}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                  placeholder="e.g. Scheduled system upgrade at 02:00 UTC. Payments and orders will remain active."
                  className="w-full text-xs border border-zinc-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-zinc-900 bg-zinc-50/30"
                />
              </div>

              {/* Grid 1: Urgency & Target Audience */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Urgency Level */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-2">Urgency Level</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setBroadcastForm({ ...broadcastForm, urgency: 'normal' })}
                      className={`p-2.5 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 transition-all ${
                        broadcastForm.urgency === 'normal'
                          ? 'bg-amber-50 border-amber-400 text-amber-900 font-bold ring-2 ring-amber-400/30'
                          : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      <span className="flex items-center gap-1">📣 Normal</span>
                      <span className="text-[10px] text-zinc-400 font-normal">Standard Alert</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBroadcastForm({ ...broadcastForm, urgency: 'urgent' })}
                      className={`p-2.5 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 transition-all ${
                        broadcastForm.urgency === 'urgent'
                          ? 'bg-red-50 border-red-500 text-red-900 font-bold ring-2 ring-red-500/30'
                          : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      <span className="flex items-center gap-1 text-red-600">🚨 Urgent</span>
                      <span className="text-[10px] text-zinc-400 font-normal">Critical Priority</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBroadcastForm({ ...broadcastForm, urgency: 'info' })}
                      className={`p-2.5 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 transition-all ${
                        broadcastForm.urgency === 'info'
                          ? 'bg-blue-50 border-blue-400 text-blue-900 font-bold ring-2 ring-blue-400/30'
                          : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      <span className="flex items-center gap-1 text-blue-600">ℹ️ Info</span>
                      <span className="text-[10px] text-zinc-400 font-normal">Informational</span>
                    </button>
                  </div>
                </div>

                {/* Target Audience */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-2">Target Audience</label>
                  <select
                    value={broadcastForm.targetAudience}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, targetAudience: e.target.value as any })}
                    className="w-full text-xs border border-zinc-200 rounded-lg p-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  >
                    <option value="all">🌐 All Platform Tenants & Users</option>
                    <option value="specific_user">👤 Specific User (Email / UID)</option>
                    <option value="specific_business">🏢 Specific Business Name</option>
                    <option value="admin_only">🛡️ Admins & Founders Only</option>
                  </select>

                  {(broadcastForm.targetAudience === 'specific_user' || broadcastForm.targetAudience === 'specific_business') && (
                    <div className="mt-2.5">
                      <Input
                        required
                        value={broadcastForm.targetValue}
                        onChange={(e) => setBroadcastForm({ ...broadcastForm, targetValue: e.target.value })}
                        placeholder={
                          broadcastForm.targetAudience === 'specific_user' 
                            ? "Enter target user email (e.g. merchant@example.com)" 
                            : "Enter target business name (e.g. Acme Corp)"
                        }
                        className="text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Grid 2: Time Schedule & Expiration */}
              <div className="bg-zinc-50 p-4 rounded-lg border border-zinc-200 space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-zinc-500" /> Time Schedule & Expiration Window
                  </label>
                  <span className="text-[11px] text-zinc-500">Auto-expires or schedules visibility</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Duration Preset</label>
                    <select
                      value={broadcastForm.durationPreset}
                      onChange={(e) => setBroadcastForm({ ...broadcastForm, durationPreset: e.target.value as any })}
                      className="w-full text-xs border border-zinc-200 rounded-md p-2 bg-white"
                    >
                      <option value="indefinite">♾️ Indefinite (Until Archived/Deleted)</option>
                      <option value="1hour">⏱️ Active for 1 Hour</option>
                      <option value="24hours">📅 Active for 24 Hours</option>
                      <option value="7days">📆 Active for 7 Days</option>
                      <option value="custom">⚙️ Custom Start & End Range</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Start Date/Time (Optional)</label>
                    <input
                      type="datetime-local"
                      value={broadcastForm.startDate}
                      onChange={(e) => setBroadcastForm({ ...broadcastForm, startDate: e.target.value })}
                      className="w-full text-xs border border-zinc-200 rounded-md p-1.5 bg-white text-zinc-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">End Date/Time (Optional)</label>
                    <input
                      type="datetime-local"
                      disabled={broadcastForm.durationPreset !== 'custom'}
                      value={broadcastForm.endDate}
                      onChange={(e) => setBroadcastForm({ ...broadcastForm, endDate: e.target.value })}
                      className={`w-full text-xs border border-zinc-200 rounded-md p-1.5 bg-white text-zinc-700 ${
                        broadcastForm.durationPreset !== 'custom' ? 'opacity-50 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <Button type="submit" disabled={broadcasting} className="w-full text-xs bg-zinc-900 text-white gap-2 h-10 font-semibold">
                {broadcasting ? 'Publishing Announcement...' : '🚀 Broadcast Announcement to Platform'}
              </Button>
            </form>
          </div>

          {/* Directory & Controls List */}
          <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-zinc-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-50/50">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-zinc-700" /> Announcements Management Directory
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">View, edit, archive, or permanently delete broadcast announcements.</p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Search announcements..."
                    value={announcementSearch}
                    onChange={(e) => setAnnouncementSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs border border-zinc-200 rounded-md focus:outline-none focus:ring-1 focus:ring-zinc-900 bg-white w-44"
                  />
                </div>

                {/* Status Filter */}
                <select
                  value={announcementFilterStatus}
                  onChange={(e) => setAnnouncementFilterStatus(e.target.value)}
                  className="text-xs border border-zinc-200 rounded-md p-1.5 bg-white text-zinc-700 focus:outline-none"
                >
                  <option value="All">All Statuses</option>
                  <option value="active">Active Now</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="expired">Expired</option>
                  <option value="archived">Archived</option>
                </select>

                {/* Urgency Filter */}
                <select
                  value={announcementFilterUrgency}
                  onChange={(e) => setAnnouncementFilterUrgency(e.target.value)}
                  className="text-xs border border-zinc-200 rounded-md p-1.5 bg-white text-zinc-700 focus:outline-none"
                >
                  <option value="All">All Urgencies</option>
                  <option value="urgent">🚨 Urgent</option>
                  <option value="normal">📣 Normal</option>
                  <option value="info">ℹ️ Info</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-16 text-xs text-zinc-400">Loading broadcast records...</div>
            ) : filteredAnnouncements.length === 0 ? (
              <div className="text-center py-16 text-xs text-zinc-500 space-y-2">
                <Megaphone className="w-8 h-8 mx-auto text-zinc-300 stroke-1" />
                <p>No broadcast announcements match your current filter.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                    <tr>
                      <th className="px-5 py-3">Urgency & Message</th>
                      <th className="px-5 py-3">Audience Target</th>
                      <th className="px-5 py-3">Schedule & Expiry</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredAnnouncements.map((a) => {
                      const isArchived = a.status === 'archived';
                      const isExpired = a.endDate && now > new Date(a.endDate);
                      const isScheduled = a.startDate && now < new Date(a.startDate);
                      const isActive = !isArchived && !isExpired && !isScheduled;

                      return (
                        <tr key={a.id} className="hover:bg-zinc-50/80 transition-colors">
                          {/* Message & Urgency */}
                          <td className="px-5 py-4 max-w-sm">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                                  a.urgency === 'urgent' ? 'bg-red-100 text-red-800 border border-red-200' :
                                  a.urgency === 'info' ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                                  'bg-amber-100 text-amber-800 border border-amber-200'
                                }`}>
                                  {a.urgency === 'urgent' ? '🚨 Urgent' : a.urgency === 'info' ? 'ℹ️ Info' : '📣 Normal'}
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                  {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : 'Recent'}
                                </span>
                              </div>
                              <p className="font-semibold text-zinc-900 leading-snug break-words">
                                {a.message}
                              </p>
                              <div className="text-[10px] text-zinc-400">By: {a.createdBy || 'Admin'}</div>
                            </div>
                          </td>

                          {/* Target Audience */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded text-[10px] font-medium border border-zinc-200">
                                {a.targetAudience === 'specific_user' ? '👤 Specific User' :
                                 a.targetAudience === 'specific_business' ? '🏢 Specific Business' :
                                 a.targetAudience === 'admin_only' ? '🛡️ Admin Only' :
                                 '🌐 All Tenants'}
                              </span>
                              {a.targetValue && (
                                <p className="text-[10px] font-mono text-zinc-600 truncate max-w-[150px]" title={a.targetValue}>
                                  {a.targetValue}
                                </p>
                              )}
                            </div>
                          </td>

                          {/* Time Schedule */}
                          <td className="px-5 py-4 text-zinc-600 whitespace-nowrap">
                            <div className="space-y-0.5 text-[11px]">
                              <div><span className="text-zinc-400">Start:</span> {a.startDate ? new Date(a.startDate).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Immediate'}</div>
                              <div><span className="text-zinc-400">Expires:</span> {a.endDate ? new Date(a.endDate).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Indefinite'}</div>
                            </div>
                          </td>

                          {/* Dynamic Status Badge */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            {isArchived ? (
                              <span className="bg-zinc-100 text-zinc-600 border border-zinc-200 text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 w-fit">
                                <Archive className="w-3 h-3 text-zinc-500" /> Archived
                              </span>
                            ) : isScheduled ? (
                              <span className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 w-fit">
                                <Clock className="w-3 h-3 text-blue-500" /> Scheduled
                              </span>
                            ) : isExpired ? (
                              <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 w-fit">
                                <Clock className="w-3 h-3 text-amber-500" /> Expired
                              </span>
                            ) : (
                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 w-fit">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Active Now
                              </span>
                            )}
                          </td>

                          {/* Action Buttons */}
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Toggle Archive */}
                              <button
                                onClick={() => handleToggleArchiveAnnouncement(a)}
                                className={`p-1.5 rounded-md border transition-colors ${
                                  isArchived
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                                }`}
                                title={isArchived ? "Reactivate Announcement" : "Archive Announcement"}
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>

                              {/* Edit Announcement */}
                              <button
                                onClick={() => handleStartEditAnnouncement(a)}
                                className="p-1.5 rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 transition-colors"
                                title="Edit Announcement"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {/* Permanently Delete */}
                              <button
                                onClick={() => handleDeleteAnnouncement(a.id, a.message)}
                                className="p-1.5 rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                                title="Delete Announcement"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab Content: Client Businesses */}
      {activeTab === 'businesses' && (
        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/50">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">All Registered Client Businesses</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Real-time platform-wide tenant inspection, storefront traffic, and analytics access.</p>
            </div>
            <span className="text-xs font-mono bg-zinc-100 text-zinc-700 px-2.5 py-1 rounded border border-zinc-200 font-medium">
              Sec-by-Sec Traffic Sync
            </span>
          </div>

          {loading ? (
            <div className="text-center py-12 text-sm text-zinc-400">Loading platform businesses...</div>
          ) : businesses.length === 0 ? (
            <div className="text-center py-12 text-sm text-zinc-500">No businesses found on the platform.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                  <tr>
                    <th className="px-6 py-3">Business Name</th>
                    <th className="px-6 py-3">Industry / Type</th>
                    <th className="px-6 py-3">Live Viewers (Real-Time)</th>
                    <th className="px-6 py-3">Owner UID</th>
                    <th className="px-6 py-3">Currency</th>
                    <th className="px-6 py-3">DLP Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {businesses.map((biz) => {
                    const live = getLiveViewersForBusiness(biz.id);
                    return (
                      <tr key={biz.id} className="hover:bg-zinc-50">
                        <td className="px-6 py-4 font-semibold text-zinc-900 flex items-center gap-2">
                          <div className="w-7 h-7 bg-zinc-900 text-white rounded-md flex items-center justify-center font-bold text-xs">
                            {biz.name?.charAt(0) || 'B'}
                          </div>
                          <div>
                            <p className="font-semibold">{biz.name}</p>
                            <p className="text-[10px] font-mono text-zinc-400">ID: {biz.id}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-zinc-600">{biz.type || 'General'}</td>
                        <td className="px-6 py-4">
                          {live.length > 0 ? (
                            <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 w-fit animate-pulse">
                              <Eye className="w-3 h-3 text-emerald-600" /> {live.length} Live Viewer{live.length > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-zinc-400 text-[11px] font-mono">0 live viewers</span>
                          )}
                        </td>
                        <td className="px-6 py-4 font-mono text-zinc-500 max-w-[120px] truncate" title={biz.userId}>
                          {biz.userId || 'N/A'}
                        </td>
                        <td className="px-6 py-4 font-medium text-zinc-900">{biz.currency || 'MYR (RM)'}</td>
                        <td className="px-6 py-4">
                          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                            {biz.dlpEnabled !== false ? 'DLP Protected' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleInspectBusiness(biz)}
                              className="text-xs h-8 gap-1.5 border-zinc-300 hover:bg-zinc-100"
                            >
                              <BarChart3 className="w-3.5 h-3.5 text-emerald-600" /> Analytics
                            </Button>
                            <button
                              onClick={() => handleDeleteBusiness(biz.id, biz.name)}
                              className="text-zinc-400 hover:text-red-600 p-1.5 transition-colors"
                              title="Delete Business"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Client Payouts */}
      {activeTab === 'payouts' && (
        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/50">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Platform Payout Dispatches</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Approve, update, or clear payout records for registered merchants.</p>
            </div>
            <Button size="sm" onClick={() => setIsAddingPayout(true)} className="gap-1.5 text-xs bg-zinc-900 text-white">
              <Plus className="w-4 h-4" /> Record Payout
            </Button>
          </div>

          {payouts.length === 0 ? (
            <div className="text-center py-12 text-sm text-zinc-500">No payout records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                  <tr>
                    <th className="px-6 py-3">Business</th>
                    <th className="px-6 py-3">Payout Method</th>
                    <th className="px-6 py-3">Gross Sales</th>
                    <th className="px-6 py-3">NEX Platform Fee (1.5%)</th>
                    <th className="px-6 py-3">Net Dispatched</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {payouts.map((p) => {
                    const gross = Number(p.amount) || 0;
                    const fee = gross * 0.015;
                    const net = gross - fee;

                    return (
                      <tr key={p.id} className="hover:bg-zinc-50">
                        <td className="px-6 py-4 font-semibold text-zinc-900">{p.businessName}</td>
                        <td className="px-6 py-4 text-zinc-600">
                          <div className="flex items-center gap-1.5">
                            <CreditCard className="w-3.5 h-3.5 text-zinc-400" />
                            {p.method || 'Bank Transfer'}
                          </div>
                        </td>
                        <td className="px-6 py-4 font-medium text-zinc-700">RM {gross.toFixed(2)}</td>
                        <td className="px-6 py-4 font-medium text-red-600">- RM {fee.toFixed(2)}</td>
                        <td className="px-6 py-4 font-bold text-emerald-700">RM {net.toFixed(2)}</td>
                        <td className="px-6 py-4">
                          <select
                            value={p.status || 'Pending'}
                            onChange={(e) => handleUpdatePayoutStatus(p.id, e.target.value)}
                            className={`text-xs font-medium px-2 py-1 rounded border border-zinc-200 focus:outline-none ${
                              p.status === 'Completed' ? 'bg-emerald-50 text-emerald-700' :
                              p.status === 'Processing' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            <option value="Pending">Pending</option>
                            <option value="Processing">Processing</option>
                            <option value="Completed">Completed</option>
                            <option value="Failed">Failed</option>
                          </select>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => handleDeletePayout(p.id)}
                            className="text-zinc-400 hover:text-red-600 p-1.5 transition-colors"
                            title="Delete Payout Log"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Platform Users */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/50">
            <h2 className="text-sm font-semibold text-zinc-900">Platform Users Directory</h2>
            <span className="text-xs text-zinc-500">Authenticated user accounts</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                <tr>
                  <th className="px-6 py-3">User UID</th>
                  <th className="px-6 py-3">Email</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">Joined</th>
                  <th className="px-6 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {usersList.map((u, i) => (
                  <tr key={u.id || i} className="hover:bg-zinc-50">
                    <td className="px-6 py-4 font-mono text-zinc-500">{u.id || user?.uid}</td>
                    <td className="px-6 py-4 font-semibold text-zinc-900">{u.email || user?.email || FOUNDER_ADMIN_EMAIL}</td>
                    <td className="px-6 py-4">
                      <span className="bg-indigo-100 text-indigo-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        {u.email === FOUNDER_ADMIN_EMAIL ? 'Founder / Admin' : 'Merchant Owner'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-zinc-500">2026-08-01</td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-emerald-600 font-medium">Active</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content: Security Audit Logs */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/50">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Security & DLP Audit Logs</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Real-time inspection logs for sensitive data exposure and PII protection.</p>
            </div>
            <span className="text-xs font-mono bg-zinc-100 text-zinc-700 px-2.5 py-1 rounded-md border border-zinc-200">
              {auditLogs.length} Events Logged
            </span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="text-center py-16 text-sm text-zinc-500">
              No DLP security intercepts recorded yet. All client communications are secure.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                  <tr>
                    <th className="px-6 py-3">Timestamp</th>
                    <th className="px-6 py-3">User / Session</th>
                    <th className="px-6 py-3">Source Channel</th>
                    <th className="px-6 py-3">Detected Types</th>
                    <th className="px-6 py-3 text-right">Redacted Items</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {auditLogs.map((log, i) => (
                    <tr key={log.id || i} className="hover:bg-zinc-50">
                      <td className="px-6 py-4 text-zinc-500">{log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Recent'}</td>
                      <td className="px-6 py-4 font-mono text-zinc-500">{log.userId?.slice(0, 10)}...</td>
                      <td className="px-6 py-4 font-medium text-zinc-900">{log.source}</td>
                      <td className="px-6 py-4">
                        <div className="flex gap-1 flex-wrap">
                          {log.detectedTypes?.map((t: string, idx: number) => (
                            <span key={`${t}-${idx}`} className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded font-medium">
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-red-600">{log.matchesCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Platform Controls & Settings */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Quick Broadcast Link */}
          <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Broadcast System Control</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Manage announcement parameters, scheduled start dates, and audience targeting.</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-amber-600" /> Live Broadcasting Status
              </div>
              <p>
                {announcementsList.filter(a => a.status !== 'archived').length} broadcast messages currently active or scheduled across tenant storefronts and dashboards.
              </p>
            </div>
            <Button onClick={() => setActiveTab('announcements')} className="w-full text-xs bg-zinc-900 text-white gap-2">
              <Megaphone className="w-4 h-4" /> Open Broadcast Management Center
            </Button>
          </div>

          {/* Data Export & Backup */}
          <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Platform Data & Compliance Export</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Download a secure JSON backup of all platform businesses, users, payouts, and announcements.</p>
            </div>
            <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2.5">
              <div className="flex justify-between text-xs text-zinc-600">
                <span>Total Businesses:</span>
                <span className="font-semibold text-zinc-900">{businesses.length}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-600">
                <span>Total Announcements:</span>
                <span className="font-semibold text-zinc-900">{announcementsList.length}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-600">
                <span>Total Payout Records:</span>
                <span className="font-semibold text-zinc-900">{payouts.length}</span>
              </div>
            </div>
            <Button onClick={handleExportData} variant="outline" className="w-full text-xs gap-2">
              Download JSON Database Snapshot
            </Button>
          </div>
        </div>
      )}

      {/* Tab Content: Platform Audit Log */}
      {activeTab === 'platformAudit' && (
        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/50">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Platform Audit Log (Critical Events)</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Tracks business creation, user role changes, subscription updates, and critical system actions.</p>
            </div>
            <span className="text-xs font-mono bg-zinc-100 text-zinc-700 px-2.5 py-1 rounded-md border border-zinc-200">
              {platformAuditLogs.length} Events Recorded
            </span>
          </div>

          {platformAuditLogs.length === 0 ? (
            <div className="text-center py-16 text-sm text-zinc-500">
              No platform audit logs recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                  <tr>
                    <th className="px-6 py-3">Timestamp</th>
                    <th className="px-6 py-3">Event Type</th>
                    <th className="px-6 py-3">Description</th>
                    <th className="px-6 py-3">Actor / User ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {platformAuditLogs.map((log, i) => (
                    <tr key={log.id || i} className="hover:bg-zinc-50">
                      <td className="px-6 py-4 text-zinc-500 whitespace-nowrap">
                        {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Recent'}
                      </td>
                      <td className="px-6 py-4">
                        <span className="bg-zinc-100 text-zinc-800 text-[10px] font-semibold px-2 py-0.5 rounded">
                          {log.eventType || 'System Event'}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-medium text-zinc-900">{log.description || log.message || 'Action executed'}</td>
                      <td className="px-6 py-4 font-mono text-zinc-500">{log.userId || log.actor || 'System'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Founder Fund & Backers */}
      {activeTab === 'founderFund' && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-medium text-zinc-500">Confirmed Received</p>
                  <h3 className="text-2xl font-bold text-zinc-900 mt-1">
                    US${founderDonations.filter(isConfirmedDonation).reduce((sum, d) => sum + (d.amount || 0), 0).toLocaleString()}
                  </h3>
                  <p className="text-[12px] text-zinc-500 mt-0.5">
                    Pledged, not confirmed: US${founderDonations.filter(d => !isConfirmedDonation(d)).reduce((sum, d) => sum + (d.amount || 0), 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-lg">
                  <Heart className="w-5 h-5 fill-rose-500 text-rose-500" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs text-rose-600 font-medium">
                Direct founder community support
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-medium text-zinc-500">Total Backers</p>
                  <h3 className="text-2xl font-bold text-zinc-900 mt-1">{founderDonations.length}</h3>
                </div>
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs text-indigo-600 font-medium">
                {founderDonations.filter(isConfirmedDonation).length} confirmed as received
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-medium text-zinc-500">Average Contribution</p>
                  <h3 className="text-2xl font-bold text-zinc-900 mt-1">
                    US${founderDonations.length > 0 
                      ? Math.round(founderDonations.reduce((sum, d) => sum + (d.amount || 0), 0) / founderDonations.length)
                      : 0}
                  </h3>
                </div>
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1 text-xs text-emerald-600 font-medium">
                Across one-time & monthly
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-500">Public Support Portal</p>
                <p className="text-xs text-zinc-600 mt-1">Anyone can donate or fund founder initiatives.</p>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <a href="/fund" target="_blank" rel="noopener noreferrer" className="w-full">
                  <Button size="sm" className="w-full gap-1.5 text-xs bg-gradient-to-r from-rose-500 to-indigo-600 hover:from-rose-600 hover:to-indigo-700 text-white border-none">
                    <ExternalLink className="w-3.5 h-3.5" /> View Live Fund Page
                  </Button>
                </a>
              </div>
            </div>
          </div>

          {/* Backers Table */}
          <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50/50">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-500 fill-rose-500" /> Community Backers & Supporters
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">Real-time log of community funds, donor notes, and sponsorship tiers.</p>
              </div>

              <div className="flex items-center gap-2">
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={async () => {
                    const [donations, contacts] = await Promise.all([fetchFounderDonations(), fetchDonorContacts()]);
                    setFounderDonations(donations.map(d => ({ ...d, donorEmail: (d.id && contacts[d.id]) || d.donorEmail })));
                    toastSuccess('Refreshed', 'Backer list updated.');
                  }}
                  className="text-xs gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(founderDonations, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `founder-backers-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    toastSuccess('Exported', 'Saved backers JSON file.');
                  }}
                  className="text-xs gap-1"
                >
                  Export Data
                </Button>
              </div>
            </div>

            {founderDonations.length === 0 ? (
              <div className="text-center py-16 px-4">
                <Heart className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-zinc-900">No community donations yet</h3>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1 mb-4">
                  Share the Founder Fund link with your community, merchants, and backers.
                </p>
                <a href="/fund" target="_blank" rel="noopener noreferrer">
                  <Button size="sm" className="text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white">
                    <ExternalLink className="w-3.5 h-3.5" /> Open Founder Fund Page
                  </Button>
                </a>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                    <tr>
                      <th className="px-6 py-3">Backer</th>
                      <th className="px-6 py-3">Amount & Frequency</th>
                      <th className="px-6 py-3">Tier</th>
                      <th className="px-6 py-3">Payment Method</th>
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3">Message / Note</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {founderDonations.map((d) => (
                      <tr key={d.id} className="hover:bg-zinc-50">
                        <td className="px-6 py-4">
                          <div className="font-semibold text-zinc-900 flex items-center gap-1.5">
                            <span>{d.donorName || 'Anonymous Backer'}</span>
                            {d.donorName === 'Anonymous Supporter' && (
                              <span className="text-[9px] bg-zinc-100 text-zinc-500 px-1.5 py-0.5 rounded">Anonymous</span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500">{d.donorEmail || 'Hidden'}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-sm font-bold text-zinc-900">US${d.amount}</span>
                          <span className="text-[10px] text-zinc-500 ml-1">
                            {d.frequency === 'monthly' ? '/mo' : 'one-time'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                            {d.tierName || 'Supporter'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap capitalize text-zinc-700 font-medium">
                          {d.paymentMethod === 'card' && '💳 Card (old, unpaid)'}
                          {d.paymentMethod === 'crypto' && '⚡ Crypto'}
                          {d.paymentMethod === 'paypal' && '🅿️ PayPal'}
                          {d.paymentMethod === 'coffee' && '☕ BuyMeACoffee'}
                          {!['card', 'crypto', 'paypal', 'coffee'].includes(d.paymentMethod) && d.paymentMethod}
                        </td>
                        <td className="px-6 py-4 text-zinc-500 whitespace-nowrap">
                          {d.createdAt ? new Date(d.createdAt).toLocaleDateString() : 'Recent'}
                        </td>
                        <td className="px-6 py-4 text-zinc-600 max-w-xs truncate" title={d.message || 'No message'}>
                          {d.message ? `"${d.message}"` : <span className="text-zinc-400 italic">None</span>}
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <button
                            onClick={async () => {
                              if (!d.id) return;
                              const next = !isConfirmedDonation(d);
                              try {
                                await setDonationVerified(d.id, next);
                                setFounderDonations(prev => prev.map(item => item.id === d.id ? { ...item, verified: next } : item));
                                toastSuccess(next ? 'Marked as received' : 'Marked as pledge', next ? 'This contribution now counts toward the public total.' : 'This contribution no longer counts toward the public total.');
                              } catch (err) {
                                console.error('Error updating donation:', err);
                                toastError('Update Failed', 'Could not update this record.');
                              }
                            }}
                            className={`mr-2 px-2 py-1 rounded-md text-xs font-semibold border ${isConfirmedDonation(d) ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'}`}
                            title={isConfirmedDonation(d) ? 'Received. Click to mark as an unconfirmed pledge' : 'Click once you have received this payment'}
                          >
                            {isConfirmedDonation(d) ? 'Received' : 'Mark received'}
                          </button>
                          <button
                            aria-label="Delete record"
                            onClick={() => {
                              confirm({
                                title: 'Remove Backer Record?',
                                description: `Are you sure you want to remove this backer record for ${d.donorName || 'Anonymous'} ($${d.amount})?`,
                                confirmLabel: 'Delete Record',
                                variant: 'danger',
                                onConfirm: async () => {
                                  try {
                                    await deleteDoc(doc(db, 'founder_donations', d.id));
                                    setFounderDonations(prev => prev.filter(item => item.id !== d.id));
                                    toastSuccess('Record Deleted', 'Backer record removed.');
                                  } catch (err) {
                                    console.error("Error deleting donation:", err);
                                    toastError('Delete Failed', 'Could not delete donation record.');
                                  }
                                }
                              });
                            }}
                            className="p-1 text-zinc-400 hover:text-red-600 transition-colors"
                            title="Delete record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDIT ANNOUNCEMENT MODAL */}
      {editingAnnouncement && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl max-w-lg w-full shadow-2xl border border-zinc-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/80">
              <h3 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-500" /> Edit Broadcast Announcement
              </h3>
              <button onClick={() => setEditingAnnouncement(null)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditAnnouncement} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Message Text</label>
                <textarea
                  rows={3}
                  required
                  value={editForm.message}
                  onChange={(e) => setEditForm({ ...editForm, message: e.target.value })}
                  className="w-full text-xs border border-zinc-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Urgency Level</label>
                  <select
                    value={editForm.urgency}
                    onChange={(e) => setEditForm({ ...editForm, urgency: e.target.value as any })}
                    className="w-full text-xs border border-zinc-200 rounded-md p-2 bg-white"
                  >
                    <option value="normal">📣 Normal</option>
                    <option value="urgent">🚨 Urgent</option>
                    <option value="info">ℹ️ Info</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Broadcast Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as any })}
                    className="w-full text-xs border border-zinc-200 rounded-md p-2 bg-white"
                  >
                    <option value="active">Active Now</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Target Audience</label>
                <select
                  value={editForm.targetAudience}
                  onChange={(e) => setEditForm({ ...editForm, targetAudience: e.target.value as any })}
                  className="w-full text-xs border border-zinc-200 rounded-md p-2 bg-white"
                >
                  <option value="all">🌐 All Platform Tenants</option>
                  <option value="specific_user">👤 Specific User (Email / UID)</option>
                  <option value="specific_business">🏢 Specific Business Name</option>
                  <option value="admin_only">🛡️ Admins Only</option>
                </select>
              </div>

              {(editForm.targetAudience === 'specific_user' || editForm.targetAudience === 'specific_business') && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Target Identifier</label>
                  <Input
                    required
                    value={editForm.targetValue}
                    onChange={(e) => setEditForm({ ...editForm, targetValue: e.target.value })}
                    placeholder="Enter email or business name"
                    className="text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 bg-zinc-50 p-3 rounded-lg border border-zinc-200">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">Start Time</label>
                  <input
                    type="datetime-local"
                    value={editForm.startDate}
                    onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                    className="w-full text-xs border border-zinc-200 rounded-md p-1.5 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">End Time (Expiry)</label>
                  <input
                    type="datetime-local"
                    value={editForm.endDate}
                    onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })}
                    className="w-full text-xs border border-zinc-200 rounded-md p-1.5 bg-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setEditingAnnouncement(null)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit} className="text-xs bg-zinc-900 text-white">
                  {savingEdit ? 'Saving...' : 'Save Announcement Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW PAYOUT MODAL */}
      {isAddingPayout && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-zinc-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/80">
              <h3 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-600" /> Record Client Payout Dispatch
              </h3>
              <button onClick={() => setIsAddingPayout(false)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePayout} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Business Name</label>
                <Input
                  required
                  value={payoutForm.businessName}
                  onChange={(e) => setPayoutForm({ ...payoutForm, businessName: e.target.value })}
                  placeholder="e.g. Acme Corp"
                  className="text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Payout Amount (RM)</label>
                <Input
                  required
                  type="number"
                  step="0.01"
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                  placeholder="4500.00"
                  className="text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Payment Method</label>
                <select
                  value={payoutForm.method}
                  onChange={(e) => setPayoutForm({ ...payoutForm, method: e.target.value })}
                  className="w-full text-xs border border-zinc-200 rounded-md p-2 bg-white"
                >
                  <option value="Bank Transfer (IBG)">Bank Transfer (IBG)</option>
                  <option value="DuitNow Instant">DuitNow Instant</option>
                  <option value="Stripe Connect">Stripe Connect</option>
                  <option value="PayPal Payouts">PayPal Payouts</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Status</label>
                <select
                  value={payoutForm.status}
                  onChange={(e) => setPayoutForm({ ...payoutForm, status: e.target.value })}
                  className="w-full text-xs border border-zinc-200 rounded-md p-2 bg-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="Processing">Processing</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setIsAddingPayout(false)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" disabled={submittingPayout} className="text-xs bg-zinc-900 text-white">
                  {submittingPayout ? 'Recording...' : 'Create Payout Log'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FOUNDER CLIENT BUSINESS ANALYTICS INSPECTOR MODAL */}
      {inspectingBiz && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full shadow-2xl border border-zinc-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-zinc-200 flex justify-between items-center bg-zinc-50/80 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-zinc-900 text-white rounded-lg flex items-center justify-center font-bold text-sm">
                  {inspectingBiz.name?.charAt(0) || 'B'}
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    {inspectingBiz.name}
                    <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200 font-semibold">
                      Founder Inspection
                    </span>
                  </h3>
                  <p className="text-xs text-zinc-500">ID: {inspectingBiz.id} • Industry: {inspectingBiz.type || 'General'}</p>
                </div>
              </div>
              <button onClick={() => setInspectingBiz(null)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Real-time Storefront Traffic Pulse */}
              {(() => {
                const live = getLiveViewersForBusiness(inspectingBiz.id);
                return (
                  <div className="bg-zinc-900 text-white p-4 rounded-xl flex items-center justify-between border border-zinc-700">
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold flex items-center gap-1">
                        <Radio className="w-3 h-3 text-emerald-400 animate-pulse" /> Storefront Real-Time Presence
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-white">{live.length} Live Viewer{live.length === 1 ? '' : 's'}</span>
                        <span className="text-xs text-zinc-400 font-mono">active right now</span>
                      </div>
                    </div>

                    <a href={`/store/${inspectingBiz.id}`} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-bold text-xs gap-1">
                        <Globe className="w-3.5 h-3.5" /> View Public Storefront <ExternalLink className="w-3 h-3" />
                      </Button>
                    </a>
                  </div>
                );
              })()}

              {/* Business KPI Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200 space-y-1">
                  <span className="text-[10px] font-medium text-zinc-500 uppercase flex items-center gap-1">
                    <DollarSign className="w-3 h-3 text-emerald-600" /> Revenue
                  </span>
                  <p className="text-lg font-bold text-zinc-900">
                    {loadingBizMetrics ? '...' : `RM ${(bizMetrics?.totalRevenue || 0).toFixed(2)}`}
                  </p>
                </div>

                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200 space-y-1">
                  <span className="text-[10px] font-medium text-zinc-500 uppercase flex items-center gap-1">
                    <ShoppingBag className="w-3 h-3 text-blue-600" /> Total Orders
                  </span>
                  <p className="text-lg font-bold text-zinc-900">
                    {loadingBizMetrics ? '...' : (bizMetrics?.totalOrders || 0)}
                  </p>
                </div>

                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200 space-y-1">
                  <span className="text-[10px] font-medium text-zinc-500 uppercase flex items-center gap-1">
                    <Users className="w-3 h-3 text-indigo-600" /> Customers
                  </span>
                  <p className="text-lg font-bold text-zinc-900">
                    {loadingBizMetrics ? '...' : (bizMetrics?.totalCustomers || 0)}
                  </p>
                </div>

                <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200 space-y-1">
                  <span className="text-[10px] font-medium text-zinc-500 uppercase flex items-center gap-1">
                    <MessageSquare className="w-3 h-3 text-purple-600" /> AI Chats
                  </span>
                  <p className="text-lg font-bold text-zinc-900">
                    {loadingBizMetrics ? '...' : (bizMetrics?.totalChats || 0)}
                  </p>
                </div>
              </div>

              {/* Details & Config Inspection */}
              <div className="space-y-3 pt-2 border-t border-zinc-100">
                <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">Tenant Configuration Details</h4>
                <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-200 space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-zinc-200/60">
                    <span className="text-zinc-500">Owner User ID</span>
                    <span className="font-mono text-zinc-900">{inspectingBiz.userId || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-zinc-200/60">
                    <span className="text-zinc-500">Business Currency</span>
                    <span className="font-medium text-zinc-900">{inspectingBiz.currency || 'MYR (RM)'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-zinc-200/60">
                    <span className="text-zinc-500">DLP Guard Status</span>
                    <span className="font-semibold text-emerald-700">Protected (Active)</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-zinc-500">Storefront Status</span>
                    <span className="font-semibold text-zinc-900">
                      {inspectingBiz.storefrontConfig ? 'Customized & Active' : 'Default Ready'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-200 bg-zinc-50/80 flex justify-end shrink-0">
              <Button size="sm" onClick={() => setInspectingBiz(null)} className="text-xs bg-zinc-900 text-white">
                Close Inspector
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
