import express from 'express';
import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { SUBSCRIPTION_PLANS } from '../src/constants/plans';
import { getServerDb, serverDbEnabled, SERVER_DB_MISSING_MESSAGE } from './firebaseAdmin';
import { paypalSettings, paypalRequest, payPalPlanIdFor, payPalPlanIdMap } from './paypal';
import { finalizeStorefrontOrder, findOrderByPayPalOrderId } from './orders';

type RequireAuth = express.RequestHandler;

const futureIso = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

async function logAudit(db: Firestore, description: string, userId: string, metadata: Record<string, any>) {
  try {
    await db.collection('audit_logs').add({
      eventType: 'Subscription Update',
      description,
      userId,
      metadata,
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('Could not write audit log:', err);
  }
}

/** Loads a business and checks that the signed-in user owns it. */
async function loadOwnedBusiness(db: Firestore, businessId: unknown, uid: string) {
  if (typeof businessId !== 'string' || !businessId || businessId.includes('/')) return null;
  const snap = await db.collection('businesses').doc(businessId).get();
  if (!snap.exists || snap.data()?.userId !== uid) return null;
  return snap;
}

/** Applies a partial update to a merchant subscription in both places it is stored. */
async function updateMerchantSubscription(db: Firestore, businessId: string, changes: Record<string, any>) {
  const now = new Date().toISOString();
  const bizUpdate: Record<string, any> = { 'subscription.updatedAt': now };
  for (const [k, v] of Object.entries(changes)) bizUpdate[`subscription.${k}`] = v;
  await db.collection('businesses').doc(businessId).update(bizUpdate);
  await db.collection('subscriptions').doc(`sub_${businessId}`).set({ ...changes, updatedAt: now }, { merge: true });
}

export function registerSubscriptionRoutes(app: express.Express, requireAuth: RequireAuth) {
  // GET /api/paypal/config: public settings the browser needs.
  app.get('/api/paypal/config', (_req, res) => {
    const pp = paypalSettings();
    res.json({
      clientId: pp.configured ? pp.clientId : 'sb',
      mode: pp.mode,
      currency: 'MYR',
      webhookConfigured: Boolean(pp.webhookId),
      isDefaultSandbox: !pp.configured,
      demoMode: !pp.configured,
      serverDbEnabled,
      planIds: payPalPlanIdMap()
    });
  });

  // POST /api/paypal/verify-subscription
  app.post('/api/paypal/verify-subscription', requireAuth, async (req, res) => {
    const { subscriptionId } = req.body;
    if (!subscriptionId) {
      return res.status(400).json({ error: 'subscriptionId is required' });
    }
    const pp = paypalSettings();
    if (pp.configured) {
      try {
        const r = await paypalRequest('GET', `/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`);
        return res.json({ verified: r.ok, data: r.data });
      } catch (err: any) {
        console.warn('PayPal live API verification failed:', err.message);
        return res.status(502).json({ verified: false, error: 'Could not reach PayPal to verify this subscription. Please try again.' });
      }
    }
    // No PayPal keys are configured, so this is demo mode. The response is marked simulated.
    return res.json({
      verified: true,
      simulated: true,
      data: {
        id: subscriptionId,
        status: 'ACTIVE',
        status_update_time: new Date().toISOString(),
        plan_id: 'P-GROWTH-MYR-M',
        start_time: new Date().toISOString(),
        subscriber: {
          email_address: 'payer-buyer@sandbox.paypal.com',
          payer_id: 'PAYER-' + Math.random().toString(36).substring(2, 8).toUpperCase()
        }
      }
    });
  });

  // POST /api/paypal/activate-subscription
  // The only way a plan gets activated: the server checks the PayPal subscription and writes it.
  app.post('/api/paypal/activate-subscription', requireAuth, async (req, res) => {
    const db = getServerDb();
    if (!db) return res.status(503).json({ success: false, error: SERVER_DB_MISSING_MESSAGE });

    const uid: string = res.locals.uid;
    const { businessId, planId, billingCycle, subscriptionId } = req.body || {};
    const plan = SUBSCRIPTION_PLANS.find(p => p.id === planId);
    if (!plan || (billingCycle !== 'monthly' && billingCycle !== 'yearly') || typeof subscriptionId !== 'string' || !subscriptionId) {
      return res.status(400).json({ success: false, error: 'Invalid plan, billing cycle or subscription id.' });
    }

    try {
      const bizSnap = await loadOwnedBusiness(db, businessId, uid);
      if (!bizSnap) return res.status(403).json({ success: false, error: 'You can only change the plan of your own business.' });

      const pp = paypalSettings();
      let payerEmail = '';
      let payerId = '';
      let simulated = false;
      let paypalPlanId = billingCycle === 'yearly' ? plan.paypalPlanIdYearly : plan.paypalPlanIdMonthly;

      if (pp.configured) {
        const expectedPlanId = payPalPlanIdFor(plan.id, billingCycle);
        if (!expectedPlanId) {
          return res.status(500).json({ success: false, error: `PayPal plan id for ${plan.name} (${billingCycle}) is not configured on the server.` });
        }
        const r = await paypalRequest('GET', `/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`);
        if (!r.ok) {
          return res.status(402).json({ success: false, error: 'PayPal could not confirm this subscription.' });
        }
        const sub = r.data;
        if (!['ACTIVE', 'APPROVED'].includes(sub.status)) {
          return res.status(402).json({ success: false, error: `PayPal subscription is ${String(sub.status || 'not active').toLowerCase()}.` });
        }
        if (sub.plan_id !== expectedPlanId) {
          return res.status(400).json({ success: false, error: 'This PayPal subscription is for a different plan.' });
        }
        if (sub.custom_id && sub.custom_id !== businessId) {
          return res.status(400).json({ success: false, error: 'This PayPal subscription belongs to a different business.' });
        }
        const existing = await db.collection('subscriptions').where('paypalSubscriptionId', '==', subscriptionId).get();
        if (existing.docs.some(d => d.data().businessId !== businessId)) {
          return res.status(409).json({ success: false, error: 'This PayPal subscription is already linked to another business.' });
        }
        payerEmail = sub.subscriber?.email_address || '';
        payerId = sub.subscriber?.payer_id || '';
        paypalPlanId = expectedPlanId;
      } else {
        if (pp.mode === 'live') {
          return res.status(400).json({ success: false, error: 'PayPal live mode is on but PayPal keys are missing.' });
        }
        simulated = true;
        payerEmail = 'demo.subscriber@paypal.com';
      }

      const now = new Date().toISOString();
      const nextDate = futureIso(billingCycle === 'yearly' ? 365 : 30);
      const amount = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
      const subscription = {
        id: `sub_${businessId}`,
        businessId,
        userId: uid,
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        amount,
        currency: plan.currency,
        status: 'active',
        paypalSubscriptionId: subscriptionId,
        paypalPlanId,
        paypalPayerEmail: payerEmail,
        paypalPayerId: payerId,
        startDate: now,
        nextBillingDate: nextDate,
        lastPaymentDate: now,
        autoRenew: true,
        simulated,
        createdAt: now,
        updatedAt: now
      };

      const batch = db.batch();
      batch.update(db.collection('businesses').doc(businessId), { subscription, updatedAt: FieldValue.serverTimestamp() });
      batch.set(db.collection('subscriptions').doc(`sub_${businessId}`), subscription);
      // The first payment's invoice. A later PAYMENT.SALE.COMPLETED webhook fills in its sale id.
      batch.set(db.collection('subscriptions').doc(`sub_${businessId}`).collection('invoices').doc(`first_${subscriptionId}`), {
        businessId,
        userId: uid,
        invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
        planName: plan.name,
        amount,
        currency: plan.currency,
        billingCycle,
        paypalTransactionId: simulated ? `${subscriptionId}-SIM` : '',
        paypalSubscriptionId: subscriptionId,
        payerEmail,
        status: 'paid',
        date: now,
        periodStart: now,
        periodEnd: nextDate,
        simulated
      });
      await batch.commit();
      await logAudit(db, `Merchant upgraded to ${plan.name} (${billingCycle}) via PayPal (${subscriptionId})${simulated ? ' [demo]' : ''}`, uid, {
        businessId, planId: plan.id, paypalSubscriptionId: subscriptionId, amount, currency: plan.currency, simulated
      });

      return res.json({ success: true, simulated, subscription });
    } catch (err: any) {
      console.error('Plan activation failed:', err?.message || err);
      return res.status(502).json({ success: false, error: 'Could not activate the plan. Please try again.' });
    }
  });

  // POST /api/paypal/cancel-subscription
  app.post('/api/paypal/cancel-subscription', requireAuth, async (req, res) => {
    const uid: string = res.locals.uid;
    const { subscriptionId, reason, businessId } = req.body || {};
    if (!subscriptionId) {
      return res.status(400).json({ error: 'subscriptionId is required' });
    }
    const pp = paypalSettings();
    const db = getServerDb();

    // With real PayPal keys, only the owner of the business may cancel its subscription,
    // which needs the server to read Firestore.
    let bizSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    if (db) {
      bizSnap = await loadOwnedBusiness(db, businessId, uid);
      if (!bizSnap || bizSnap.data()?.subscription?.paypalSubscriptionId !== subscriptionId) {
        return res.status(403).json({ success: false, error: 'You can only cancel your own subscription.' });
      }
    } else if (pp.configured) {
      return res.status(503).json({ success: false, error: SERVER_DB_MISSING_MESSAGE });
    }

    const cancelReason = String(reason || 'Customer requested cancellation').slice(0, 120);
    let simulated = true;
    if (pp.configured) {
      try {
        const r = await paypalRequest('POST', `/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, { reason: cancelReason });
        // 422 SUBSCRIPTION_STATUS_INVALID means it is already cancelled at PayPal.
        if (!(r.status === 204 || r.ok || (r.status === 422 && JSON.stringify(r.data).includes('SUBSCRIPTION_STATUS_INVALID')))) {
          return res.status(502).json({ success: false, error: 'PayPal did not confirm the cancellation. Please try again.' });
        }
        simulated = false;
      } catch (err: any) {
        console.warn('PayPal cancel API error:', err.message);
        return res.status(502).json({ success: false, error: 'Could not reach PayPal to cancel this subscription. Please try again.' });
      }
    }

    let recorded = false;
    if (db && bizSnap) {
      const now = new Date().toISOString();
      await updateMerchantSubscription(db, bizSnap.id, {
        status: 'cancelled',
        autoRenew: false,
        cancelledAt: now,
        cancellationReason: cancelReason
      });
      await logAudit(db, `Merchant cancelled PayPal subscription (${subscriptionId}): ${cancelReason}`, uid, { businessId: bizSnap.id, subscriptionId });
      recorded = true;
    }
    return res.json({ success: true, simulated, recorded });
  });

  // POST /api/paypal/auto-renew: pause or resume billing.
  app.post('/api/paypal/auto-renew', requireAuth, async (req, res) => {
    const db = getServerDb();
    if (!db) return res.status(503).json({ success: false, error: SERVER_DB_MISSING_MESSAGE });
    const uid: string = res.locals.uid;
    const { businessId, autoRenew } = req.body || {};
    if (typeof autoRenew !== 'boolean') return res.status(400).json({ success: false, error: 'autoRenew must be true or false.' });

    const bizSnap = await loadOwnedBusiness(db, businessId, uid);
    if (!bizSnap) return res.status(403).json({ success: false, error: 'You can only change your own subscription.' });
    const sub = bizSnap.data()?.subscription;
    if (!sub?.paypalSubscriptionId) return res.status(400).json({ success: false, error: 'No PayPal subscription on this business.' });

    const pp = paypalSettings();
    if (pp.configured && !sub.simulated) {
      try {
        const action = autoRenew ? 'activate' : 'suspend';
        const r = await paypalRequest('POST', `/v1/billing/subscriptions/${encodeURIComponent(sub.paypalSubscriptionId)}/${action}`, {
          reason: autoRenew ? 'Merchant resumed auto-renew' : 'Merchant paused auto-renew'
        });
        if (!(r.status === 204 || r.ok)) {
          return res.status(502).json({ success: false, error: 'PayPal did not accept the change. Please try again.' });
        }
      } catch (err: any) {
        console.warn('PayPal auto-renew API error:', err.message);
        return res.status(502).json({ success: false, error: 'Could not reach PayPal. Please try again.' });
      }
    }

    await updateMerchantSubscription(db, bizSnap.id, { autoRenew });
    await logAudit(db, `Merchant ${autoRenew ? 'resumed' : 'paused'} auto-renew for PayPal subscription`, uid, { businessId: bizSnap.id, autoRenew });
    return res.json({ success: true, autoRenew });
  });

  // POST /api/paypal/webhook
  app.post('/api/paypal/webhook', async (req, res) => {
    const event = req.body;
    const pp = paypalSettings();

    if (!(pp.configured && pp.webhookId)) {
      // Unverified events are never trusted to change any data.
      console.warn(`[PayPal Webhook] PayPal keys or PAYPAL_WEBHOOK_ID not set, so this event was not verified: ${event?.event_type || 'UNKNOWN'} (${event?.id || 'NO_ID'})`);
      return res.status(200).json({ received: true, verified: false });
    }

    // Ask PayPal to confirm the event really came from PayPal before trusting it.
    try {
      const header = (name: string) => JSON.stringify(String(req.headers[name] || ''));
      const rawBody = (req as any).rawBody || JSON.stringify(event);
      const verifyBody = `{"auth_algo":${header('paypal-auth-algo')},"cert_url":${header('paypal-cert-url')},` +
        `"transmission_id":${header('paypal-transmission-id')},"transmission_sig":${header('paypal-transmission-sig')},` +
        `"transmission_time":${header('paypal-transmission-time')},"webhook_id":${JSON.stringify(pp.webhookId)},` +
        `"webhook_event":${rawBody}}`;
      const r = await paypalRequest('POST', '/v1/notifications/verify-webhook-signature', undefined, verifyBody);
      if (!r.ok || r.data?.verification_status !== 'SUCCESS') {
        console.warn(`[PayPal Webhook] Rejected event with an invalid signature (${event?.id || 'NO_ID'})`);
        return res.status(400).json({ received: false, error: 'Invalid webhook signature' });
      }
    } catch (err: any) {
      // Returning an error makes PayPal retry the delivery later.
      console.warn('[PayPal Webhook] Could not verify signature:', err?.message || err);
      return res.status(500).json({ received: false, error: 'Could not verify webhook signature' });
    }

    const db = getServerDb();
    if (!db) {
      console.warn(`[PayPal Webhook] Verified ${event?.event_type} but the server can't write to Firestore, so nothing was updated.`);
      return res.status(200).json({ received: true, verified: true, recorded: false });
    }

    try {
      const eventRef = db.collection('paypal_events').doc(String(event.id || `evt_${Date.now()}`));
      if ((await eventRef.get()).exists) {
        return res.status(200).json({ received: true, duplicate: true });
      }
      const outcome = await handleVerifiedEvent(db, event);
      await eventRef.set({
        eventType: event.event_type || 'UNKNOWN',
        resourceId: event.resource?.id || '',
        outcome,
        receivedAt: new Date().toISOString()
      });
      console.log(`[PayPal Webhook] ${event.event_type} (${event.id}): ${outcome}`);
      return res.status(200).json({ received: true, verified: true, outcome });
    } catch (err: any) {
      console.error('[PayPal Webhook] Failed to apply event:', err?.message || err);
      return res.status(500).json({ received: false, error: 'Could not apply event' });
    }
  });

  // POST /api/paypal/simulate-webhook: demo tool on the Subscriptions page. Changes no data.
  app.post('/api/paypal/simulate-webhook', requireAuth, (req, res) => {
    const { eventType = 'PAYMENT.SALE.COMPLETED', subscriptionId = 'I-SIMULATED-SUB' } = req.body;
    const mockEvent = {
      id: 'WH-' + Date.now(),
      event_type: eventType,
      resource_type: 'subscription',
      create_time: new Date().toISOString(),
      resource: {
        id: subscriptionId,
        status: eventType === 'BILLING.SUBSCRIPTION.CANCELLED' ? 'CANCELLED' : 'ACTIVE',
        amount: { total: '99.00', currency: 'MYR' }
      }
    };
    return res.json({ success: true, event: mockEvent });
  });
}

const SUBSCRIPTION_STATUS_BY_EVENT: Record<string, string> = {
  'BILLING.SUBSCRIPTION.ACTIVATED': 'active',
  'BILLING.SUBSCRIPTION.RE-ACTIVATED': 'active',
  'BILLING.SUBSCRIPTION.CANCELLED': 'cancelled',
  'BILLING.SUBSCRIPTION.EXPIRED': 'cancelled',
  'BILLING.SUBSCRIPTION.SUSPENDED': 'suspended',
  'BILLING.SUBSCRIPTION.PAYMENT.FAILED': 'suspended'
};

const CUSTOMER_SUB_STATUS: Record<string, string> = { active: 'active', cancelled: 'cancelled', suspended: 'paused' };

/** Applies a verified PayPal event to Firestore. Returns a short description of what changed. */
export async function handleVerifiedEvent(db: Firestore, event: any): Promise<string> {
  const type: string = event?.event_type || '';
  const resource = event?.resource || {};

  if (SUBSCRIPTION_STATUS_BY_EVENT[type]) {
    const subscriptionId: string = resource.id;
    let status = SUBSCRIPTION_STATUS_BY_EVENT[type];
    const changed: string[] = [];

    const merchantSubs = await db.collection('subscriptions').where('paypalSubscriptionId', '==', subscriptionId).get();
    for (const subDoc of merchantSubs.docs) {
      const data = subDoc.data();
      // A merchant who paused auto-renew keeps access until the period ends.
      const effective = type === 'BILLING.SUBSCRIPTION.SUSPENDED' && data.autoRenew === false ? data.status : status;
      const changes: Record<string, any> = { status: effective };
      if (status === 'cancelled') { changes.autoRenew = false; changes.cancelledAt = new Date().toISOString(); }
      if (type.endsWith('ACTIVATED')) changes.autoRenew = true;
      await updateMerchantSubscription(db, data.businessId, changes);
      changed.push(`merchant ${data.businessId} -> ${effective}`);
    }

    const customerSubs = await db.collection('customer_subscriptions').where('paypalSubscriptionId', '==', subscriptionId).get();
    for (const c of customerSubs.docs) {
      await c.ref.update({ status: CUSTOMER_SUB_STATUS[status] || status, updatedAt: new Date().toISOString() });
      changed.push(`customer subscription ${c.id} -> ${CUSTOMER_SUB_STATUS[status] || status}`);
    }
    return changed.length ? changed.join('; ') : `no subscription found for ${subscriptionId}`;
  }

  if (type === 'PAYMENT.SALE.COMPLETED') {
    const subscriptionId: string = resource.billing_agreement_id;
    if (!subscriptionId) return 'sale without a subscription id';
    const merchantSubs = await db.collection('subscriptions').where('paypalSubscriptionId', '==', subscriptionId).get();
    if (merchantSubs.empty) return `no subscription found for ${subscriptionId}`;

    const subDoc = merchantSubs.docs[0];
    const data = subDoc.data();
    const now = new Date().toISOString();
    const nextDate = futureIso(data.billingCycle === 'yearly' ? 365 : 30);
    const amount = Number(resource.amount?.total ?? data.amount ?? 0);
    const invoices = subDoc.ref.collection('invoices');
    const first = await invoices.doc(`first_${subscriptionId}`).get();

    if (first.exists && !first.data()?.paypalTransactionId) {
      // The first payment: fill in the invoice created at activation.
      await first.ref.update({ paypalTransactionId: resource.id, amount, status: 'paid' });
    } else {
      await invoices.doc(String(resource.id)).set({
        businessId: data.businessId,
        userId: data.userId,
        invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
        planName: data.planName,
        amount,
        currency: resource.amount?.currency || data.currency || 'MYR',
        billingCycle: data.billingCycle,
        paypalTransactionId: resource.id,
        paypalSubscriptionId: subscriptionId,
        payerEmail: data.paypalPayerEmail || '',
        status: 'paid',
        date: now,
        periodStart: now,
        periodEnd: nextDate
      });
    }
    await updateMerchantSubscription(db, data.businessId, { status: 'active', lastPaymentDate: now, nextBillingDate: nextDate });
    return `payment ${resource.id} recorded for ${data.businessId}`;
  }

  if (type === 'PAYMENT.CAPTURE.COMPLETED' || type === 'PAYMENT.CAPTURE.REFUNDED') {
    const paypalOrderId = resource.supplementary_data?.related_ids?.order_id;
    if (!paypalOrderId) return 'capture without an order id';
    const order = await findOrderByPayPalOrderId(db, paypalOrderId);
    if (!order) return `no storefront order for ${paypalOrderId}`;
    if (type === 'PAYMENT.CAPTURE.REFUNDED') {
      await order.ref.update({ status: 'Refunded', paymentStatus: 'Refunded', amountPaid: 0, refundedAt: new Date().toISOString() });
      return `order ${order.id} refunded`;
    }
    const result = await finalizeStorefrontOrder(db, order.id, { captureId: resource.id, amount: resource.amount?.value, currency: resource.amount?.currency_code });
    return `order ${order.id}: ${result}`;
  }

  return 'ignored';
}
