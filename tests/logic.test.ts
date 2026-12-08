// Unit tests for shared pricing and plan logic. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { effectivePlan, atLimit, PLAN_LIMITS } from '../src/constants/planLimits';
import { deliveryChoices, findDeliveryChoice } from '../src/lib/shipping';
import { storeWhatsAppDigits } from '../src/lib/whatsapp';
import { isSampleReview } from '../src/lib/sampleContent';

test('no subscription means the free plan', () => {
  assert.equal(effectivePlan(undefined), 'free');
  assert.equal(effectivePlan({ planId: 'nonsense', status: 'active' }), 'free');
});

test('active and paid-up cancelled plans keep their limits', () => {
  assert.equal(effectivePlan({ planId: 'growth', status: 'active' }), 'growth');
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  assert.equal(effectivePlan({ planId: 'starter', status: 'cancelled', nextBillingDate: future }), 'starter');
  assert.equal(effectivePlan({ planId: 'starter', status: 'cancelled', nextBillingDate: past }), 'free');
  assert.equal(effectivePlan({ planId: 'growth', status: 'suspended' }), 'free');
});

test('limits', () => {
  assert.equal(atLimit(10, PLAN_LIMITS.free.products), true);
  assert.equal(atLimit(9, PLAN_LIMITS.free.products), false);
  assert.equal(atLimit(100000, PLAN_LIMITS.growth.products), false);
});

test('stores without delivery settings charge nothing', () => {
  assert.deepEqual(deliveryChoices(undefined, 50).map(c => [c.id, c.fee]), [['standard', 0]]);
});

test('delivery fees, free-over threshold and pickup', () => {
  const s = { enabled: true, westFee: 8, eastFee: 15, freeOver: 100, pickup: true };
  assert.equal(findDeliveryChoice(s, 50, 'west')?.fee, 8);
  assert.equal(findDeliveryChoice(s, 50, 'east')?.fee, 15);
  assert.equal(findDeliveryChoice(s, 120, 'east')?.fee, 0);
  assert.equal(findDeliveryChoice(s, 50, 'pickup')?.fee, 0);
  assert.equal(findDeliveryChoice({ ...s, pickup: false }, 50, 'pickup'), null);
  assert.equal(findDeliveryChoice(s, 50, 'standard'), null);
  assert.equal(findDeliveryChoice({ enabled: true, westFee: -5 }, 10, 'west')?.fee, 0);
});

test('sample WhatsApp numbers count as unset', () => {
  assert.equal(storeWhatsAppDigits('+60123456789'), '');
  assert.equal(storeWhatsAppDigits(''), '');
  assert.equal(storeWhatsAppDigits('+60 12-987 6543'), '60129876543');
});

test('made-up preset reviews are recognised', () => {
  assert.equal(isSampleReview({ text: 'My skin tone cleared up in just 10 days! Absolutely obsessed with the serum.' }), true);
  assert.equal(isSampleReview({ text: 'Fast delivery, thank you!' }), false);
});

// ---------- Orders: product names, payment status, sales reports ----------
import {
  orderLines, linesSummary, paymentStatusOf, amountOwed, amountPaid, debtors, salesReport, countsAsRevenue, dayKey
} from '../src/lib/orders';
import { whatsappLink } from '../src/lib/whatsapp';

test('order lines are read from every saved shape', () => {
  assert.deepEqual(orderLines({ lineItems: [{ productId: 'p1', name: 'Oud', sku: 'OUD-1', quantity: 2, unitPrice: 29 }] }),
    [{ productId: 'p1', name: 'Oud', sku: 'OUD-1', quantity: 2, unitPrice: 29 }]);
  assert.deepEqual(orderLines({ items: [{ name: '', quantity: 1, price: 29 }] })[0], { productId: undefined, name: '', sku: undefined, quantity: 1, unitPrice: 29 });
  assert.deepEqual(orderLines({ items: '2× Oud Royale, Musk x3, Amber' }).map(l => [l.name, l.quantity]),
    [['Oud Royale', 2], ['Musk', 3], ['Amber', 1]]);
  assert.equal(linesSummary(orderLines({ items: '2× Oud' })), '2× Oud');
  assert.deepEqual(orderLines({}), []);
});

test('payment status is separate from fulfilment and handles old orders', () => {
  assert.equal(paymentStatusOf({ status: 'Completed', paymentStatus: 'Unpaid' }), 'Unpaid');
  assert.equal(paymentStatusOf({ status: 'Confirmed', notes: 'Belum bayar' }), 'Unpaid');
  assert.equal(paymentStatusOf({ status: 'Completed' }), 'Paid');
  assert.equal(paymentStatusOf({ status: 'Pending Payment' }), 'Unpaid');
  assert.equal(paymentStatusOf({ status: 'Paid' }), 'Paid');
  assert.equal(paymentStatusOf({ status: 'Refunded' }), 'Refunded');
});

