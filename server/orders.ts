import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { countStorefrontOrder } from './usage';
import { todayKey } from '../src/lib/orders';

export async function findOrderByPayPalOrderId(db: Firestore, paypalOrderId: string) {
  const snap = await db.collection('orders').where('paypalOrderId', '==', paypalOrderId).limit(1).get();
  return snap.empty ? null : snap.docs[0];
}

/**
 * Marks a storefront order as paid, lowers product stock and records the customer.
 * Safe to call more than once (from the capture call and from the webhook): only the
 * first call changes anything.
 */
export async function finalizeStorefrontOrder(
  db: Firestore,
  orderId: string,
  capture: { captureId?: string; amount?: string | number; currency?: string }
): Promise<'paid' | 'already-paid' | 'amount-mismatch' | 'not-found'> {
  const orderRef = db.collection('orders').doc(orderId);

  const outcome = await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) return 'not-found' as const;
    const order = orderSnap.data()!;
    if (order.status === 'Paid' || order.paidAt) return 'already-paid' as const;

    if (capture.amount !== undefined && Math.abs(Number(capture.amount) - Number(order.total)) > 0.009) {
      tx.update(orderRef, { status: 'Payment Review', paymentNote: `Captured ${capture.amount} ${capture.currency || ''} but order total is ${order.total}` });
      return 'amount-mismatch' as const;
    }

    // Read every product before writing (Firestore transactions need reads first).
    const lineItems: Array<{ productId: string; quantity: number }> = Array.isArray(order.lineItems) ? order.lineItems : [];
    const productRefs = lineItems.map(li => db.collection('products').doc(li.productId));
    const productSnaps = await Promise.all(productRefs.map(ref => tx.get(ref)));

    tx.update(orderRef, {
      status: 'Paid',
      paymentStatus: 'Paid',
      amountPaid: Number(order.total) || 0,
      paidAt: new Date().toISOString(),
      paypalCaptureId: capture.captureId || '',
      updatedAt: FieldValue.serverTimestamp()
    });

    let stockShort = false;
    productSnaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const stock = snap.data()?.stock;
      if (typeof stock === 'number') {
        if (stock < lineItems[i].quantity) stockShort = true;
        tx.update(productRefs[i], { stock: Math.max(0, stock - lineItems[i].quantity) });
      }
    });
    // Paid, but another order took the last units first. Flag it so the seller contacts the buyer.
    if (stockShort) tx.update(orderRef, { stockWarning: true });
    return 'paid' as const;
  });

  if (outcome === 'paid') {
    const paid = (await orderRef.get()).data();
    await countStorefrontOrder(paid?.businessId).catch(err => console.warn('Could not count storefront order:', err));
    await recordCustomer(db, orderId).catch(err => console.warn('Could not record storefront customer:', err));
  }
  return outcome;
}

/** Adds or updates the shopper in the merchant's Customers list. */
async function recordCustomer(db: Firestore, orderId: string) {
  const order = (await db.collection('orders').doc(orderId).get()).data();
  if (!order?.customerEmail) return;
  const total = Number(order.total) || 0;
  const existing = await db.collection('customers')
    .where('userId', '==', order.userId)
    .where('email', '==', order.customerEmail)
    .limit(1)
    .get();

  if (!existing.empty) {
    await existing.docs[0].ref.update({
      orders: FieldValue.increment(1),
      spent: FieldValue.increment(total),
      lastActive: todayKey()
    });
  } else {
    await db.collection('customers').add({
      businessId: order.businessId,
      userId: order.userId,
      name: order.customer || 'Store Customer',
      email: order.customerEmail,
      phone: order.customerPhone || '',
      orders: 1,
      spent: total,
      source: 'storefront',
      lastActive: todayKey(),
      createdAt: FieldValue.serverTimestamp()
    });
  }
}
