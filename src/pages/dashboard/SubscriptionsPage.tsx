import { authFetch } from '@/lib/api';
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { 
  SUBSCRIPTION_PLANS, 
  SubscriptionPlan, 
  MerchantSubscription, 
  SubscriptionInvoice, 
  CustomerStoreSubscription,
  fetchMerchantSubscription, 
  activatePayPalSubscription, 
  cancelPayPalSubscription, 
  toggleSubscriptionAutoRenew,
  fetchSubscriptionInvoices,
  fetchCustomerSubscriptions,
  addCustomerSubscription
} from '@/services/paypalSubscriptions';
import { PayPalSubscriptionButton } from '@/components/PayPalSubscriptionButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
  CreditCard, 
  Check, 
  CheckCircle2, 
  AlertCircle, 
  Calendar, 
  ShieldCheck, 
  RefreshCw, 
  FileText, 
  Printer, 
  ExternalLink, 
  Copy, 
  ArrowUpRight, 
  Sparkles, 
  Zap, 
  Download, 
  Users, 
  DollarSign, 
  AlertTriangle, 
  ChevronRight, 
  Repeat, 
  Sliders, 
  X, 
  Lock,
  Layers,
  HelpCircle
} from 'lucide-react';

export default function SubscriptionsPage() {
  const { user, business } = useAuth();
  const { toastSuccess, toastError, toastInfo, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'plans' | 'invoices' | 'customers' | 'settings'>('plans');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [subscription, setSubscription] = useState<MerchantSubscription | null>(null);
  const [invoices, setInvoices] = useState<SubscriptionInvoice[]>([]);
  const [customerSubs, setCustomerSubs] = useState<CustomerStoreSubscription[]>([]);

  // Checkout Modal
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<SubscriptionPlan | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  // Invoice view modal
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoice | null>(null);

  // Cancel modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Found a different platform');
  const [cancelNotes, setCancelNotes] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // PayPal Developer settings state
  const [paypalConfig, setPaypalConfig] = useState({
    clientId: 'sb',
    clientSecret: '',
    mode: 'sandbox' as 'sandbox' | 'live',
    webhookUrl: `${window.location.origin}/api/paypal/webhook`
  });
  const [simulatedWebhookEvent, setSimulatedWebhookEvent] = useState<'PAYMENT.SALE.COMPLETED' | 'BILLING.SUBSCRIPTION.ACTIVATED' | 'BILLING.SUBSCRIPTION.CANCELLED'>('PAYMENT.SALE.COMPLETED');
  const [webhookLog, setWebhookLog] = useState<any[]>([]);
  const [simulatingWebhook, setSimulatingWebhook] = useState(false);

  // New customer recurring subscription modal
  const [isAddCustomerSubOpen, setIsAddCustomerSubOpen] = useState(false);
  const [newCustSub, setNewCustSub] = useState({
    customerName: '',
    customerEmail: '',
    productName: 'Signature Coffee Blend Box',
    amount: 55,
    frequency: 'monthly' as 'weekly' | 'monthly' | 'bi-monthly'
  });

  const businessId = business?.id || user?.uid || 'default_business';
  const userId = user?.uid || 'anonymous';

  useEffect(() => {
    loadSubscriptionData();
  }, [businessId, userId]);

  const loadSubscriptionData = async () => {
    setLoading(true);
    try {
      const [subData, invData, cSubData] = await Promise.all([
        fetchMerchantSubscription(businessId, userId),
        fetchSubscriptionInvoices(businessId),
        fetchCustomerSubscriptions(businessId, userId)
      ]);

      setSubscription(subData);
      setInvoices(invData);
      setCustomerSubs(cSubData);

      // Load PayPal backend config
      try {
        const res = await fetch('/api/paypal/config');
        if (res.ok) {
          const cfg = await res.json();
          setPaypalConfig(prev => ({
            ...prev,
            clientId: cfg.clientId || 'sb',
            mode: cfg.mode || 'sandbox'
          }));
        }
      } catch (err) {
        console.warn("Could not load backend PayPal config:", err);
      }
    } catch (err) {
      console.error("Error loading subscription data:", err);
      toastError("Load Failed", "Could not load subscription details.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCheckout = (plan: SubscriptionPlan) => {
    if (subscription && subscription.planId === plan.id && subscription.status === 'active') {
      toastInfo("Current Plan", `You are already subscribed to ${plan.name}.`);
      return;
    }
    setSelectedPlanForCheckout(plan);
    setIsCheckoutOpen(true);
  };

  const handlePayPalSubscriptionSuccess = async (subscriptionId: string, payerData?: any) => {
    if (!selectedPlanForCheckout) return;

    try {
      const updated = await activatePayPalSubscription(businessId, userId, {
        planId: selectedPlanForCheckout.id,
        billingCycle,
        paypalSubscriptionId: subscriptionId,
        paypalPayerEmail: payerData?.payerEmail,
        paypalPayerId: payerData?.payerId,
        amount: billingCycle === 'yearly' ? selectedPlanForCheckout.yearlyPrice : selectedPlanForCheckout.monthlyPrice,
        currency: selectedPlanForCheckout.currency
      });

      setSubscription(updated);
      setIsCheckoutOpen(false);
      toastSuccess(
        "Subscription Activated!", 
        `Welcome to ${selectedPlanForCheckout.name}. PayPal Subscription ID: ${subscriptionId}`
      );
      // Refresh invoices
      const updatedInvoices = await fetchSubscriptionInvoices(businessId);
      setInvoices(updatedInvoices);
    } catch (err) {
      console.error("Activation error:", err);
      toastError("Activation Failed", "Could not record PayPal subscription update.");
    }
  };

  const handleToggleAutoRenew = async () => {
    if (!subscription) return;
    const current = subscription.autoRenew;
    try {
      const newStatus = await toggleSubscriptionAutoRenew(businessId, userId, current);
      setSubscription(prev => prev ? ({ ...prev, autoRenew: newStatus }) : null);
      toastSuccess(
        newStatus ? "Auto-Renew Enabled" : "Auto-Renew Paused",
        newStatus 
          ? "Your subscription will automatically renew via PayPal." 
          : "Auto-renew has been paused. Your access remains active until the end of the current period."
      );
    } catch (err) {
      toastError("Update Failed", "Could not change auto-renew setting.");
    }
  };

  const handleCancelSubscription = async () => {
    if (!subscription) return;
    setCancelling(true);
    try {
      // Call backend to notify PayPal
      const cancelRes = await authFetch('/api/paypal/cancel-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscriptionId: subscription.paypalSubscriptionId,
          reason: `${cancelReason}: ${cancelNotes}`
        })
      });
      const cancelData = await cancelRes.json().catch(() => ({}));
      // Don't mark the plan cancelled here if PayPal didn't confirm it, or the customer keeps being billed.
      if (!cancelRes.ok || cancelData?.success === false) {
        throw new Error(cancelData?.error || 'PayPal did not confirm the cancellation');
      }

      await cancelPayPalSubscription(
        businessId, 
        userId, 
        subscription.paypalSubscriptionId, 
        `${cancelReason}: ${cancelNotes}`
      );

      setSubscription(prev => prev ? ({ ...prev, status: 'cancelled', autoRenew: false }) : null);
      setIsCancelModalOpen(false);
      toastSuccess("Subscription Cancelled", "Your plan has been cancelled. Your access remains active until the end of your billing cycle.");
    } catch (err) {
      toastError("Cancellation Error", "Could not cancel subscription. Please try again.");
    } finally {
      setCancelling(false);
    }
  };

  const handleSimulateWebhook = async () => {
    setSimulatingWebhook(true);
    try {
      const res = await authFetch('/api/paypal/simulate-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: simulatedWebhookEvent,
          subscriptionId: subscription?.paypalSubscriptionId || 'I-SIM-98234'
        })
      });
      const data = await res.json();
      if (data.success) {
        setWebhookLog(prev => [data.event, ...prev]);
        toastSuccess("Webhook Triggered", `Simulated PayPal event: ${simulatedWebhookEvent}`);
        
        // If it was cancelled, update UI
        if (simulatedWebhookEvent === 'BILLING.SUBSCRIPTION.CANCELLED') {
          setSubscription(prev => prev ? ({ ...prev, status: 'cancelled', autoRenew: false }) : null);
        } else if (simulatedWebhookEvent === 'BILLING.SUBSCRIPTION.ACTIVATED') {
          setSubscription(prev => prev ? ({ ...prev, status: 'active', autoRenew: true }) : null);
        }
      }
    } catch (err) {
      toastError("Webhook Error", "Could not trigger webhook simulation.");
    } finally {
      setSimulatingWebhook(false);
    }
  };

  const handleAddCustomerSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustSub.customerName || !newCustSub.customerEmail) {
      toastError("Required Fields", "Please enter customer name and email.");
      return;
    }

    try {
      const created = await addCustomerSubscription(businessId, userId, {
        customerName: newCustSub.customerName,
        customerEmail: newCustSub.customerEmail,
        productId: 'prod_custom_' + Date.now(),
        productName: newCustSub.productName,
        amount: Number(newCustSub.amount),
        currency: 'MYR',
        frequency: newCustSub.frequency,
        status: 'active',
        paypalSubscriptionId: 'I-CUST-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
        nextRenewalDate: new Date(Date.now() + 30 * 86400000).toISOString()
      });

      setCustomerSubs(prev => [created, ...prev]);
      setIsAddCustomerSubOpen(false);
      toastSuccess("Customer Subscription Added", `Linked to PayPal subscription ${created.paypalSubscriptionId}`);
      setNewCustSub({
        customerName: '',
        customerEmail: '',
        productName: 'Signature Coffee Blend Box',
        amount: 55,
        frequency: 'monthly'
      });
    } catch (err) {
      toastError("Failed", "Could not create customer subscription.");
    }
  };

  const copyToClipboard = (text: string, label: string = 'Copied') => {
    navigator.clipboard.writeText(text);
    toastSuccess("Copied!", `${label} copied to clipboard.`);
  };

  const currentPlan = SUBSCRIPTION_PLANS.find(p => p.id === subscription?.planId) || SUBSCRIPTION_PLANS[0];

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-semibold border border-blue-200 dark:border-blue-900/50 mb-2">
            <Repeat className="w-3.5 h-3.5" />
            <span>PayPal Subscriptions Integration</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Billing & Subscriptions
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Manage your NEX business plan, automated PayPal recurring payments, invoices, and customer storefront subscriptions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadSubscriptionData}
            disabled={loading}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync with PayPal</span>
          </Button>
          <a
            href="https://www.paypal.com/billing/subscriptions"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>PayPal Dashboard</span>
          </a>
        </div>
      </div>

      {/* Active Subscription Status Banner */}
      {subscription && (
        <div className="bg-gradient-to-br from-indigo-950 via-zinc-900 to-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-xl border border-indigo-900/50 relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs uppercase font-bold tracking-widest px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Current Tier
                </span>
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                  subscription.status === 'active' 
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                    : subscription.status === 'cancelled'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-zinc-500/20 text-zinc-300 border border-zinc-500/40'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${
                    subscription.status === 'active' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`} />
                  <span className="capitalize">{subscription.status}</span>
                </span>
                {subscription.autoRenew ? (
                  <span className="text-xs text-zinc-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Auto-Renew via PayPal
                  </span>
                ) : (
                  <span className="text-xs text-amber-300/80 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Auto-Renew Paused
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-3">
                <h2 className="text-3xl font-extrabold tracking-tight text-white">
                  {subscription.planName}
                </h2>
                <div className="text-lg font-semibold text-indigo-300">
                  {subscription.currency} {subscription.amount}
                  <span className="text-xs text-zinc-400 font-normal">
                    /{subscription.billingCycle === 'yearly' ? 'year' : 'month'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-300 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400">PayPal Subscription ID:</span>
                  <code className="font-mono bg-white/10 px-2 py-0.5 rounded text-indigo-200">
                    {subscription.paypalSubscriptionId}
                  </code>
                  <button 
                    onClick={() => copyToClipboard(subscription.paypalSubscriptionId, 'Subscription ID')}
                    className="p-1 hover:text-white transition-colors" 
                    title="Copy ID"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                  <span>
                    {subscription.status === 'cancelled' ? 'Access expires:' : 'Renews on:'}{' '}
                    <strong>{new Date(subscription.nextBillingDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
                  </span>
                </div>

                {subscription.paypalPayerEmail && (
                  <div className="flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Payer: <strong>{subscription.paypalPayerEmail}</strong></span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-2 lg:pt-0">
              <Button
                onClick={() => {
                  setActiveTab('plans');
                  const nextPlan = SUBSCRIPTION_PLANS.find(p => p.id !== subscription.planId) || SUBSCRIPTION_PLANS[1];
                  handleOpenCheckout(nextPlan);
                }}
                className="bg-white hover:bg-zinc-100 text-zinc-900 text-xs font-semibold gap-1.5 shadow-md"
              >
                <Zap className="w-3.5 h-3.5 text-indigo-600 fill-indigo-600" />
                <span>Change Plan</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleToggleAutoRenew}
                className="text-white border-white/20 hover:bg-white/10 text-xs gap-1.5"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>{subscription.autoRenew ? 'Pause Auto-Renew' : 'Resume Auto-Renew'}</span>
              </Button>

              {subscription.status === 'active' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="text-zinc-400 hover:text-red-400 hover:bg-red-500/10 text-xs"
                >
                  Cancel Plan
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
        <button
          onClick={() => setActiveTab('plans')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'plans'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300'
          }`}
        >
          <Layers className="w-4 h-4" /> Subscription Plans
        </button>

        <button
          onClick={() => setActiveTab('invoices')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'invoices'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300'
          }`}
        >
          <FileText className="w-4 h-4" /> Invoices & Receipts ({invoices.length})
        </button>

        <button
          onClick={() => setActiveTab('customers')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'customers'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300'
          }`}
        >
          <Users className="w-4 h-4" /> Storefront Customer Subscriptions ({customerSubs.length})
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'settings'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-semibold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300'
          }`}
        >
          <Sliders className="w-4 h-4" /> PayPal API & Webhooks
        </button>
      </div>

      {/* TAB 1: SUBSCRIPTION PLANS MATRIX */}
      {activeTab === 'plans' && (
        <div className="space-y-8">
          {/* Billing Cycle Switcher */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
              <button
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
                  billingCycle === 'monthly'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                }`}
              >
                Monthly Billing
              </button>
              <button
                onClick={() => setBillingCycle('yearly')}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                  billingCycle === 'yearly'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                }`}
              >
                <span>Annual Billing</span>
                <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded-full">
                  Save 20%
                </span>
              </button>
            </div>
          </div>

          {/* Pricing Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isCurrent = subscription?.planId === plan.id;
              const price = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
              const monthlyEquivalent = billingCycle === 'yearly' ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;

              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all relative ${
                    plan.popular
                      ? 'bg-white dark:bg-zinc-900 border-2 border-indigo-600 shadow-xl dark:shadow-indigo-950/20'
                      : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm hover:shadow-md'
                  }`}
                >
                  {plan.popular && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <span className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[11px] font-bold px-3 py-1 rounded-full shadow uppercase tracking-wider flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Most Popular
                      </span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xl font-bold text-zinc-900 dark:text-white">
                        {plan.name}
                      </h3>
                      {isCurrent && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Current Plan
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 min-h-[36px]">
                      {plan.tagline}
                    </p>

                    <div className="mt-6 mb-6">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl sm:text-4xl font-extrabold text-zinc-900 dark:text-white">
                          {plan.currency} {monthlyEquivalent}
                        </span>
                        <span className="text-xs text-zinc-500">/ month</span>
                      </div>
                      {billingCycle === 'yearly' && (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1">
                          Billed {plan.currency} {price} annually (2 months free)
                        </p>
                      )}
                      <p className="text-[11px] text-zinc-400 mt-1">
                        PayPal Plan ID: <code className="text-zinc-600 dark:text-zinc-300">{billingCycle === 'yearly' ? plan.paypalPlanIdYearly : plan.paypalPlanIdMonthly}</code>
                      </p>
                    </div>

                    <div className="border-t border-zinc-100 dark:border-zinc-800 pt-6 space-y-3">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white uppercase tracking-wider">
                        Included Capabilities
                      </p>
                      <ul className="space-y-2.5">
                        {plan.features.map((feat, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                            <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-8 pt-6 border-t border-zinc-100 dark:border-zinc-800">
                    {isCurrent ? (
                      <Button
                        disabled
                        className="w-full bg-zinc-100 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed text-xs font-semibold"
                      >
                        Active Plan
                      </Button>
                    ) : (
                      <Button
                        onClick={() => handleOpenCheckout(plan)}
                        className={`w-full text-xs font-semibold gap-1.5 shadow-sm ${
                          plan.popular
                            ? 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white'
                            : 'bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Subscribe with PayPal</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Guarantee / Security badge */}
          <div className="bg-zinc-50 dark:bg-zinc-800/40 rounded-xl p-5 border border-zinc-200 dark:border-zinc-700 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 dark:bg-blue-950 rounded-lg text-blue-600 dark:text-blue-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                  Safe & Frictionless PayPal Subscriptions
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Encrypted billing via PayPal Vault. Upgrade, pause, or cancel at any moment with 1 click.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-500">
              <span>💳 Visa / Mastercard</span>
              <span>•</span>
              <span>🅿️ PayPal Balance</span>
              <span>•</span>
              <span>🔄 Automatic Renewal</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INVOICES & RECEIPTS */}
      {activeTab === 'invoices' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-sm">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" /> Billing History & Invoices
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Itemized receipts and transaction proofs for all PayPal subscription payments.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(invoices, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `nex-invoices-${Date.now()}.json`;
                    a.click();
                    toastSuccess("Exported", "Downloaded invoices statement.");
                  }}
                  className="text-xs gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Export All
                </Button>
              </div>
            </div>

            {invoices.length === 0 ? (
              <div className="text-center py-16 px-4">
                <FileText className="w-10 h-10 text-zinc-300 mx-auto mb-2" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No invoices yet</h3>
                <p className="text-xs text-zinc-500 mt-1">Invoices will automatically generate when your PayPal subscription renews.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 uppercase font-medium border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-6 py-3">Invoice Number</th>
                      <th className="px-6 py-3">Plan / Description</th>
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3">Amount</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">PayPal Transaction ID</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="px-6 py-4 font-mono font-bold text-zinc-900 dark:text-white">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-semibold text-zinc-900 dark:text-white">{inv.planName}</div>
                          <div className="text-[11px] text-zinc-500 capitalize">{inv.billingCycle} billing</div>
                        </td>
                        <td className="px-6 py-4 text-zinc-500">
                          {new Date(inv.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </td>
                        <td className="px-6 py-4 font-bold text-zinc-900 dark:text-white">
                          {inv.currency} {inv.amount}
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Paid
                          </span>
                        </td>
                        <td className="px-6 py-4 font-mono text-[11px] text-zinc-500">
                          {inv.paypalTransactionId}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedInvoice(inv)}
                            className="text-xs gap-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-700"
                          >
                            <Printer className="w-3.5 h-3.5" /> View Receipt
                          </Button>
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

      {/* TAB 3: CUSTOMER STOREFRONT SUBSCRIPTIONS */}
      {activeTab === 'customers' && (
        <div className="space-y-6">
          {/* MRR & Active subscribers summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-zinc-900 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-medium text-zinc-500">Customer MRR (Recurring)</p>
                  <h3 className="text-2xl font-bold text-zinc-900 dark:text-white mt-1">
                    RM {customerSubs.reduce((sum, s) => sum + (s.amount || 0), 0).toLocaleString()}
                  </h3>
                </div>
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 rounded-lg">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <p className="text-[11px] text-emerald-600 font-medium mt-2">
                Predictable monthly recurring revenue
              </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-medium text-zinc-500">Active Subscribers</p>
                  <h3 className="text-2xl font-bold text-zinc-900 dark:text-white mt-1">
                    {customerSubs.filter(s => s.status === 'active').length}
                  </h3>
                </div>
                <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 rounded-lg">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <p className="text-[11px] text-indigo-600 font-medium mt-2">
                Subscribed via Storefront PayPal Subscriptions
              </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-500">Customer Subscriptions</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                  Offer weekly or monthly recurring product boxes and club memberships on your storefront.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setIsAddCustomerSubOpen(true)}
                className="mt-3 text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white w-full"
              >
                <Repeat className="w-3.5 h-3.5" /> + New Recurring Subscriber
              </Button>
            </div>
          </div>

          {/* Subscribers Table */}
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-sm">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" /> Storefront Active Subscribers
                </h2>
                <p className="text-xs text-zinc-500">
                  Customers who have recurring automated subscriptions to your products.
                </p>
              </div>
            </div>

            {customerSubs.length === 0 ? (
              <div className="text-center py-16 px-4">
                <Repeat className="w-10 h-10 text-zinc-300 mx-auto mb-2" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">No customer subscriptions yet</h3>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1 mb-4">
                  When customers choose "Subscribe & Save" on your storefront, their recurring PayPal agreements appear here.
                </p>
                <Button
                  size="sm"
                  onClick={() => setIsAddCustomerSubOpen(true)}
                  className="text-xs gap-1.5"
                >
                  Create Demo Customer Subscription
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 uppercase font-medium border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-6 py-3">Product / Box</th>
                      <th className="px-6 py-3">Billing Cadence</th>
                      <th className="px-6 py-3">Amount</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">PayPal Subscription ID</th>
                      <th className="px-6 py-3">Next Renewal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {customerSubs.map((sub) => (
                      <tr key={sub.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-semibold text-zinc-900 dark:text-white">{sub.customerName}</div>
                          <div className="text-[11px] text-zinc-500">{sub.customerEmail}</div>
                        </td>
                        <td className="px-6 py-4 font-medium text-zinc-900 dark:text-white">
                          {sub.productName}
                        </td>
                        <td className="px-6 py-4 capitalize text-zinc-600 dark:text-zinc-300">
                          {sub.frequency}
                        </td>
                        <td className="px-6 py-4 font-bold text-zinc-900 dark:text-white">
                          {sub.currency} {sub.amount}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            sub.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-zinc-100 text-zinc-700'
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span className="capitalize">{sub.status}</span>
                          </span>
                        </td>
                        <td className="px-6 py-4 font-mono text-[11px] text-zinc-500">
                          {sub.paypalSubscriptionId}
                        </td>
                        <td className="px-6 py-4 text-zinc-500">
                          {new Date(sub.nextRenewalDate).toLocaleDateString()}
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

      {/* TAB 4: PAYPAL API & WEBHOOKS */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm space-y-6">
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" /> PayPal Subscriptions API Configuration
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Configure your PayPal REST API credentials and Webhooks for automated subscription lifecycle events.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  PayPal Environment Mode
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPaypalConfig({ ...paypalConfig, mode: 'sandbox' })}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg border transition-all ${
                      paypalConfig.mode === 'sandbox'
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                        : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    Sandbox (Testing)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaypalConfig({ ...paypalConfig, mode: 'live' })}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg border transition-all ${
                      paypalConfig.mode === 'live'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                        : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    Live (Production)
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  PayPal Client ID
                </label>
                <Input
                  value={paypalConfig.clientId}
                  onChange={(e) => setPaypalConfig({ ...paypalConfig, clientId: e.target.value })}
                  placeholder="e.g. A21AAK... or sb for sandbox"
                  className="text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
                PayPal Webhook URL Endpoint
              </label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={paypalConfig.webhookUrl}
                  className="text-xs font-mono bg-zinc-50 dark:bg-zinc-800"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyToClipboard(paypalConfig.webhookUrl, 'Webhook URL')}
                  className="text-xs shrink-0 gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy URL
                </Button>
              </div>
              <p className="text-[11px] text-zinc-400">
                Register this endpoint in your PayPal Developer Dashboard under <strong>Webhooks</strong>. Subscribe to <code className="text-zinc-600 dark:text-zinc-300">BILLING.SUBSCRIPTION.*</code> and <code className="text-zinc-600 dark:text-zinc-300">PAYMENT.SALE.*</code>.
              </p>
            </div>
          </div>

          {/* Webhook Testing Simulator */}
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" /> PayPal Webhook Simulator & Event Tester
              </h3>
              <p className="text-xs text-zinc-500">
                Test how the application handles asynchronous PayPal recurring payment events in real time.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <select
                value={simulatedWebhookEvent}
                onChange={(e: any) => setSimulatedWebhookEvent(e.target.value)}
                className="w-full sm:w-auto text-xs px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white"
              >
                <option value="PAYMENT.SALE.COMPLETED">PAYMENT.SALE.COMPLETED (Recurring Payment)</option>
                <option value="BILLING.SUBSCRIPTION.ACTIVATED">BILLING.SUBSCRIPTION.ACTIVATED (Activated)</option>
                <option value="BILLING.SUBSCRIPTION.CANCELLED">BILLING.SUBSCRIPTION.CANCELLED (Cancelled)</option>
              </select>

              <Button
                size="sm"
                onClick={handleSimulateWebhook}
                disabled={simulatingWebhook}
                className="w-full sm:w-auto text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
              >
                {simulatingWebhook ? 'Dispatching...' : 'Dispatch Webhook Event'}
              </Button>
            </div>

            {webhookLog.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Recent Webhook Logs ({webhookLog.length})
                </p>
                <div className="bg-zinc-900 text-emerald-400 p-4 rounded-xl font-mono text-[11px] max-h-48 overflow-y-auto space-y-2">
                  {webhookLog.map((log, i) => (
                    <div key={i} className="border-b border-zinc-800 pb-2">
                      <span className="text-zinc-400">[{new Date(log.create_time).toLocaleTimeString()}]</span>{' '}
                      <span className="text-yellow-300 font-bold">{log.event_type}</span>: Subscription{' '}
                      <span className="text-white">{log.resource?.id}</span> — Status: {log.resource?.status}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHECKOUT MODAL WITH PAYPAL BUTTON */}
      {isCheckoutOpen && selectedPlanForCheckout && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-lg w-full border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 sm:p-8 relative">
            <button
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
                <Repeat className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-900 dark:text-white">
                Subscribe to {selectedPlanForCheckout.name}
              </h2>
              <p className="text-xs text-zinc-500 mt-1">
                Automated monthly billing via official PayPal Subscriptions.
              </p>
            </div>

            {/* Price breakdown */}
            <div className="bg-zinc-50 dark:bg-zinc-800/40 rounded-2xl p-4 border border-zinc-200 dark:border-zinc-700 mb-6 space-y-2">
              <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span>Selected Plan</span>
                <span className="font-semibold text-zinc-900 dark:text-white">{selectedPlanForCheckout.name}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span>Billing Frequency</span>
                <span className="capitalize font-semibold text-zinc-900 dark:text-white">{billingCycle}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span>PayPal Plan Reference</span>
                <code className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                  {billingCycle === 'yearly' ? selectedPlanForCheckout.paypalPlanIdYearly : selectedPlanForCheckout.paypalPlanIdMonthly}
                </code>
              </div>
              <div className="border-t border-zinc-200 dark:border-zinc-700 pt-2 flex justify-between text-sm font-bold text-zinc-900 dark:text-white">
                <span>Total Due Today</span>
                <span>
                  {selectedPlanForCheckout.currency}{' '}
                  {billingCycle === 'yearly' ? selectedPlanForCheckout.yearlyPrice : selectedPlanForCheckout.monthlyPrice}
                </span>
              </div>
            </div>

            {/* Real Interactive PayPal Subscriptions Button */}
            <div className="space-y-4">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 text-center">
                Authorize Recurring Subscription with PayPal
              </p>

              <PayPalSubscriptionButton
                planId={selectedPlanForCheckout.id}
                payPalPlanId={billingCycle === 'yearly' ? selectedPlanForCheckout.paypalPlanIdYearly : selectedPlanForCheckout.paypalPlanIdMonthly}
                planName={selectedPlanForCheckout.name}
                amount={billingCycle === 'yearly' ? selectedPlanForCheckout.yearlyPrice : selectedPlanForCheckout.monthlyPrice}
                currency={selectedPlanForCheckout.currency}
                billingCycle={billingCycle}
                clientId={paypalConfig.clientId}
                onSuccess={handlePayPalSubscriptionSuccess}
                onError={(err) => toastError("PayPal Checkout", "Encountered an issue with PayPal button.")}
                onCancel={() => toastInfo("Cancelled", "PayPal subscription checkout was dismissed.")}
              />
            </div>

            <p className="text-[11px] text-center text-zinc-400 mt-4">
              You can cancel or switch plans anytime in your NEX settings or directly inside your PayPal Account.
            </p>
          </div>
        </div>
      )}

      {/* INVOICE DETAIL MODAL */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-md w-full border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 relative">
            <button
              onClick={() => setSelectedInvoice(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 mb-4">
              <div>
                <h3 className="font-bold text-zinc-900 dark:text-white">Receipt / Tax Invoice</h3>
                <p className="text-xs text-zinc-500 font-mono">{selectedInvoice.invoiceNumber}</p>
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Paid via PayPal
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Service:</span>
                <span className="font-medium text-zinc-900 dark:text-white">NEX AI OS — {selectedInvoice.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Billing Period:</span>
                <span className="text-zinc-700 dark:text-zinc-300">
                  {new Date(selectedInvoice.periodStart).toLocaleDateString()} – {new Date(selectedInvoice.periodEnd).toLocaleDateString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">PayPal Transaction ID:</span>
                <code className="font-mono text-zinc-700 dark:text-zinc-300">{selectedInvoice.paypalTransactionId}</code>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Payer Account:</span>
                <span className="text-zinc-700 dark:text-zinc-300">{selectedInvoice.payerEmail || 'merchant@paypal.com'}</span>
              </div>
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 flex justify-between text-sm font-bold text-zinc-900 dark:text-white">
                <span>Amount Paid:</span>
                <span>{selectedInvoice.currency} {selectedInvoice.amount}</span>
              </div>
            </div>

            <div className="mt-6 flex gap-2">
              <Button
                onClick={() => window.print()}
                className="w-full text-xs gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-white"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL SUBSCRIPTION CONFIRMATION MODAL */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 sm:p-7 relative">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-zinc-900 dark:text-white text-center">
              Cancel Subscription?
            </h3>
            <p className="text-xs text-zinc-500 text-center mt-1 mb-5">
              Your plan will remain active until the end of your billing cycle ({new Date(subscription?.nextBillingDate || Date.now()).toLocaleDateString()}), after which recurring billing will stop.
            </p>

            <div className="space-y-3 mb-6">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
                Reason for cancellation (optional):
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full text-xs p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800"
              >
                <option value="Found a different platform">Found a different platform</option>
                <option value="Too expensive / cutting budget">Too expensive / cutting budget</option>
                <option value="Temporary pause in business operations">Temporary pause in business operations</option>
                <option value="Missing features I need">Missing features I need</option>
                <option value="Other">Other reason</option>
              </select>

              <Input
                value={cancelNotes}
                onChange={(e) => setCancelNotes(e.target.value)}
                placeholder="Additional feedback for Anas & the NEX team..."
                className="text-xs"
              />
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                onClick={() => setIsCancelModalOpen(false)}
                className="w-full text-xs"
              >
                Keep Subscription
              </Button>
              <Button
                variant="destructive"
                onClick={handleCancelSubscription}
                disabled={cancelling}
                className="w-full text-xs"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* NEW STOREFRONT CUSTOMER SUB MODAL */}
      {isAddCustomerSubOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-md w-full border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 relative">
            <button
              onClick={() => setIsAddCustomerSubOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="font-bold text-zinc-900 dark:text-white mb-1">
              Add Storefront Customer Subscription
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Record a recurring subscriber for your products.
            </p>

            <form onSubmit={handleAddCustomerSub} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Customer Name
                </label>
                <Input
                  required
                  value={newCustSub.customerName}
                  onChange={(e) => setNewCustSub({ ...newCustSub, customerName: e.target.value })}
                  placeholder="e.g. Sarah Jenkins"
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Customer Email
                </label>
                <Input
                  required
                  type="email"
                  value={newCustSub.customerEmail}
                  onChange={(e) => setNewCustSub({ ...newCustSub, customerEmail: e.target.value })}
                  placeholder="sarah@example.com"
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Product / Subscription Box
                </label>
                <Input
                  required
                  value={newCustSub.productName}
                  onChange={(e) => setNewCustSub({ ...newCustSub, productName: e.target.value })}
                  placeholder="e.g. Monthly Coffee Beans 250g"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Amount (RM)
                  </label>
                  <Input
                    required
                    type="number"
                    value={newCustSub.amount}
                    onChange={(e) => setNewCustSub({ ...newCustSub, amount: Number(e.target.value) })}
                    className="text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Frequency
                  </label>
                  <select
                    value={newCustSub.frequency}
                    onChange={(e: any) => setNewCustSub({ ...newCustSub, frequency: e.target.value })}
                    className="w-full text-xs p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="bi-monthly">Every 2 Months</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddCustomerSubOpen(false)}
                  className="w-full text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="w-full text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  Save Subscription
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
