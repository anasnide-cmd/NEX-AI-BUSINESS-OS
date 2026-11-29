import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  ArrowUpRight, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Plus, 
  Search, 
  Filter, 
  Building2, 
  Wallet, 
  TrendingUp,
  X,
  Loader2,
  DollarSign,
  ShieldCheck,
  Edit3,
  Coins,
  Globe,
  Percent,
  Calculator,
  QrCode
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { db } from '@/services/firestore';
import { collection, query, where, onSnapshot, getDocs, addDoc, updateDoc, doc } from 'firebase/firestore';
import { countsAsRevenue } from '@/lib/orders';

export interface PayoutMethodDef {
  id: string;
  name: string;
  category: 'Bank' | 'Crypto' | 'E-Wallet' | 'Global';
  feePercentage: number; // e.g. 1.5 = 1.5%
  minFee: number; // e.g. 1.00 RM
  badge: string;
  description: string;
}

export const PAYOUT_METHODS: PayoutMethodDef[] = [
  {
    id: 'bank_ibg',
    name: 'Bank Transfer (IBG / GIRO)',
    category: 'Bank',
    feePercentage: 0.5,
    minFee: 1.00,
    badge: '0.5% Fee',
    description: 'Standard local bank settlement (1-2 business days)'
  },
  {
    id: 'duitnow',
    name: 'DuitNow Instant Transfer',
    category: 'Bank',
    feePercentage: 0.8,
    minFee: 1.00,
    badge: '0.8% Fee • Instant',
    description: 'Real-time 24/7 instant payout via DuitNow ID / Bank Account'
  },
  {
    id: 'crypto_usdt',
    name: 'Crypto (USDT - TRC20 / ERC20)',
    category: 'Crypto',
    feePercentage: 1.5,
    minFee: 5.00,
    badge: '1.5% Fee • Web3',
    description: 'Tether Stablecoin payout directly to your Web3 / Exchange Wallet'
  },
  {
    id: 'crypto_btc',
    name: 'Crypto (Bitcoin - BTC)',
    category: 'Crypto',
    feePercentage: 2.0,
    minFee: 10.00,
    badge: '2.0% Fee • BTC',
    description: 'Bitcoin payout to native BTC blockchain address'
  },
  {
    id: 'paypal',
    name: 'PayPal Express Payout',
    category: 'E-Wallet',
    feePercentage: 2.5,
    minFee: 2.00,
    badge: '2.5% Fee',
    description: 'Instant transfer directly to your registered PayPal email'
  },
  {
    id: 'wise',
    name: 'Wise (TransferWise Multi-Currency)',
    category: 'Global',
    feePercentage: 1.2,
    minFee: 3.00,
    badge: '1.2% Fee',
    description: 'Low-cost international multi-currency settlement via Wise'
  },
  {
    id: 'stripe',
    name: 'Stripe Connect Direct',
    category: 'Global',
    feePercentage: 1.8,
    minFee: 2.00,
    badge: '1.8% Fee',
    description: 'Automated settlement to linked Stripe merchant account'
  },
  {
    id: 'wire_swift',
    name: 'SWIFT International Wire',
    category: 'Global',
    feePercentage: 2.5,
    minFee: 15.00,
    badge: '2.5% Fee (Min RM15)',
    description: 'Cross-border wire transfer to global bank accounts'
  }
];

