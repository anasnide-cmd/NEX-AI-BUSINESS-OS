import type Anthropic from '@anthropic-ai/sdk';
import { getServerDb } from './firebaseAdmin';
import {
  salesReport, debtors, orderLines, linesSummary, paymentStatusOf, amountOwed,
  customerName, orderDate, dayKey,
} from '../src/lib/orders';

/**
 * Read-only tools that let Claude look up the signed-in owner's own business data.
 * Every query is filtered by the owner's uid on the server, so Claude can never see
 * another merchant's records, whatever it asks for.
 */

type Tool = Anthropic.Beta.BetaTool;

export const BUSINESS_TOOLS: Tool[] = [
  {
    name: 'get_sales_report',
    description: 'Sales summary for the owner\'s business over the last N days: revenue, money collected, money still owed, order count, average order value, best-selling products and top customers. Use for any question about sales, revenue, performance or best sellers.',
    input_schema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'How many days back to include, 1 to 365. Use 30 if the owner does not say.' },
      },
      required: ['days'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'list_orders',
    description: 'The owner\'s most recent orders, newest first, with customer, items, total, order status and payment status. Optionally filter by payment status.',
    input_schema: {
      type: 'object',
      properties: {
        payment_status: { type: 'string', enum: ['any', 'Paid', 'Unpaid', 'Partial', 'Refunded'], description: 'Only orders with this payment status. Use "any" for all.' },
        limit: { type: 'integer', description: 'How many orders to return, 1 to 50.' },
      },
      required: ['payment_status', 'limit'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'list_debtors',
    description: 'Customers who still owe the owner money (unpaid or partly paid orders), biggest debt first.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    strict: true,
  },
  {
    name: 'search_products',
    description: 'The owner\'s products with price, stock and other saved details. Pass a search word to filter by name, SKU or category, or an empty string for all products.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Word to match in name, SKU or category. Empty string returns all products.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'search_customers',
    description: 'The owner\'s saved customers with contact details and saved totals. Pass a search word to filter by name, phone or email, or an empty string for all.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Word to match in name, phone or email. Empty string returns all customers.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    strict: true,
  },
];

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// Keeps only plain, useful fields so Claude doesn't receive internal ids or huge blobs.
const PRODUCT_FIELDS = ['name', 'sku', 'category', 'price', 'salePrice', 'walkInPrice', 'cost', 'stock', 'quantity', 'status', 'description'];
const CUSTOMER_FIELDS = ['name', 'phone', 'email', 'totalOrders', 'totalSpent', 'tags', 'notes', 'status'];
function pick(data: Record<string, any>, fields: string[]) {
  const out: Record<string, any> = {};
  for (const f of fields) {
    const v = data[f];
    if (v === undefined || v === null || v === '') continue;
    out[f] = typeof v === 'string' ? v.slice(0, 300) : v;
  }
  return out;
}

const matches = (data: Record<string, any>, fields: string[], query: string) =>
  !query || fields.some(f => String(data[f] ?? '').toLowerCase().includes(query));

async function ownerDocs(collection: string, uid: string, max = 1000) {
  const db = getServerDb();
  if (!db) throw new Error('The server is not connected to Firestore (FIREBASE_SERVICE_ACCOUNT_KEY is not set).');
  const snap = await db.collection(collection).where('userId', '==', uid).limit(max).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Record<string, any>));
}

/** Runs one tool for the owner `uid` and returns a JSON string for Claude. */
export async function runBusinessTool(name: string, input: any, uid: string): Promise<string> {
  switch (name) {
    case 'get_sales_report': {
      const days = clampInt(input?.days, 1, 365, 30);
      const orders = await ownerDocs('orders', uid);
      const r = salesReport(orders, { from: new Date(Date.now() - days * 86400000), days: Math.min(days, 31), months: 6 });
      return JSON.stringify({
        currency: 'MYR',
        periodDays: days,
        revenue: r.revenue,
        collected: r.collected,
        owed: r.owed,
        orderCount: r.orderCount,
        averageOrderValue: r.averageOrderValue,
        bestSellers: r.bestSellers.slice(0, 10),
        customers: { ...r.customers, top: r.customers.top.slice(0, 5) },
        daily: r.daily.filter(d => d.orders > 0),
      });
    }
    case 'list_orders': {
      const limit = clampInt(input?.limit, 1, 50, 10);
      const wanted = input?.payment_status && input.payment_status !== 'any' ? input.payment_status : null;
      const orders = (await ownerDocs('orders', uid))
        .map(o => ({ o, at: orderDate(o) }))
        .sort((a, b) => (b.at?.getTime() || 0) - (a.at?.getTime() || 0))
        .filter(({ o }) => !wanted || paymentStatusOf(o) === wanted)
        .slice(0, limit)
        .map(({ o, at }) => ({
          orderNumber: o.orderNumber || o.id,
          date: at ? dayKey(at) : '',
          customer: customerName(o),
          items: linesSummary(orderLines(o)),
          total: Number(o.total) || 0,
          status: o.status || '',
          paymentStatus: paymentStatusOf(o),
          owed: amountOwed(o),
        }));
      return JSON.stringify({ currency: 'MYR', orders });
    }
    case 'list_debtors': {
      const list = debtors(await ownerDocs('orders', uid)).slice(0, 30)
        .map(d => ({ name: d.name, phone: d.phone, owed: d.owed, orders: d.orders.length }));
      return JSON.stringify({ currency: 'MYR', debtors: list });
    }
    case 'search_products': {
      const q = String(input?.query || '').trim().toLowerCase();
      const products = (await ownerDocs('products', uid))
        .filter(p => matches(p, ['name', 'sku', 'category'], q))
        .slice(0, 50)
        .map(p => pick(p, PRODUCT_FIELDS));
      return JSON.stringify({ currency: 'MYR', products });
    }
    case 'search_customers': {
      const q = String(input?.query || '').trim().toLowerCase();
      const customers = (await ownerDocs('customers', uid))
        .filter(c => matches(c, ['name', 'phone', 'email'], q))
        .slice(0, 50)
        .map(c => pick(c, CUSTOMER_FIELDS));
      return JSON.stringify({ customers });
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
