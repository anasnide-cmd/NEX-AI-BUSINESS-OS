import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Info } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/services/firestore';
import { salesReport, debtors, dayKey, orderDate, formatDayKey } from '@/lib/orders';

// The oldest order a customer still owes on, as "4 Dec 2026". Uses the real order time, not the
// stored date text, which older orders saved in the browser's own format.
function oldestOrderDay(orders: any[]): string {
  const times = orders.map(o => orderDate(o)?.getTime()).filter((t): t is number => typeof t === 'number');
  return times.length ? formatDayKey(dayKey(new Date(Math.min(...times)))) : '';
}

const rm = (n: number) => `RM ${(Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Range = 'month' | '30d' | '12m' | 'all';
const RANGES: Array<{ id: Range; label: string }> = [
  { id: 'month', label: 'This month' },
  { id: '30d', label: 'Last 30 days' },
  { id: '12m', label: 'Last 12 months' },
  { id: 'all', label: 'All time' },
];

function rangeStart(range: Range, now: Date): Date | undefined {
  if (range === 'all') return undefined;
  if (range === '30d') return new Date(now.getTime() - 30 * 86400000);
  if (range === '12m') return new Date(now.getTime() - 365 * 86400000);
  // Start of this month in Malaysia time (UTC+8).
  const [y, m] = dayKey(now).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1) - 8 * 3600000);
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-white rounded-xl border border-zinc-200 p-4 shadow-sm">
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <p className="text-2xl font-semibold text-zinc-900 mt-1 tabular-nums">{value}</p>
      {hint && <p className="text-xs text-zinc-500 mt-1">{hint}</p>}
    </div>
  );
}

export default function SalesReportsPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>('month');
  const [chart, setChart] = useState<'daily' | 'monthly'>('daily');

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    getDocs(query(collection(db, 'orders'), where('userId', '==', user.uid)))
      .then(snap => setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
      .catch(err => console.error('Could not load orders for reports:', err))
      .finally(() => setLoading(false));
  }, [user]);

  const now = useMemo(() => new Date(), []);
  const report = useMemo(() => salesReport(orders, { from: rangeStart(range, now), now }), [orders, range, now]);
  const trend = useMemo(() => salesReport(orders, { now }), [orders, now]);
  const owing = useMemo(() => debtors(orders), [orders]);
  const chartData = chart === 'daily' ? trend.daily : trend.monthly;

  if (loading) {
    return <div className="py-24 text-center text-zinc-500"><Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />Loading sales…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Sales Reports</h1>
          <p className="text-sm text-zinc-500 mt-1">Revenue, best sellers and repeat customers from your orders.</p>
        </div>
        <div role="tablist" aria-label="Report period" className="inline-flex rounded-lg border border-zinc-200 bg-white p-1">
          {RANGES.map(r => (
            <button key={r.id} role="tab" aria-selected={range === r.id} onClick={() => setRange(r.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${range === r.id ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile label="Revenue" value={rm(report.revenue)} hint={`${report.orderCount} order${report.orderCount === 1 ? '' : 's'}`} />
        <Tile label="Average order value" value={rm(report.averageOrderValue)} />
        <Tile label="Repeat customers" value={`${report.customers.repeat} of ${report.customers.total}`}
          hint={report.customers.total ? `${report.customers.repeatRate}% bought more than once` : 'No named customers yet'} />
        <Tile label="Still owed" value={rm(report.owed)} hint={`${rm(report.collected)} collected`} />
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-zinc-900">{chart === 'daily' ? 'Revenue per day, last 30 days' : 'Revenue per month, last 12 months'}</h2>
          <div className="inline-flex rounded-lg border border-zinc-200 p-1">
            {(['daily', 'monthly'] as const).map(c => (
              <button key={c} onClick={() => setChart(c)} aria-pressed={chart === c}
                className={`px-3 py-1 text-xs font-medium rounded-md ${chart === c ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'}`}>
                {c === 'daily' ? 'Daily' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} interval="preserveStartEnd" minTickGap={16} />
              <YAxis tick={{ fontSize: 11, fill: '#71717a' }} width={56} tickFormatter={v => `RM${v}`} />
              <Tooltip formatter={(v: any, name: any) => name === 'revenue' ? [rm(v), 'Revenue'] : [v, 'Orders']} cursor={{ fill: '#f4f4f5' }} />
              <Bar dataKey="revenue" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <h2 className="font-semibold text-zinc-900 p-4 border-b border-zinc-100">Best sellers</h2>
          {report.unnamedItemOrders > 0 && (
            <p className="flex gap-2 items-start text-xs text-amber-800 bg-amber-50 px-4 py-2 border-b border-amber-100">
              <Info className="w-4 h-4 shrink-0" />
              {report.unnamedItemOrders} order{report.unnamedItemOrders === 1 ? ' has' : 's have'} no product name saved, so {report.unnamedItemOrders === 1 ? 'it is' : 'they are'} left out here. New orders save the product.
            </p>
          )}
          <table className="w-full text-sm">
            <thead className="text-xs text-zinc-500 bg-zinc-50">
              <tr><th className="text-left px-4 py-2 font-medium">Product</th><th className="text-right px-4 py-2 font-medium">Sold</th><th className="text-right px-4 py-2 font-medium">Revenue</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {report.bestSellers.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-zinc-500">No product sales in this period.</td></tr>
              ) : report.bestSellers.slice(0, 10).map((p, i) => (
                <tr key={i}>
                  <td className="px-4 py-2 text-zinc-900">{p.name}{p.sku && <span className="text-xs text-zinc-400"> · {p.sku}</span>}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{p.quantity}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{rm(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <h2 className="font-semibold text-zinc-900 p-4 border-b border-zinc-100">Top customers</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-zinc-500 bg-zinc-50">
              <tr><th className="text-left px-4 py-2 font-medium">Customer</th><th className="text-right px-4 py-2 font-medium">Orders</th><th className="text-right px-4 py-2 font-medium">Spent</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {report.customers.top.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-zinc-500">No named customers in this period.</td></tr>
              ) : report.customers.top.map((c, i) => (
                <tr key={i}>
                  <td className="px-4 py-2 text-zinc-900">{c.name}{c.orders > 1 && <span className="ml-2 text-xs font-medium text-emerald-700">Repeat</span>}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.orders}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{rm(c.spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.customers.walkInOrders > 0 && (
            <p className="text-xs text-zinc-500 px-4 py-2 border-t border-zinc-100">
              {report.customers.walkInOrders} walk-in order{report.customers.walkInOrders === 1 ? '' : 's'} without a name or phone {report.customers.walkInOrders === 1 ? 'is' : 'are'} not counted as customers.
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-zinc-100">
          <h2 className="font-semibold text-zinc-900">Who owes you money</h2>
          <Link to="/dashboard/orders" className="text-xs font-medium text-zinc-600 hover:text-zinc-900">Record payments in Orders</Link>
        </div>
        {owing.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-zinc-500">Nobody owes you money right now.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {owing.map(d => (
              <li key={d.key} className="flex justify-between px-4 py-2 text-sm">
                <span className="text-zinc-900">{d.name} <span className="text-xs text-zinc-500">· {d.orders.length} order{d.orders.length === 1 ? '' : 's'}{oldestOrderDay(d.orders) ? `, oldest ${oldestOrderDay(d.orders)}` : ''}</span></span>
                <span className="font-semibold text-red-700 tabular-nums">{rm(d.owed)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