export default function PayoutsPage() {
  const { user, business } = useAuth();
  const { toastSuccess, toastError, toastWarning } = useToast();

  const [payouts, setPayouts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Request Withdrawal Modal state
  const [isRequesting, setIsRequesting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [requestForm, setRequestForm] = useState({
    amount: '',
    methodId: 'bank_ibg',
    // Destination fields based on method
    bankName: '',
    accountHolder: '',
    accountNumber: '',
    cryptoWallet: '',
    cryptoNetwork: 'TRC20',
    paypalEmail: '',
    notes: ''
  });

  // Edit Settlement Destination Modal state
  const [isEditingBank, setIsEditingBank] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [bankForm, setBankForm] = useState({
    bankName: business?.bankDetails?.bankName || 'Maybank',
    accountHolder: business?.bankDetails?.accountHolder || business?.name || '',
    accountNumber: business?.bankDetails?.accountNumber || '',
    duitnowId: business?.bankDetails?.duitnowId || '',
    swiftCode: business?.bankDetails?.swiftCode || '',
    cryptoWallet: business?.bankDetails?.cryptoWallet || '',
    cryptoNetwork: business?.bankDetails?.cryptoNetwork || 'TRC20 (Tron)',
    paypalEmail: business?.bankDetails?.paypalEmail || ''
  });

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Sync bank form when business changes
  useEffect(() => {
    if (business?.bankDetails) {
      setBankForm({
        bankName: business.bankDetails.bankName || 'Maybank',
        accountHolder: business.bankDetails.accountHolder || business.name || '',
        accountNumber: business.bankDetails.accountNumber || '',
        duitnowId: business.bankDetails.duitnowId || '',
        swiftCode: business.bankDetails.swiftCode || '',
        cryptoWallet: business.bankDetails.cryptoWallet || '',
        cryptoNetwork: business.bankDetails.cryptoNetwork || 'TRC20 (Tron)',
        paypalEmail: business.bankDetails.paypalEmail || ''
      });
      setRequestForm(prev => ({
        ...prev,
        bankName: business.bankDetails.bankName || prev.bankName,
        accountHolder: business.bankDetails.accountHolder || prev.accountHolder,
        accountNumber: business.bankDetails.accountNumber || prev.accountNumber,
        cryptoWallet: business.bankDetails.cryptoWallet || prev.cryptoWallet,
        paypalEmail: business.bankDetails.paypalEmail || prev.paypalEmail
      }));
    }
  }, [business]);

  // Fetch sales & listen to payout requests live
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // 1. Fetch Orders for gross revenue
    const fetchSales = async () => {
      try {
        const q = query(collection(db, 'orders'), where('userId', '==', user.uid));
        const snap = await getDocs(q);
        // Unpaid storefront checkouts aren't money the merchant can withdraw.
        const orderList = snap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(countsAsRevenue);
        setOrders(orderList);
      } catch (err) {
        console.warn("Orders fetch error:", err);
      }
    };
    fetchSales();

    // 2. Realtime listener for Payout Logs belonging to user
    try {
      const qPayouts = query(collection(db, 'payout_logs'), where('userId', '==', user.uid));
      const unsubscribe = onSnapshot(qPayouts, (snapshot) => {
        const pList = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        // Sort newest first
        pList.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setPayouts(pList);
        setLoading(false);
      }, (err) => {
        console.error("Payouts listener error:", err);
        setLoading(false);
      });

      return () => unsubscribe();
    } catch (err) {
      console.error("Failed to setup payout listener:", err);
      setLoading(false);
    }
  }, [user]);

  // Financial Calculations
  const grossSales = orders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
  const completedPayoutsTotal = payouts
    .filter(p => p.status === 'Completed')
    .reduce((acc, p) => acc + (Number(p.grossAmount || p.amount) || 0), 0);
  const pendingPayoutsTotal = payouts
    .filter(p => p.status === 'Pending' || p.status === 'Processing')
    .reduce((acc, p) => acc + (Number(p.grossAmount || p.amount) || 0), 0);

  const availableBalance = Math.max(0, grossSales - completedPayoutsTotal - pendingPayoutsTotal);

  // Selected Method Def & Fee Calculation
  const selectedMethodDef = PAYOUT_METHODS.find(m => m.id === requestForm.methodId) || PAYOUT_METHODS[0];
  const grossReqAmount = parseFloat(requestForm.amount) || 0;
  
  // Calculate Fee
  const rawFee = (grossReqAmount * selectedMethodDef.feePercentage) / 100;
  const calculatedFee = grossReqAmount > 0 ? Math.max(selectedMethodDef.minFee, rawFee) : 0;
  const netDisbursedAmount = Math.max(0, grossReqAmount - calculatedFee);

  // Open Request Modal with pre-filled bank data
  const handleOpenRequestModal = () => {
    const defaultBank = business?.bankDetails?.bankName || 'Maybank';
    const defaultHolder = business?.bankDetails?.accountHolder || business?.name || '';
    const defaultAcc = business?.bankDetails?.accountNumber || '';

    setRequestForm({
      amount: availableBalance > 0 ? (availableBalance / 2).toFixed(2) : '100.00',
      methodId: 'bank_ibg',
      bankName: defaultBank,
      accountHolder: defaultHolder,
      accountNumber: defaultAcc,
      cryptoWallet: business?.bankDetails?.cryptoWallet || '',
      cryptoNetwork: 'TRC20',
      paypalEmail: business?.bankDetails?.paypalEmail || '',
      notes: ''
    });
    setIsRequesting(true);
  };

  // Submit Withdrawal Request
  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isNaN(grossReqAmount) || grossReqAmount <= 0) {
      toastWarning('Invalid Amount', 'Please enter a valid positive withdrawal amount.');
      return;
    }

    if (grossReqAmount > availableBalance && grossSales > 0) {
      toastWarning('Exceeds Available Balance', `Your maximum available balance for withdrawal is RM ${availableBalance.toFixed(2)}.`);
      return;
    }

    // Validation per method
    if (selectedMethodDef.category === 'Crypto') {
      if (!requestForm.cryptoWallet.trim()) {
        toastWarning('Missing Wallet Address', 'Please provide a valid Crypto Wallet Address for disbursement.');
        return;
      }
    } else if (selectedMethodDef.id === 'paypal') {
      if (!requestForm.paypalEmail.trim()) {
        toastWarning('Missing PayPal Email', 'Please provide a valid PayPal account email address.');
        return;
      }
    } else {
      if (!requestForm.bankName || !requestForm.accountNumber || !requestForm.accountHolder) {
        toastWarning('Missing Bank Details', 'Please complete your bank account information before requesting a payout.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const newPayoutPayload = {
        userId: user?.uid,
        businessId: business?.id || 'biz_default',
        businessName: business?.name || 'NEX Merchant',
        amount: grossReqAmount, // legacy fallback field
        grossAmount: grossReqAmount,
        feePercentage: selectedMethodDef.feePercentage,
        feeAmount: calculatedFee,
        netAmount: netDisbursedAmount,
        method: selectedMethodDef.name,
        methodId: selectedMethodDef.id,
        status: 'Pending',
        requestedBy: 'Merchant',
        destinationDetails: {
          category: selectedMethodDef.category,
          bankName: requestForm.bankName || null,
          accountHolder: requestForm.accountHolder || null,
          accountNumber: requestForm.accountNumber || null,
          cryptoWallet: requestForm.cryptoWallet || null,
          cryptoNetwork: requestForm.cryptoNetwork || null,
          paypalEmail: requestForm.paypalEmail || null,
          notes: requestForm.notes || null
        },
        bankDetails: {
          bankName: requestForm.bankName || selectedMethodDef.name,
          accountHolder: requestForm.accountHolder || user?.email,
          accountNumber: requestForm.accountNumber || requestForm.cryptoWallet || requestForm.paypalEmail || 'N/A',
          notes: requestForm.notes || null
        },
        createdAt: new Date().toISOString()
      };

      await addDoc(collection(db, 'payout_logs'), newPayoutPayload);
      toastSuccess('Withdrawal Request Submitted', `Submitted RM ${grossReqAmount.toFixed(2)} request (Net RM ${netDisbursedAmount.toFixed(2)} after ${selectedMethodDef.badge} fee).`);
      setIsRequesting(false);
    } catch (err: any) {
      console.error("Withdrawal request failed:", err);
      toastError('Request Failed', 'Could not submit withdrawal request. Please check your network connection.');
    } finally {
      setSubmitting(false);
    }
  };

  // Save Bank / Settlement Settings
  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id) {
      toastError('Error', 'No business profile found to update settlement details.');
      return;
    }
    setSavingBank(true);
    try {
      const bizRef = doc(db, 'businesses', business.id);
      await updateDoc(bizRef, {
        bankDetails: {
          bankName: bankForm.bankName,
          accountHolder: bankForm.accountHolder,
          accountNumber: bankForm.accountNumber,
          duitnowId: bankForm.duitnowId,
          swiftCode: bankForm.swiftCode,
          cryptoWallet: bankForm.cryptoWallet,
          cryptoNetwork: bankForm.cryptoNetwork,
          paypalEmail: bankForm.paypalEmail,
          updatedAt: new Date().toISOString()
        }
      });
      toastSuccess('Settlement Details Saved', 'Payout destinations & accounts updated successfully.');
      setIsEditingBank(false);
    } catch (err) {
      console.error("Save settlement details failed:", err);
      toastError('Update Failed', 'Could not update settlement details.');
    } finally {
      setSavingBank(false);
    }
  };

  // Filtered Payouts
  const filteredPayouts = payouts.filter(p => {
    const matchesSearch = 
      (p.id && p.id.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.method && p.method.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.destinationDetails?.cryptoWallet && p.destinationDetails.cryptoWallet.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.destinationDetails?.paypalEmail && p.destinationDetails.paypalEmail.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (p.bankDetails?.bankName && p.bankDetails.bankName.toLowerCase().includes(searchTerm.toLowerCase()));
    
    if (statusFilter === 'All') return matchesSearch;
    return matchesSearch && p.status === statusFilter;
  });

  return (
    <div className="space-y-8 pb-12">
      {/* Header & Main Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 flex items-center gap-2">
            Payouts & Withdrawals
            <span className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" /> Crypto & Multi-Channel
            </span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Request store revenue payouts via Bank, DuitNow, USDT Crypto, Bitcoin, PayPal, or Wise with automated fee calculation.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setIsEditingBank(true)} 
            className="gap-1.5 text-xs h-9"
          >
            <Building2 className="w-3.5 h-3.5" /> Settlement Destinations
          </Button>
          <Button 
            onClick={handleOpenRequestModal} 
            className="gap-1.5 text-xs h-9 bg-zinc-900 text-white shadow-sm hover:bg-zinc-800"
          >
            <ArrowUpRight className="w-4 h-4" /> Request Withdrawal
          </Button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Available Balance */}
        <div className="bg-gradient-to-br from-zinc-900 via-zinc-850 to-zinc-900 text-white p-5 rounded-xl shadow-sm space-y-2 border border-zinc-700/50 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" /> Available Balance
            </span>
            <span className="text-xs bg-emerald-500/20 text-emerald-300 font-medium px-2 py-0.5 rounded-full">
              Ready
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tracking-tight">
            RM {availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-zinc-400">
            Net store balance available for instant multi-channel withdrawal.
          </p>
        </div>

        {/* Pending Withdrawals */}
        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-500" /> Pending Payouts
            </span>
            <span className="text-xs bg-amber-50 text-amber-700 font-medium px-2 py-0.5 rounded-full">
              In Review
            </span>
          </div>
          <div className="text-2xl font-bold tracking-tight text-zinc-900">
            RM {pendingPayoutsTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-zinc-500">
            Requests currently being processed by admin.
          </p>
        </div>

        {/* Total Paid Out */}
        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Total Disbursed
            </span>
            <span className="text-xs bg-emerald-50 text-emerald-700 font-medium px-2 py-0.5 rounded-full">
              Settled
            </span>
          </div>
          <div className="text-2xl font-bold tracking-tight text-zinc-900">
            RM {completedPayoutsTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-zinc-500">
            Cumulative total of all completed withdrawals.
          </p>
        </div>

        {/* Total Store Earnings */}
        <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-blue-600" /> Gross Store Revenue
            </span>
            <span className="text-xs bg-blue-50 text-blue-700 font-medium px-2 py-0.5 rounded-full">
              Sales Total
            </span>
          </div>
          <div className="text-2xl font-bold tracking-tight text-zinc-900">
            RM {grossSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-zinc-500">
            Gross revenue generated across all completed orders.
          </p>
        </div>
      </div>

      {/* Multi-Channel Destination Summary Banner */}
      <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-white border border-zinc-200 rounded-xl text-zinc-900 shrink-0 shadow-xs">
            <Globe className="w-5 h-5 text-zinc-700" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-zinc-900">Active Settlement Accounts</h3>
              <span className="text-[10px] bg-zinc-200 text-zinc-700 font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600" /> Configured Destinations
              </span>
            </div>
            <div className="text-xs text-zinc-600 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong>Bank:</strong> {business?.bankDetails?.bankName ? `${business.bankDetails.bankName} (${business.bankDetails.accountNumber})` : 'Not linked'}
              </span>
              <span>
                <strong>Crypto USDT:</strong> {business?.bankDetails?.cryptoWallet ? `${business.bankDetails.cryptoWallet.slice(0, 10)}...` : 'Not linked'}
              </span>
              <span>
                <strong>PayPal:</strong> {business?.bankDetails?.paypalEmail || 'Not linked'}
              </span>
            </div>
          </div>
        </div>
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => setIsEditingBank(true)} 
          className="text-xs gap-1.5 self-start md:self-auto h-8 bg-white shrink-0"
        >
          <Edit3 className="w-3.5 h-3.5" /> Manage Accounts
        </Button>
      </div>

      {/* Withdrawal Methods Charge Overview */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
            <Percent className="w-4 h-4 text-emerald-600" /> Supported Withdrawal Methods & Processing Charges
          </h2>
          <span className="text-xs text-zinc-500">Deducted automatically from requested payout</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PAYOUT_METHODS.map((m) => (
            <div key={m.id} className="p-3 bg-zinc-50 border border-zinc-200/80 rounded-lg space-y-1 hover:border-zinc-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-900 truncate">{m.name}</span>
                <span className="text-[10px] bg-zinc-900 text-white font-medium px-2 py-0.5 rounded-full shrink-0">
                  {m.badge}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 line-clamp-2">{m.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Payout History & Requests Section */}
      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        {/* Table Controls */}
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50/50">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Withdrawal & Disbursal History</h2>
            <p className="text-xs text-zinc-500">Track real-time status of payout requests, fees, and net settlement amounts.</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* Search */}
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <Input
                placeholder="Search by ID, method, address..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 text-xs h-8 bg-white"
              />
            </div>

            {/* Status Dropdown */}
            <div className="flex items-center gap-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-zinc-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white border border-zinc-200 text-zinc-800 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Processing">Processing</option>
                <option value="Completed">Completed</option>
                <option value="Failed">Failed</option>
              </select>
            </div>
          </div>
        </div>

        {/* Payouts Table */}
        {loading ? (
          <div className="text-center py-16 text-sm text-zinc-400 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-500" />
            <span>Loading withdrawal history...</span>
          </div>
        ) : filteredPayouts.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-12 h-12 bg-zinc-100 rounded-full flex items-center justify-center mx-auto mb-3 text-zinc-400">
              <CreditCard className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900">No Payout Records Found</h3>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
              {searchTerm || statusFilter !== 'All' 
                ? 'No payout requests match your search query or status filter.'
                : 'You have not submitted any withdrawal requests yet. Click "Request Withdrawal" above to disburse earnings.'}
            </p>
            {!searchTerm && statusFilter === 'All' && (
              <Button 
                onClick={handleOpenRequestModal}
                size="sm" 
                className="mt-4 text-xs bg-zinc-900 text-white gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Request First Payout
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                <tr>
                  <th className="px-6 py-3">Reference ID</th>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Method & Destination</th>
                  <th className="px-6 py-3">Gross Requested</th>
                  <th className="px-6 py-3">Fee Deducted</th>
                  <th className="px-6 py-3">Net Disbursed</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredPayouts.map((p) => {
                  const grossVal = Number(p.grossAmount || p.amount) || 0;
                  const feeVal = Number(p.feeAmount) || 0;
                  const netVal = Number(p.netAmount) || (grossVal - feeVal);

                  return (
                    <tr key={p.id} className="hover:bg-zinc-50 transition-colors">
                      <td className="px-6 py-4 font-mono text-zinc-600 font-medium">
                        #{p.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td className="px-6 py-4 text-zinc-600">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        }) : 'Recent'}
                      </td>
                      <td className="px-6 py-4 text-zinc-900">
                        <div className="font-semibold text-zinc-900 flex items-center gap-1.5">
                          {p.method || 'Bank Transfer'}
                          {p.feePercentage ? (
                            <span className="text-[10px] bg-zinc-100 text-zinc-700 font-normal px-1.5 py-0.5 rounded border border-zinc-200">
                              {p.feePercentage}% fee
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate max-w-xs mt-0.5">
                          {p.destinationDetails?.cryptoWallet ? (
                            <span className="font-mono bg-zinc-100 px-1 py-0.5 rounded text-zinc-800">
                              {p.destinationDetails.cryptoNetwork || 'Crypto'}: {p.destinationDetails.cryptoWallet}
                            </span>
                          ) : p.destinationDetails?.paypalEmail ? (
                            <span className="text-blue-600 font-medium">PayPal: {p.destinationDetails.paypalEmail}</span>
                          ) : p.bankDetails?.bankName ? (
                            <span>{p.bankDetails.bankName} &bull; {p.bankDetails.accountHolder} ({p.bankDetails.accountNumber})</span>
                          ) : (
                            <span>Standard Settlement</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-medium text-zinc-700">
                        RM {grossVal.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 text-red-600 font-medium">
                        - RM {feeVal.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 font-bold text-emerald-700 text-sm">
                        RM {netVal.toFixed(2)}
                      </td>
                      <td className="px-6 py-4">
                        {p.status === 'Completed' ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-emerald-50 text-emerald-800 font-semibold px-2.5 py-1 rounded-full border border-emerald-200/60">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Completed
                          </span>
                        ) : p.status === 'Processing' ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-800 font-semibold px-2.5 py-1 rounded-full border border-blue-200/60">
                            <Clock className="w-3 h-3 text-blue-600 animate-spin" /> Processing
                          </span>
                        ) : p.status === 'Failed' ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-red-50 text-red-800 font-semibold px-2.5 py-1 rounded-full border border-red-200/60">
                            <AlertCircle className="w-3 h-3 text-red-600" /> Failed / Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 font-semibold px-2.5 py-1 rounded-full border border-amber-200/60">
                            <Clock className="w-3 h-3 text-amber-600" /> Pending Review
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: Request Withdrawal */}
      {isRequesting && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-zinc-200 space-y-5 relative my-8">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-zinc-900 text-white rounded-xl">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-zinc-900">Request Earnings Withdrawal</h2>
                  <p className="text-xs text-zinc-500">Select withdrawal channel & calculate processing charges.</p>
                </div>
              </div>
              <button 
                onClick={() => setIsRequesting(false)}
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdrawal} className="space-y-4">
              {/* Available balance highlight */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider block">Available Store Balance</span>
                  <span className="text-lg font-bold text-emerald-950">
                    RM {availableBalance.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRequestForm({ ...requestForm, amount: availableBalance.toFixed(2) })}
                  className="text-xs bg-emerald-600 text-white font-semibold px-2.5 py-1 rounded-lg hover:bg-emerald-700 transition-colors"
                >
                  Use Max
                </button>
              </div>

              {/* Amount Input */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Gross Withdrawal Amount (RM) *
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <Input
                    type="number"
                    step="0.01"
                    min="1"
                    max={availableBalance > 0 ? availableBalance : undefined}
                    placeholder="0.00"
                    value={requestForm.amount}
                    onChange={(e) => setRequestForm({ ...requestForm, amount: e.target.value })}
                    className="pl-9 text-sm font-semibold"
                    required
                  />
                </div>
              </div>

              {/* Transfer Method Selector */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Select Disbursal Channel *
                </label>
                <select
                  value={requestForm.methodId}
                  onChange={(e) => setRequestForm({ ...requestForm, methodId: e.target.value })}
                  className="w-full bg-white border border-zinc-200 text-zinc-900 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-zinc-900 font-medium"
                  required
                >
                  {PAYOUT_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.badge})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-zinc-500 mt-1 italic">
                  {selectedMethodDef.description}
                </p>
              </div>

              {/* Live Fee Calculation Breakdown Card */}
              <div className="bg-zinc-900 text-white rounded-xl p-4 space-y-2 text-xs shadow-inner">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <span className="text-zinc-400 flex items-center gap-1.5 font-medium">
                    <Calculator className="w-3.5 h-3.5 text-emerald-400" /> Calculation Breakdown
                  </span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-semibold">
                    {selectedMethodDef.feePercentage}% Rate
                  </span>
                </div>

                <div className="flex items-center justify-between text-zinc-300">
                  <span>Gross Requested Amount</span>
                  <span className="font-mono">RM {grossReqAmount.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-amber-400">
                  <span>Withdrawal Fee ({selectedMethodDef.feePercentage}%)</span>
                  <span className="font-mono">- RM {calculatedFee.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-sm font-bold text-white">
                  <span>Net Disbursed Payout</span>
                  <span className="font-mono text-emerald-400">RM {netDisbursedAmount.toFixed(2)}</span>
                </div>
              </div>

              {/* Dynamic Destination Inputs based on selected method */}
              {selectedMethodDef.category === 'Crypto' ? (
                <div className="space-y-3 pt-2 border-t border-zinc-100">
                  <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-amber-500" /> Crypto Wallet Destination
                  </span>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-1">
                      <label className="block text-[11px] font-medium text-zinc-600 mb-1">Network *</label>
                      <select
                        value={requestForm.cryptoNetwork}
                        onChange={(e) => setRequestForm({ ...requestForm, cryptoNetwork: e.target.value })}
                        className="w-full bg-white border border-zinc-200 text-zinc-900 text-xs rounded-lg px-2 py-2 focus:outline-none"
                      >
                        <option value="TRC20">USDT TRC20 (Tron)</option>
                        <option value="ERC20">USDT ERC20 (Ethereum)</option>
                        <option value="Polygon">USDT Polygon</option>
                        <option value="Solana">USDT Solana</option>
                        <option value="BTC">BTC Mainnet</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-zinc-600 mb-1">Public Wallet Address *</label>
                      <Input
                        placeholder="e.g. T9yD14Nj9j7x... or 0x..."
                        value={requestForm.cryptoWallet}
                        onChange={(e) => setRequestForm({ ...requestForm, cryptoWallet: e.target.value })}
                        className="text-xs font-mono"
                        required
                      />
                    </div>
                  </div>
                </div>
              ) : selectedMethodDef.id === 'paypal' ? (
                <div className="space-y-3 pt-2 border-t border-zinc-100">
                  <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-blue-600" /> PayPal Destination
                  </span>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">PayPal Account Email *</label>
                    <Input
                      type="email"
                      placeholder="merchant@example.com"
                      value={requestForm.paypalEmail}
                      onChange={(e) => setRequestForm({ ...requestForm, paypalEmail: e.target.value })}
                      className="text-xs font-medium"
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-2 border-t border-zinc-100">
                  <span className="text-xs font-semibold text-zinc-900 block">Bank Account Destination</span>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-1">Bank / Provider Name *</label>
                      <Input
                        placeholder="e.g. Maybank / Wise"
                        value={requestForm.bankName}
                        onChange={(e) => setRequestForm({ ...requestForm, bankName: e.target.value })}
                        className="text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-1">Account Holder Name *</label>
                      <Input
                        placeholder="Full Name"
                        value={requestForm.accountHolder}
                        onChange={(e) => setRequestForm({ ...requestForm, accountHolder: e.target.value })}
                        className="text-xs"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Account / IBAN Number *</label>
                    <Input
                      placeholder="e.g. 514012345678"
                      value={requestForm.accountNumber}
                      onChange={(e) => setRequestForm({ ...requestForm, accountNumber: e.target.value })}
                      className="text-xs font-mono"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Request Notes (Optional)</label>
                <Input
                  placeholder="e.g. Settlement for August orders"
                  value={requestForm.notes}
                  onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-100">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsRequesting(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={submitting}
                  className="text-xs bg-zinc-900 text-white gap-1.5 min-w-[140px]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Submitting...
                    </>
                  ) : (
                    'Confirm & Submit'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit Settlement Destinations */}
      {isEditingBank && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-zinc-200 space-y-5 relative my-8">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-zinc-100 text-zinc-900 rounded-xl">
                  <Globe className="w-5 h-5 text-zinc-700" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-zinc-900">Settlement Accounts & Destinations</h2>
                  <p className="text-xs text-zinc-500">Configure default bank, crypto wallet, and PayPal details.</p>
                </div>
              </div>
              <button 
                onClick={() => setIsEditingBank(false)}
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBankDetails} className="space-y-4">
              {/* Bank Account Section */}
              <div className="space-y-3">
                <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-zinc-700" /> Standard Bank Account
                </span>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">Bank Name *</label>
                  <select
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    className="w-full bg-white border border-zinc-200 text-zinc-900 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                    required
                  >
                    <option value="Maybank">Maybank (Malayan Banking Berhad)</option>
                    <option value="CIMB Bank">CIMB Bank Berhad</option>
                    <option value="Public Bank">Public Bank Berhad</option>
                    <option value="RHB Bank">RHB Bank Berhad</option>
                    <option value="Hong Leong Bank">Hong Leong Bank</option>
                    <option value="AmBank">AmBank Berhad</option>
                    <option value="Bank Islam">Bank Islam Malaysia</option>
                    <option value="HSBC Bank">HSBC Bank Malaysia</option>
                    <option value="Standard Chartered">Standard Chartered Bank</option>
                    <option value="Wise Bank">Wise Multi-Currency Account</option>
                    <option value="Other">Other International Bank</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Account Holder Name *</label>
                    <Input
                      placeholder="Name on bank account"
                      value={bankForm.accountHolder}
                      onChange={(e) => setBankForm({ ...bankForm, accountHolder: e.target.value })}
                      className="text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Account Number *</label>
                    <Input
                      placeholder="e.g. 514012345678"
                      value={bankForm.accountNumber}
                      onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                      className="text-xs font-mono"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Crypto Wallet Section */}
              <div className="space-y-3 pt-3 border-t border-zinc-100">
                <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-500" /> Default Crypto Wallet Address
                </span>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-1">
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Default Network</label>
                    <Input
                      placeholder="TRC20 / ERC20"
                      value={bankForm.cryptoNetwork}
                      onChange={(e) => setBankForm({ ...bankForm, cryptoNetwork: e.target.value })}
                      className="text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Public Wallet Address</label>
                    <Input
                      placeholder="e.g. T9yD14... or 0x..."
                      value={bankForm.cryptoWallet}
                      onChange={(e) => setBankForm({ ...bankForm, cryptoWallet: e.target.value })}
                      className="text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* PayPal Section */}
              <div className="space-y-3 pt-3 border-t border-zinc-100">
                <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-blue-600" /> Default PayPal Account
                </span>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">PayPal Email</label>
                  <Input
                    type="email"
                    placeholder="merchant@paypal.com"
                    value={bankForm.paypalEmail}
                    onChange={(e) => setBankForm({ ...bankForm, paypalEmail: e.target.value })}
                    className="text-xs font-medium"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-100">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsEditingBank(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={savingBank}
                  className="text-xs bg-zinc-900 text-white min-w-[120px]"
                >
                  {savingBank ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                    </>
                  ) : (
                    'Save Destinations'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
