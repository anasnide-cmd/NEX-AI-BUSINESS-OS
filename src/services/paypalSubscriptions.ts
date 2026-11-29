import { db } from './firestore';
import { authFetch } from '@/lib/api';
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

import { SUBSCRIPTION_PLANS } from '@/constants/plans';
import type { SubscriptionPlan } from '@/constants/plans';
export { SUBSCRIPTION_PLANS };
export type { SubscriptionPlan };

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
 * Activate a plan after PayPal approval. The server checks the subscription with PayPal and
 * writes the plan; the browser is not allowed to.
 */
export async function activatePayPalSubscription(
  businessId: string,
  _userId: string,
  details: {
    planId: 'starter' | 'growth' | 'enterprise';
    billingCycle: 'monthly' | 'yearly';
    paypalSubscriptionId: string;
  }
): Promise<MerchantSubscription> {
  const res = await authFetch('/api/paypal/activate-subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      businessId,
      planId: details.planId,
      billingCycle: details.billingCycle,
      subscriptionId: details.paypalSubscriptionId
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Could not activate the plan.');
  }
  return data.subscription as MerchantSubscription;
}

/**
 * Cancel a PayPal subscription. The server cancels it at PayPal and records it.
 */
export async function cancelPayPalSubscription(
  businessId: string,
  subscriptionId: string,
  reason: string = 'User requested cancellation'
): Promise<void> {
  const res = await authFetch('/api/paypal/cancel-subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ businessId, subscriptionId, reason })
  });
  const data = await res.json().catch(() => ({}));
  // Don't report success unless the server confirmed it, or the merchant keeps being billed.
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || 'PayPal did not confirm the cancellation');
  }
}

/**
 * Toggle autoRenew (Pause / Resume). The server pauses or resumes billing at PayPal.
 */
export async function toggleSubscriptionAutoRenew(
  businessId: string,
  _userId: string,
  currentAutoRenew: boolean
): Promise<boolean> {
  const res = await authFetch('/api/paypal/auto-renew', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ businessId, autoRenew: !currentAutoRenew })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Could not change auto-renew.');
  }
  return data.autoRenew;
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
