import { db, logPlatformEvent } from './firestore';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp 
} from 'firebase/firestore';

export interface SubscriptionPlan {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number; // 20% discount
  currency: string;
  popular?: boolean;
  features: string[];
  paypalPlanIdMonthly: string;
  paypalPlanIdYearly: string;
  limits: {
    agents: number | 'Unlimited';
    products: number | 'Unlimited';
    monthlyOrders: number | 'Unlimited';
    customDomain: boolean;
    priorityPayouts: boolean;
  };
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter Plan',
    tagline: 'Ideal for solo entrepreneurs and launching boutique storefronts.',
    monthlyPrice: 39,
    yearlyPrice: 375, // ~20% off
    currency: 'MYR',
    features: [
      '1 Autonomous Sales AI Agent',
      '1 Storefront with Standard Theme',
      'Up to 500 orders / month',
      'Standard Payout Processing',
      'Community & Docs Support',
      'NEX Core Guardrails & DLP'
    ],
    paypalPlanIdMonthly: 'P-STARTER-MYR-M',
    paypalPlanIdYearly: 'P-STARTER-MYR-Y',
    limits: {
      agents: 1,
      products: 50,
      monthlyOrders: 500,
      customDomain: false,
      priorityPayouts: false,
    }
  },
  {
    id: 'growth',
    name: 'Growth Pro',
    tagline: 'For expanding businesses requiring full workforce automation & high velocity.',
    monthlyPrice: 99,
    yearlyPrice: 950, // ~20% off
    currency: 'MYR',
    popular: true,
    features: [
      '4 Autonomous AI Agents (Sales, Support, Marketing, Analyst)',
      'Unlimited Products & Categories',
      'Unlimited Orders & Customer Profiles',
      'Custom Domain Support',
      'Automated Customer Subscriptions & Recurring Orders',
      'Priority PayPal & DuitNow Payout Acceleration',
      'Real-Time Security Auditing & PII Masking'
    ],
    paypalPlanIdMonthly: 'P-GROWTH-MYR-M',
    paypalPlanIdYearly: 'P-GROWTH-MYR-Y',
    limits: {
      agents: 4,
      products: 'Unlimited',
      monthlyOrders: 'Unlimited',
      customDomain: true,
      priorityPayouts: true,
    }
  },
  {
    id: 'enterprise',
    name: 'Enterprise Scale',
    tagline: 'Bespoke infrastructure, dedicated AI fine-tuning, and priority founder SLA.',
    monthlyPrice: 299,
    yearlyPrice: 2870, // ~20% off
    currency: 'MYR',
    features: [
      'Unlimited Autonomous Agents & Custom Prompts',
      'Multi-Storefront Management Under 1 Account',
      'Custom Fine-Tuned LLM Models',
      'Dedicated Founder & VIP Technical Support',
      '99.9% Ingress & Order Uptime SLA',
      'Automated Multi-Currency Accounting & Tax Summaries',
      'Custom Webhook Integrations & API Access'
    ],
    paypalPlanIdMonthly: 'P-ENTERPRISE-MYR-M',
    paypalPlanIdYearly: 'P-ENTERPRISE-MYR-Y',
    limits: {
      agents: 'Unlimited',
      products: 'Unlimited',
      monthlyOrders: 'Unlimited',
      customDomain: true,
      priorityPayouts: true,
    }
  }
];

export interface MerchantSubscription {
  id: string;
  businessId: string;
  userId: string;
  planId: 'starter' | 'growth' | 'enterprise';
  planName: string;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: string;
  status: 'active' | 'pending' | 'cancelled' | 'suspended' | 'trialing';
  paypalSubscriptionId: string;
  paypalPlanId: string;
  paypalPayerEmail?: string;
  paypalPayerId?: string;
  startDate: string;
  nextBillingDate: string;
  lastPaymentDate?: string;
  autoRenew: boolean;
  cancelledAt?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionInvoice {
  id: string;
  businessId: string;
  userId: string;
  invoiceNumber: string;
  planName: string;
  amount: number;
  currency: string;
  billingCycle: 'monthly' | 'yearly';
  paypalTransactionId: string;
  paypalSubscriptionId: string;
  payerEmail?: string;
  status: 'paid' | 'pending' | 'refunded';
  date: string;
  periodStart: string;
  periodEnd: string;
}

export interface CustomerStoreSubscription {
  id: string;
  businessId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  productId: string;
  productName: string;
  amount: number;
  currency: string;
  frequency: 'weekly' | 'monthly' | 'bi-monthly';
  status: 'active' | 'paused' | 'cancelled';
  paypalSubscriptionId: string;
  createdAt: string;
  nextRenewalDate: string;
}

// Global script loader cache for PayPal SDK
let payPalScriptPromise: Promise<any> | null = null;

export function loadPayPalScript(clientId: string = 'sb', currency: string = 'MYR'): Promise<any> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  
  // If already loaded and matches window.paypal
  if ((window as any).paypal) {
    return Promise.resolve((window as any).paypal);
  }

