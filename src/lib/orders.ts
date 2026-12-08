// Shared order logic used by the dashboard pages, the server and the tests.
// Keep this file free of Firebase imports so it runs anywhere.

// Storefront orders that were started but not paid (or were refunded or cancelled) don't count as sales.
const NOT_REVENUE_STATUSES = ['Pending Payment', 'Payment Pending', 'Payment Review', 'Refunded', 'Cancelled'];

export function countsAsRevenue(order: { status?: string }): boolean {
  return !NOT_REVENUE_STATUSES.includes(order?.status || '');
}

// ---------- Line items ----------

export interface OrderLine {
  productId?: string;
  name: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The products on an order, whatever shape it was saved in:
 * - `lineItems: [{ productId, name, sku, quantity, unitPrice }]` (current)
 * - `items: [{ name, quantity, price }]` (older array shape)
 * - `items: "2× Oud Royale, Musk"` (older free text)
 */
export function orderLines(order: any): OrderLine[] {
  if (Array.isArray(order?.lineItems) && order.lineItems.length) {
    return order.lineItems.map((li: any) => ({
      productId: li.productId || undefined,
      name: String(li.name || '').trim(),
      sku: li.sku || undefined,
      quantity: Number(li.quantity) || 1,
      unitPrice: Number(li.unitPrice ?? li.price) || 0,
    }));
  }
  if (Array.isArray(order?.items)) {
    return order.items.map((li: any) => ({
      productId: li.productId || undefined,
      name: String(li.name || '').trim(),
      sku: li.sku || undefined,
      quantity: Number(li.quantity) || 1,
      unitPrice: Number(li.unitPrice ?? li.price) || 0,
    }));
  }
  if (typeof order?.items === 'string' && order.items.trim()) {
    return order.items.split(',').map((part: string) => {
      const m = part.trim().match(/^(\d+)\s*[x×]\s*(.+)$/i) || part.trim().match(/^(.+?)\s*[x×]\s*(\d+)$/i);
      if (m) {
        const qtyFirst = /^\d+$/.test(m[1]);
        return { name: (qtyFirst ? m[2] : m[1]).trim(), quantity: Number(qtyFirst ? m[1] : m[2]) || 1, unitPrice: 0 };
      }
      return { name: part.trim(), quantity: 1, unitPrice: 0 };
    }).filter((l: OrderLine) => l.name);
  }
  return [];
}

/** "2× Oud Royale, Musk" for tables and the legacy `items` text field. */
export function linesSummary(lines: OrderLine[]): string {
  return lines.map(l => `${l.quantity}× ${l.name || 'Unnamed item'}`).join(', ');
}

export function linesSubtotal(lines: OrderLine[]): number {
  return round2(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
}

// ---------- Payment status ----------

export type PaymentStatus = 'Paid' | 'Unpaid' | 'Partial' | 'Refunded';
export const PAYMENT_STATUSES: PaymentStatus[] = ['Paid', 'Unpaid', 'Partial', 'Refunded'];

// Notes like "Belum bayar" or "hutang" on older orders mean the buyer hasn't paid yet.
const UNPAID_NOTE = /\b(belum\s*bayar|blm\s*bayar|x\s*bayar|tak\s*bayar|hutang|unpaid|not\s*paid|cod\s*pending)\b/i;

/**
 * Whether the customer has paid, kept separate from where the order is in fulfilment.
 * Orders saved before payment status existed are worked out from their old status and notes.
 */
export function paymentStatusOf(order: any): PaymentStatus {
  if (PAYMENT_STATUSES.includes(order?.paymentStatus)) return order.paymentStatus;
  const status = order?.status || '';
  if (status === 'Refunded') return 'Refunded';
  if (status === 'Paid' || order?.paidAt) return 'Paid';
  if (['Pending Payment', 'Payment Pending', 'Payment Review'].includes(status)) return 'Unpaid';
  const notes = `${order?.notes || ''} ${order?.paymentNote || ''}`;
  if (UNPAID_NOTE.test(notes)) return 'Unpaid';
  // Older manual orders were logged after the sale, so treat them as paid.
  return 'Paid';
}

/** Money received so far for an order. */
export function amountPaid(order: any): number {
  const total = Number(order?.total) || 0;
  switch (paymentStatusOf(order)) {
    case 'Paid': return total;
    case 'Partial': return Math.min(total, Math.max(0, Number(order?.amountPaid) || 0));
    default: return 0;
  }
}

/** Money the customer still owes. Cancelled orders and unfinished online checkouts owe nothing. */
export function amountOwed(order: any): number {
  if (!countsAsRevenue(order)) return 0;
  const status = paymentStatusOf(order);
  if (status !== 'Unpaid' && status !== 'Partial') return 0;
  return round2(Math.max(0, (Number(order?.total) || 0) - amountPaid(order)));
}

// ---------- Customers ----------

export function customerName(order: any): string {
  return String(order?.customer || order?.customerName || '').trim() || 'Walk-in customer';
}

/** One key per buyer: email, then phone, then name. */
export function customerKey(order: any): string {
  const email = String(order?.customerEmail || '').trim().toLowerCase();
  if (email) return `e:${email}`;
  const phone = String(order?.customerPhone || '').replace(/\D/g, '');
  if (phone.length >= 7) return `p:${phone}`;
  return `n:${customerName(order).toLowerCase().replace(/\s+/g, ' ')}`;
}

// Walk-in sales logged under a placeholder name aren't one repeat customer.
function isAnonymousBuyer(order: any): boolean {
  if (order?.customerEmail || order?.customerPhone) return false;
  return /walk[\s-]?in|^customer$|^guest$|^cash$/i.test(customerName(order));
}

export interface Debtor {
  key: string;
  name: string;
  phone?: string;
  owed: number;
  orders: Array<{ id: string; total: number; owed: number; date: string }>;
}

/** Who owes money, biggest debt first. */
export function debtors(orders: any[]): Debtor[] {
  const map = new Map<string, Debtor>();
  for (const o of orders) {
    const owed = amountOwed(o);
    if (owed <= 0) continue;
    const key = customerKey(o);
    const d = map.get(key) || { key, name: customerName(o), phone: o.customerPhone || undefined, owed: 0, orders: [] };
    d.owed = round2(d.owed + owed);
    const at = orderDate(o);
    d.orders.push({ id: o.id, total: Number(o.total) || 0, owed, date: at ? dayKey(at) : '' });
    map.set(key, d);
  }
  return [...map.values()].sort((a, b) => b.owed - a.owed);
}

// ---------- Dates ----------

const TZ = 'Asia/Kuala_Lumpur';

/** When the order was placed. Handles Firestore Timestamps, ISO strings and plain dates. */
export function orderDate(order: any): Date | null {
  const c = order?.createdAt;
  if (c) {
    if (typeof c.toDate === 'function') return c.toDate();
    if (typeof c.seconds === 'number') return new Date(c.seconds * 1000);
    if (typeof c._seconds === 'number') return new Date(c._seconds * 1000);
    const d = new Date(c);
    if (!isNaN(d.getTime())) return d;
  }
  for (const v of [order?.paidAt, order?.date]) {
    if (!v) continue;
    const d = new Date(v);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

/** "2026-12-04" in Malaysia time. */
export function dayKey(d: Date, timeZone = TZ): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Today's date as "2026-12-04" (Malaysia time), for plain date fields such as `date` and `lastActive`. */
export function todayKey(now: Date = new Date()): string {
  return dayKey(now);
}

/**
 * Shows a stored day such as "2026-12-04" as "4 Dec 2026". Older records saved the browser's
 * own date text (for example "12/4/2026"), which is shown as it is.
 */
export function formatDayKey(value: unknown): string {
  const v = String(value ?? '').trim();
  if (!v) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  return d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function monthKey(d: Date, timeZone = TZ): string {
  return dayKey(d, timeZone).slice(0, 7);
}

// ---------- Sales report ----------

export interface SalesReport {
  revenue: number;
  collected: number;
  owed: number;
  orderCount: number;
  averageOrderValue: number;
  daily: Array<{ key: string; label: string; revenue: number; orders: number }>;
  monthly: Array<{ key: string; label: string; revenue: number; orders: number }>;
  bestSellers: Array<{ name: string; sku?: string; quantity: number; revenue: number }>;
  unnamedItemOrders: number;
  customers: {
    total: number;
    repeat: number;
    repeatRate: number;
    walkInOrders: number;
    top: Array<{ name: string; orders: number; spent: number; lastOrder: string }>;
  };
}

/**
 * Sales figures for the orders placed between `from` and `to` (both optional).
 * Revenue is the value of real sales (not cancelled, refunded or abandoned checkouts),
 * whether or not the customer has paid yet. `collected` and `owed` split it.
 */
export function salesReport(allOrders: any[], opts: { from?: Date; to?: Date; now?: Date; days?: number; months?: number } = {}): SalesReport {
  const now = opts.now || new Date();
  const days = opts.days ?? 30;
  const months = opts.months ?? 12;

  const sales = allOrders.filter(o => {
    if (!countsAsRevenue(o)) return false;
    const d = orderDate(o);
    if (opts.from && (!d || d < opts.from)) return false;
    if (opts.to && (!d || d > opts.to)) return false;
    return true;
  });

  let revenue = 0, collected = 0, owed = 0;
  for (const o of sales) {
    revenue += Number(o.total) || 0;
    collected += amountPaid(o);
    owed += amountOwed(o);
  }

  // Daily buckets: the last `days` days up to `now`, oldest first.
  const dayFmt = new Intl.DateTimeFormat('en-MY', { timeZone: TZ, day: 'numeric', month: 'short' });
  const daily: SalesReport['daily'] = [];
  const dailyIdx = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = dayKey(d);
    if (dailyIdx.has(key)) continue;
    dailyIdx.set(key, daily.length);
    daily.push({ key, label: dayFmt.format(d), revenue: 0, orders: 0 });
  }

  // Monthly buckets: the last `months` calendar months, oldest first.
  const monthly: SalesReport['monthly'] = [];
  const monthlyIdx = new Map<string, number>();
  const [ny, nm] = monthKey(now).split('-').map(Number);
  for (let i = months - 1; i >= 0; i--) {
    const total = ny * 12 + (nm - 1) - i;
    const y = Math.floor(total / 12), m = total % 12;
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    monthlyIdx.set(key, monthly.length);
    monthly.push({ key, label: new Date(Date.UTC(y, m, 15)).toLocaleString('en-MY', { month: 'short', year: '2-digit', timeZone: 'UTC' }), revenue: 0, orders: 0 });
  }

  const products = new Map<string, { name: string; sku?: string; quantity: number; revenue: number }>();
  const buyers = new Map<string, { name: string; orders: number; spent: number; last: Date | null }>();
  let unnamedItemOrders = 0;
  let walkInOrders = 0;

  for (const o of sales) {
    const total = Number(o.total) || 0;
    const d = orderDate(o);
    if (d) {
      const di = dailyIdx.get(dayKey(d));
      if (di !== undefined) { daily[di].revenue += total; daily[di].orders++; }
      const mi = monthlyIdx.get(monthKey(d));
      if (mi !== undefined) { monthly[mi].revenue += total; monthly[mi].orders++; }
    }

    const lines = orderLines(o);
    if (!lines.length || lines.some(l => !l.name)) unnamedItemOrders++;
    const linesTotal = linesSubtotal(lines);
    for (const l of lines) {
      if (!l.name) continue;
      const key = l.productId || l.name.toLowerCase();
      const p = products.get(key) || { name: l.name, sku: l.sku, quantity: 0, revenue: 0 };
      p.quantity += l.quantity;
      // Without unit prices (old text orders) split the order total evenly across its items.
      p.revenue += linesTotal > 0 ? l.unitPrice * l.quantity : total / lines.length;
      if (!p.sku && l.sku) p.sku = l.sku;
      products.set(key, p);
    }

    if (isAnonymousBuyer(o)) { walkInOrders++; continue; }
    const key = customerKey(o);
    const b = buyers.get(key) || { name: customerName(o), orders: 0, spent: 0, last: null };
    b.orders++;
    b.spent += total;
    if (d && (!b.last || d > b.last)) b.last = d;
    buyers.set(key, b);
  }

  const buyerList = [...buyers.values()];
  const repeat = buyerList.filter(b => b.orders > 1).length;

  return {
    revenue: round2(revenue),
    collected: round2(collected),
    owed: round2(owed),
    orderCount: sales.length,
    averageOrderValue: sales.length ? round2(revenue / sales.length) : 0,
    daily: daily.map(r => ({ ...r, revenue: round2(r.revenue) })),
    monthly: monthly.map(r => ({ ...r, revenue: round2(r.revenue) })),
    bestSellers: [...products.values()]
      .map(p => ({ ...p, revenue: round2(p.revenue) }))
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue),
    unnamedItemOrders,
    customers: {
      total: buyerList.length,
      repeat,
      repeatRate: buyerList.length ? Math.round((repeat / buyerList.length) * 1000) / 10 : 0,
      walkInOrders,
      top: buyerList
        .sort((a, b) => b.orders - a.orders || b.spent - a.spent)
        .slice(0, 10)
        .map(b => ({ name: b.name, orders: b.orders, spent: round2(b.spent), lastOrder: b.last ? dayKey(b.last) : '' })),
    },
  };
}
