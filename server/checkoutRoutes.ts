import express from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { getServerDb } from './firebaseAdmin';
import { paypalSettings, paypalRequest } from './paypal';
import { finalizeStorefrontOrder } from './orders';
import { storefrontOrdersThisMonth } from './usage';
import { limitsFor, atLimit } from '../src/constants/planLimits';
import { findDeliveryChoice } from '../src/lib/shipping';
import { todayKey } from '../src/lib/orders';

/**
 * Storefront checkout with PayPal (PayPal balance or card). Prices always come from
 * Firestore, never from the browser. When PayPal keys or the server's Firestore access are
 * missing, checkout reports itself disabled and the storefront keeps WhatsApp ordering.
 */

// Simple per-IP limit on starting checkouts, so the public endpoint can't be used to flood orders.
const recentCheckouts = new Map<string, number[]>();
function tooManyCheckouts(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const hits = (recentCheckouts.get(ip) || []).filter(t => now - t < windowMs);
  hits.push(now);
  recentCheckouts.set(ip, hits);
  if (recentCheckouts.size > 5000) recentCheckouts.clear();
  return hits.length > 20;
}

const clean = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

export function checkoutEnabled(): boolean {
  return paypalSettings().configured && getServerDb() !== null;
}

export function registerCheckoutRoutes(app: express.Express) {
  app.get('/api/storefront/checkout-config', (_req, res) => {
    const pp = paypalSettings();
    res.json({ enabled: checkoutEnabled(), clientId: pp.configured ? pp.clientId : '', currency: 'MYR' });
  });

  // POST /api/storefront/checkout/create
  app.post('/api/storefront/checkout/create', async (req, res) => {
    if (!checkoutEnabled()) {
      return res.status(503).json({ success: false, error: 'Online checkout is not available. Please order via WhatsApp.' });
    }
    if (tooManyCheckouts(req.ip || 'unknown')) {
      return res.status(429).json({ success: false, error: 'Too many checkout attempts. Please wait a few minutes.' });
    }
    const db = getServerDb()!;
    const { businessId, items, customer, delivery } = req.body || {};

    const name = clean(customer?.name, 100);
    const email = clean(customer?.email, 254);
    const phone = clean(customer?.phone, 40);
    const address = clean(customer?.address, 500);
    if (typeof businessId !== 'string' || !businessId || businessId.includes('/')) {
      return res.status(400).json({ success: false, error: 'Unknown store.' });
    }
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, error: 'Please enter your name and a valid email.' });
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
      return res.status(400).json({ success: false, error: 'Your cart is empty.' });
    }

    try {
      const bizSnap = await db.collection('businesses').doc(businessId).get();
      if (!bizSnap.exists) return res.status(404).json({ success: false, error: 'Unknown store.' });
      const biz = bizSnap.data()!;

      // The store's plan caps online orders per month.
      const limits = limitsFor(biz.subscription);
      if (limits.monthlyOrders !== null && atLimit(await storefrontOrdersThisMonth(businessId), limits.monthlyOrders)) {
        return res.status(403).json({ success: false, error: 'This store is not taking online payments right now. Please order via WhatsApp.' });
      }

      const lineItems: Array<{ productId: string; name: string; sku: string; quantity: number; unitPrice: number }> = [];
      for (const item of items) {
        const productId = clean(item?.productId, 128);
        const quantity = Math.floor(Number(item?.quantity));
        if (!productId || productId.includes('/') || !(quantity >= 1 && quantity <= 99)) {
          return res.status(400).json({ success: false, error: 'Invalid item in cart.' });
        }
        const pSnap = await db.collection('products').doc(productId).get();
        const p = pSnap.data();
        if (!pSnap.exists || !p || (p.businessId !== businessId && p.userId !== biz.userId)) {
          return res.status(400).json({ success: false, error: 'A product in your cart is no longer available.' });
        }
        if (['Inactive', 'Draft', 'Out of Stock'].includes(p.status)) {
          return res.status(400).json({ success: false, error: `${p.name} is not available right now.` });
        }
        if (typeof p.stock === 'number' && p.stock < quantity) {
          return res.status(400).json({ success: false, error: `Only ${p.stock} of ${p.name} left in stock.` });
        }
        const unitPrice = Number(p.price);
        if (!(unitPrice > 0)) {
          return res.status(400).json({ success: false, error: `${p.name} has no price set. Please order via WhatsApp.` });
        }
        lineItems.push({ productId, name: String(p.name || 'Item').slice(0, 120), sku: String(p.sku || '').slice(0, 64), quantity, unitPrice });
      }

      const subtotal = Math.round(lineItems.reduce((sum, li) => sum + li.unitPrice * li.quantity, 0) * 100) / 100;
      // Delivery charge comes from the store's own settings, never from the browser.
      const choice = findDeliveryChoice(biz.storefrontConfig?.shipping, subtotal, delivery || 'standard')
        || findDeliveryChoice(biz.storefrontConfig?.shipping, subtotal, 'standard');
      if (!choice) {
        return res.status(400).json({ success: false, error: 'Please choose a delivery option.' });
      }
      if (choice.id !== 'pickup' && biz.storefrontConfig?.shipping?.enabled && !address) {
        return res.status(400).json({ success: false, error: 'Please enter your delivery address.' });
      }
      const shippingFee = choice.fee;
      const total = Math.round((subtotal + shippingFee) * 100) / 100;
      const orderRef = db.collection('orders').doc();

      const pp = await paypalRequest('POST', '/v2/checkout/orders', {
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: orderRef.id,
          custom_id: businessId,
          description: `Order from ${String(biz.name || 'store').slice(0, 100)}`,
          amount: {
            currency_code: 'MYR',
            value: money(total),
            breakdown: {
              item_total: { currency_code: 'MYR', value: money(subtotal) },
              shipping: { currency_code: 'MYR', value: money(shippingFee) }
            }
          },
          items: lineItems.map(li => ({
            name: li.name,
            quantity: String(li.quantity),
            unit_amount: { currency_code: 'MYR', value: money(li.unitPrice) }
          }))
        }]
      });
      if (!pp.ok || !pp.data?.id) {
        console.warn('PayPal order creation failed:', pp.status, JSON.stringify(pp.data).slice(0, 500));
        return res.status(502).json({ success: false, error: 'PayPal could not start the payment. Please try again or order via WhatsApp.' });
      }

      await orderRef.set({
        businessId,
        userId: biz.userId,
        customer: name,
        customerEmail: email,
        customerPhone: phone,
        shippingAddress: address,
        items: lineItems.map(li => `${li.quantity}× ${li.name}`).join(', '),
        lineItems: lineItems.map(({ productId, quantity, unitPrice, name: n, sku }) => ({ productId, name: n, sku, quantity, unitPrice })),
        subtotal,
        shippingFee,
        deliveryOption: choice.id,
        deliveryLabel: choice.label,
        total,
        currency: 'MYR',
        status: 'Pending Payment',
        paymentStatus: 'Unpaid',
        amountPaid: 0,
        paymentMethod: 'PayPal',
        paypalOrderId: pp.data.id,
        source: 'storefront',
        date: todayKey(),
        createdAt: FieldValue.serverTimestamp()
      });

      return res.json({ success: true, orderId: orderRef.id, paypalOrderId: pp.data.id, total });
    } catch (err: any) {
      console.error('Checkout creation failed:', err?.message || err);
      return res.status(502).json({ success: false, error: 'Could not start checkout. Please try again or order via WhatsApp.' });
    }
  });

  // POST /api/storefront/checkout/capture
  app.post('/api/storefront/checkout/capture', async (req, res) => {
    if (!checkoutEnabled()) {
      return res.status(503).json({ success: false, error: 'Online checkout is not available.' });
    }
    const db = getServerDb()!;
    const orderId = clean(req.body?.orderId, 128);
    if (!orderId || orderId.includes('/')) return res.status(400).json({ success: false, error: 'Unknown order.' });

    try {
      const orderSnap = await db.collection('orders').doc(orderId).get();
      const order = orderSnap.data();
      if (!orderSnap.exists || !order?.paypalOrderId || order.source !== 'storefront') {
        return res.status(404).json({ success: false, error: 'Unknown order.' });
      }
      if (order.status === 'Paid') {
        return res.json({ success: true, orderId, status: 'Paid' });
      }

      // Check stock again before taking the money, in case someone else bought the last one.
      const lineItems: Array<{ productId: string; quantity: number; name?: string }> = Array.isArray(order.lineItems) ? order.lineItems : [];
      for (const li of lineItems) {
        const p = (await db.collection('products').doc(li.productId).get()).data();
        if (p && typeof p.stock === 'number' && p.stock < li.quantity) {
          await orderSnap.ref.update({ status: 'Cancelled', paymentNote: `Not captured: ${li.name || 'an item'} sold out before payment.` });
          return res.status(409).json({ success: false, error: `Sorry, ${li.name || 'an item in your order'} just sold out. You have not been charged.` });
        }
      }

      let r = await paypalRequest('POST', `/v2/checkout/orders/${encodeURIComponent(order.paypalOrderId)}/capture`, {});
      if (!r.ok && JSON.stringify(r.data).includes('ORDER_ALREADY_CAPTURED')) {
        r = await paypalRequest('GET', `/v2/checkout/orders/${encodeURIComponent(order.paypalOrderId)}`);
      }
      const capture = r.data?.purchase_units?.[0]?.payments?.captures?.[0];
      if (!r.ok || r.data?.status !== 'COMPLETED' || capture?.status !== 'COMPLETED') {
        const pending = capture?.status === 'PENDING';
        if (pending) await orderSnap.ref.update({ status: 'Payment Pending', paypalCaptureId: capture?.id || '' });
        return res.status(pending ? 202 : 402).json({
          success: false,
          pending,
          error: pending
            ? 'PayPal is still reviewing this payment. The store will confirm your order once it clears.'
            : 'The payment did not go through. You have not been charged.'
        });
      }

      const result = await finalizeStorefrontOrder(db, orderId, {
        captureId: capture.id,
        amount: capture.amount?.value,
        currency: capture.amount?.currency_code
      });
      if (result === 'amount-mismatch') {
        return res.status(409).json({ success: false, error: 'Payment amount did not match the order. The store will contact you.' });
      }
      return res.json({ success: true, orderId, status: 'Paid' });
    } catch (err: any) {
      console.error('Checkout capture failed:', err?.message || err);
      return res.status(502).json({ success: false, error: 'Could not confirm the payment. If you were charged, the store will confirm your order.' });
    }
  });
}