  if (payPalScriptPromise) {
    return payPalScriptPromise;
  }

  payPalScriptPromise = new Promise((resolve, reject) => {
    // Check if script element already exists in DOM
    const existingScript = document.getElementById('paypal-sdk-script');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve((window as any).paypal));
      existingScript.addEventListener('error', (e) => reject(e));
      return;
    }

    const script = document.createElement('script');
    script.id = 'paypal-sdk-script';
    // vault=true and intent=subscription are critical for PayPal Subscriptions SDK
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&vault=true&intent=subscription&currency=${encodeURIComponent(currency)}`;
    script.async = true;
    script.onload = () => {
      resolve((window as any).paypal);
    };
    script.onerror = (err) => {
      console.warn("Could not load PayPal SDK script:", err);
      // Fallback: resolve gracefully so UI fallback triggers
      resolve((window as any).paypal || null);
    };
    document.body.appendChild(script);
  });

  return payPalScriptPromise;
}

/**
 * Fetch or initialize merchant's active platform subscription
 */
export async function fetchMerchantSubscription(businessId: string, userId: string): Promise<MerchantSubscription> {
  try {
    // 1. First check if business document contains subscription
    const bizRef = doc(db, 'businesses', businessId);
    const bizSnap = await getDoc(bizRef);

    if (bizSnap.exists() && bizSnap.data().subscription) {
      const subData = bizSnap.data().subscription;
      return {
        id: subData.id || `sub_${businessId}`,
        businessId,
        userId,
        planId: subData.planId || 'starter',
        planName: subData.planName || 'Starter Plan',
        billingCycle: subData.billingCycle || 'monthly',
        amount: subData.amount ?? 39,
        currency: subData.currency || 'MYR',
        status: subData.status || 'active',
        paypalSubscriptionId: subData.paypalSubscriptionId || 'I-STARTER-DEFAULT',
        paypalPlanId: subData.paypalPlanId || 'P-STARTER-MYR-M',
        paypalPayerEmail: subData.paypalPayerEmail || '',
        paypalPayerId: subData.paypalPayerId || '',
        startDate: subData.startDate || new Date().toISOString(),
        nextBillingDate: subData.nextBillingDate || getFutureDate(30),
        lastPaymentDate: subData.lastPaymentDate || new Date().toISOString(),
        autoRenew: subData.autoRenew !== false,
        cancelledAt: subData.cancelledAt,
        cancellationReason: subData.cancellationReason,
        createdAt: subData.createdAt || new Date().toISOString(),
        updatedAt: subData.updatedAt || new Date().toISOString()
      };
    }

    // 2. Check standalone 'subscriptions' collection
    const q = query(
      collection(db, 'subscriptions'),
      where('businessId', '==', businessId),
      limit(1)
    );
    const snap = await getDocs(q);

    if (!snap.empty) {
      const docData = snap.docs[0].data();
      return {
        id: snap.docs[0].id,
        businessId,
        userId,
        ...docData
      } as MerchantSubscription;
    }

    // 3. Fallback default Starter subscription
    const defaultSub: MerchantSubscription = {
      id: `sub_${businessId}`,
      businessId,
      userId,
      planId: 'starter',
      planName: 'Starter Plan',
      billingCycle: 'monthly',
      amount: 39,
      currency: 'MYR',
      status: 'active',
      paypalSubscriptionId: 'I-STARTER-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
      paypalPlanId: 'P-STARTER-MYR-M',
      paypalPayerEmail: 'merchant@nex.local',
      startDate: new Date().toISOString(),
      nextBillingDate: getFutureDate(30),
      lastPaymentDate: new Date().toISOString(),
      autoRenew: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    return defaultSub;
  } catch (err) {
    console.warn("Failed to fetch merchant subscription from Firestore:", err);
    return {
      id: `sub_${businessId}`,
      businessId,
      userId,
      planId: 'starter',
      planName: 'Starter Plan',
      billingCycle: 'monthly',
      amount: 39,
      currency: 'MYR',
      status: 'active',
      paypalSubscriptionId: 'I-STARTER-LOCAL',
      paypalPlanId: 'P-STARTER-MYR-M',
      startDate: new Date().toISOString(),
      nextBillingDate: getFutureDate(30),
      autoRenew: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }
}

/**
 * Activate or update a subscription with PayPal approval details
 */
export async function activatePayPalSubscription(
  businessId: string,
  userId: string,
  details: {
    planId: 'starter' | 'growth' | 'enterprise';
    billingCycle: 'monthly' | 'yearly';
    paypalSubscriptionId: string;
    paypalPayerEmail?: string;
    paypalPayerId?: string;
    amount?: number;
    currency?: string;
  }
): Promise<MerchantSubscription> {
  const plan = SUBSCRIPTION_PLANS.find(p => p.id === details.planId) || SUBSCRIPTION_PLANS[0];
  const amount = details.amount ?? (details.billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice);
  const currency = details.currency || plan.currency;
  const paypalPlanId = details.billingCycle === 'yearly' ? plan.paypalPlanIdYearly : plan.paypalPlanIdMonthly;
  const now = new Date().toISOString();
  const nextDate = getFutureDate(details.billingCycle === 'yearly' ? 365 : 30);

  const updatedSub: MerchantSubscription = {
    id: `sub_${businessId}`,
    businessId,
    userId,
    planId: plan.id,
    planName: plan.name,
    billingCycle: details.billingCycle,
    amount,
    currency,
    status: 'active',
    paypalSubscriptionId: details.paypalSubscriptionId,
    paypalPlanId,
    paypalPayerEmail: details.paypalPayerEmail || '',
    paypalPayerId: details.paypalPayerId || '',
    startDate: now,
    nextBillingDate: nextDate,
    lastPaymentDate: now,
    autoRenew: true,
    createdAt: now,
    updatedAt: now
  };

  try {
    // Update business doc
    const bizRef = doc(db, 'businesses', businessId);
    await updateDoc(bizRef, {
      subscription: updatedSub,
      updatedAt: serverTimestamp()
    });

    // Write to standalone subscriptions collection
    await setDoc(doc(db, 'subscriptions', `sub_${businessId}`), {
      ...updatedSub,
      updatedAt: serverTimestamp()
    });

    // Record invoice
    await addDoc(collection(db, 'subscriptions', `sub_${businessId}`, 'invoices'), {
      invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
      planName: plan.name,
      amount,
      currency,
      billingCycle: details.billingCycle,
      paypalTransactionId: details.paypalSubscriptionId + '-TX01',
      paypalSubscriptionId: details.paypalSubscriptionId,
      payerEmail: details.paypalPayerEmail || '',
      status: 'paid',
      date: now,
      periodStart: now,
      periodEnd: nextDate
    });

    // Log platform event
    await logPlatformEvent(
      'Subscription Update',
      `Merchant upgraded to ${plan.name} (${details.billingCycle}) via PayPal (${details.paypalSubscriptionId})`,
      userId,
      {
        businessId,
        planId: plan.id,
        paypalSubscriptionId: details.paypalSubscriptionId,
        amount,
        currency
      }
    );
  } catch (err) {
    console.warn("Could not persist subscription to Firestore, keeping local state:", err);
  }

  return updatedSub;
}

/**
 * Cancel a PayPal Subscription
 */
export async function cancelPayPalSubscription(
  businessId: string,
  userId: string,
  subscriptionId: string,
  reason: string = 'User requested cancellation'
): Promise<void> {
  const now = new Date().toISOString();

  try {
    const bizRef = doc(db, 'businesses', businessId);
    await updateDoc(bizRef, {
      'subscription.status': 'cancelled',
      'subscription.autoRenew': false,
      'subscription.cancelledAt': now,
      'subscription.cancellationReason': reason,
      'subscription.updatedAt': now
    });

    await updateDoc(doc(db, 'subscriptions', `sub_${businessId}`), {
      status: 'cancelled',
      autoRenew: false,
      cancelledAt: now,
      cancellationReason: reason,
      updatedAt: serverTimestamp()
    });

    await logPlatformEvent(
      'Subscription Update',
      `Merchant cancelled PayPal subscription (${subscriptionId}): ${reason}`,
      userId,
      { businessId, subscriptionId, reason }
    );
  } catch (err) {
    console.warn("Error updating cancelled status in Firestore:", err);
  }
}

/**
 * Toggle autoRenew (Pause / Resume)
 */
export async function toggleSubscriptionAutoRenew(
  businessId: string,
  userId: string,
  currentAutoRenew: boolean
): Promise<boolean> {
  const newStatus = !currentAutoRenew;
  try {
    const bizRef = doc(db, 'businesses', businessId);
    await updateDoc(bizRef, {
      'subscription.autoRenew': newStatus,
      'subscription.updatedAt': new Date().toISOString()
    });

    await updateDoc(doc(db, 'subscriptions', `sub_${businessId}`), {
      autoRenew: newStatus,
      updatedAt: serverTimestamp()
    });

    await logPlatformEvent(
      'Subscription Update',
      `Merchant ${newStatus ? 'resumed' : 'paused'} auto-renew for PayPal subscription`,
      userId,
      { businessId, autoRenew: newStatus }
    );
  } catch (err) {
    console.warn("Error toggling auto renew:", err);
  }

  return newStatus;
}

/**
 * Fetch billing invoices for a business
 */
export async function fetchSubscriptionInvoices(businessId: string): Promise<SubscriptionInvoice[]> {
  try {
    const snap = await getDocs(
      collection(db, 'subscriptions', `sub_${businessId}`, 'invoices')
    );

    if (!snap.empty) {
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as SubscriptionInvoice));
    }
  } catch (err) {
    console.warn("Could not fetch invoices from Firestore:", err);
  }

  // Fallback initial invoice list
  return [
    {
      id: 'inv_init_01',
      businessId,
      userId: 'system',
      invoiceNumber: 'INV-784912',
      planName: 'Starter Plan',
      amount: 39,
      currency: 'MYR',
      billingCycle: 'monthly',
      paypalTransactionId: 'PAYPAL-TX-84912',
      paypalSubscriptionId: 'I-STARTER-DEFAULT',
      payerEmail: 'merchant@paypal.com',
      status: 'paid',
      date: new Date(Date.now() - 15 * 86400000).toISOString(),
      periodStart: new Date(Date.now() - 15 * 86400000).toISOString(),
      periodEnd: new Date(Date.now() + 15 * 86400000).toISOString()
    }
  ];
}

/**
 * Fetch customer subscriptions on the merchant's storefront
 */
export async function fetchCustomerSubscriptions(businessId: string, userId: string): Promise<CustomerStoreSubscription[]> {
  try {
    // Filtering by userId too is required by the Firestore rules, which only let a store's
    // owner read its customer subscriptions.
    const q = query(
      collection(db, 'customer_subscriptions'),
      where('businessId', '==', businessId),
      where('userId', '==', userId)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as CustomerStoreSubscription));
    }
  } catch (err) {
    console.warn("Could not fetch customer subscriptions:", err);
  }

  return [];
}

/**
 * Add a storefront customer recurring subscription
 */
export async function addCustomerSubscription(
  businessId: string,
  userId: string,
  data: Omit<CustomerStoreSubscription, 'id' | 'businessId' | 'userId' | 'createdAt'>
): Promise<CustomerStoreSubscription> {
  const newSub: CustomerStoreSubscription = {
    id: 'csub_' + Date.now(),
    businessId,
    userId,
    ...data,
    createdAt: new Date().toISOString()
  };

  try {
    const docRef = await addDoc(collection(db, 'customer_subscriptions'), {
      ...newSub,
      createdAt: serverTimestamp()
    });
    newSub.id = docRef.id;
  } catch (err) {
    console.warn("Could not persist customer subscription:", err);
  }

  return newSub;
}

function getFutureDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}