test('amounts owed and paid', () => {
  assert.equal(amountOwed({ total: 27, status: 'Confirmed', notes: 'Belum bayar' }), 27);
  assert.equal(amountOwed({ total: 50, paymentStatus: 'Partial', amountPaid: 20 }), 30);
  assert.equal(amountPaid({ total: 50, paymentStatus: 'Partial', amountPaid: 80 }), 50);
  // Abandoned online checkouts and cancelled orders are not debts.
  assert.equal(amountOwed({ total: 50, status: 'Pending Payment' }), 0);
  assert.equal(amountOwed({ total: 50, status: 'Cancelled', paymentStatus: 'Unpaid' }), 0);
  assert.equal(countsAsRevenue({ status: 'Cancelled' }), false);
});

test('debtors are grouped by customer, biggest first', () => {
  const list = debtors([
    { id: 'a', customer: 'Aiman', total: 27, paymentStatus: 'Unpaid' },
    { id: 'b', customer: 'aiman ', total: 29, paymentStatus: 'Unpaid' },
    { id: 'c', customer: 'Siti', customerPhone: '0123456789', total: 100, paymentStatus: 'Partial', amountPaid: 40 },
    { id: 'd', customer: 'Paid Pat', total: 99, paymentStatus: 'Paid' },
  ]);
  assert.deepEqual(list.map(d => [d.name, d.owed, d.orders.length]), [['Siti', 60, 1], ['Aiman', 56, 2]]);
});

test('sales report: revenue, AOV, best sellers, repeat customers, daily and monthly', () => {
  const now = new Date('2026-12-04T06:00:00Z');
  const at = (iso: string) => ({ seconds: Math.floor(new Date(iso).getTime() / 1000) });
  const orders = [
    { customer: 'Aiman', total: 58, createdAt: at('2026-12-03T10:00:00Z'), lineItems: [{ productId: 'oud', name: 'Oud', quantity: 2, unitPrice: 29 }] },
    { customer: 'Aiman', total: 29, createdAt: at('2026-12-04T01:00:00Z'), paymentStatus: 'Unpaid', lineItems: [{ productId: 'musk', name: 'Musk', quantity: 1, unitPrice: 29 }] },
    { customer: 'Customer NDT walkin', total: 29, createdAt: at('2026-11-20T10:00:00Z'), lineItems: [{ productId: 'oud', name: 'Oud', quantity: 1, unitPrice: 29 }] },
    { customer: 'Siti', total: 40, createdAt: at('2026-10-01T10:00:00Z'), items: [{ name: '', quantity: 1, price: 40 }] },
    { customer: 'Ghost', total: 500, status: 'Pending Payment', createdAt: at('2026-12-01T10:00:00Z') },
    { customer: 'Gone', total: 70, status: 'Cancelled', createdAt: at('2026-12-01T10:00:00Z') },
  ];
  const r = salesReport(orders, { now });
  assert.equal(r.revenue, 156);
  assert.equal(r.orderCount, 4);
  assert.equal(r.averageOrderValue, 39);
  assert.equal(r.owed, 29);
  assert.equal(r.collected, 127);
  assert.deepEqual(r.bestSellers.map(p => [p.name, p.quantity, p.revenue]), [['Oud', 3, 87], ['Musk', 1, 29]]);
  assert.equal(r.unnamedItemOrders, 1);
  assert.equal(r.customers.total, 2);  // Aiman and Siti; the walk-in isn't a customer
  assert.equal(r.customers.repeat, 1);
  assert.equal(r.customers.walkInOrders, 1);
  assert.equal(r.daily.length, 30);
  assert.equal(r.daily.at(-1)!.key, '2026-12-04');
  assert.equal(r.daily.at(-1)!.revenue, 29);
  assert.equal(r.daily.at(-2)!.revenue, 58);
  assert.equal(r.monthly.length, 12);
  assert.deepEqual(r.monthly.slice(-3).map(m => [m.key, m.revenue]), [['2026-10', 40], ['2026-11', 29], ['2026-12', 87]]);

  const thisMonth = salesReport(orders, { now, from: new Date('2026-11-30T16:00:00Z') });
  assert.equal(thisMonth.revenue, 87);
});

test('days are counted in Malaysia time', () => {
  // 11pm UTC on 3 Dec is 7am on 4 Dec in Kuala Lumpur.
  assert.equal(dayKey(new Date('2026-12-03T23:00:00Z')), '2026-12-04');
});

test('WhatsApp links for customer numbers', () => {
  assert.equal(whatsappLink('012-345 6789'), 'https://wa.me/60123456789');
  assert.equal(whatsappLink('+60 12 345 6789', 'Hi'), 'https://wa.me/60123456789?text=Hi');
  assert.equal(whatsappLink('123'), '');
});

test('plain dates are saved as sortable day keys and shown in Malaysian format', async () => {
  const { todayKey, formatDayKey } = await import('../src/lib/orders');
  // 20:00 UTC on 3 Dec is already 4 Dec in Kuala Lumpur.
  assert.equal(todayKey(new Date('2026-12-03T20:00:00Z')), '2026-12-04');
  assert.equal(formatDayKey('2026-12-04'), '4 Dec 2026');
  assert.equal(formatDayKey('12/4/2026'), '12/4/2026');
  assert.equal(formatDayKey(undefined), '-');
});
