import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, X, Loader2, CreditCard, Trash2, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/services/firestore';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, serverTimestamp, writeBatch, increment } from 'firebase/firestore';
import { runAutomationsFor } from '@/services/automations';
import {
  OrderLine, PaymentStatus, PAYMENT_STATUSES, orderLines, linesSummary, linesSubtotal,
  paymentStatusOf, amountPaid, amountOwed, debtors, orderDate, customerName
} from '@/lib/orders';
import { whatsappLink } from '@/lib/whatsapp';

const FULFILMENT_STATUSES = ['Pending', 'Processing', 'Shipped', 'Completed', 'Cancelled'];
const OTHER = '__other__';

const selectClass = 'w-full border border-zinc-200 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900';
const rm = (n: number) => `RM ${(Number(n) || 0).toFixed(2)}`;

interface FormLine { productId: string; name: string; sku: string; quantity: string; unitPrice: string }
const emptyLine = (): FormLine => ({ productId: '', name: '', sku: '', quantity: '1', unitPrice: '' });
const emptyForm = () => ({
  customer: '',
  customerPhone: '',
  lines: [emptyLine()],
  shippingFee: '',
  status: 'Completed',
  paymentStatus: 'Paid' as PaymentStatus,
  amountPaid: '',
  notes: '',
  lowerStock: true,
});

const PAYMENT_BADGE: Record<PaymentStatus, string> = {
  Paid: 'bg-emerald-50 text-emerald-700',
  Unpaid: 'bg-red-50 text-red-700',
  Partial: 'bg-amber-50 text-amber-800',
  Refunded: 'bg-zinc-100 text-zinc-600',
};

const formatDate = (o: any) => {
  const d = orderDate(o);
  return d ? d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }) : (o.date || '-');
};

export default function OrdersPage() {
  const { user, business } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'All' | 'Owes money' | PaymentStatus>('All');
  // Checkouts a shopper started but never paid for are hidden unless asked for.
  const [showUnpaid, setShowUnpaid] = useState(false);
  const [formData, setFormData] = useState(emptyForm());
  // The order whose payment is being recorded.
  const [paying, setPaying] = useState<any | null>(null);
  const [payForm, setPayForm] = useState({ paymentStatus: 'Paid' as PaymentStatus, amountPaid: '' });

  const fetchOrders = async () => {
    if (!user) return;
    try {
      const q = query(collection(db, 'orders'), where('userId', '==', user.uid));
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
      items.sort((a, b) => (orderDate(b)?.getTime() || 0) - (orderDate(a)?.getTime() || 0));
      setOrders(items);
    } catch (err) {
      console.error("Error fetching orders:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    if (!user) return;
    try {
      const snap = await getDocs(query(collection(db, 'products'), where('userId', '==', user.uid)));
      setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() } as any)).sort((a, b) => String(a.name).localeCompare(String(b.name))));
    } catch (err) {
      console.warn('Could not load products for the order form:', err);
    }
  };

  useEffect(() => {
    if (business?.id && user) {
      fetchOrders();
      fetchProducts();
    } else {
      setLoading(false);
    }
  }, [business?.id, user]);

  // ----- New order form -----

  const formLines: OrderLine[] = formData.lines
    .filter(l => l.name.trim())
    .map(l => ({
      productId: l.productId && l.productId !== OTHER ? l.productId : undefined,
      name: l.name.trim(),
      sku: l.sku || undefined,
      quantity: Math.max(1, Math.floor(Number(l.quantity) || 1)),
      unitPrice: Math.max(0, Number(l.unitPrice) || 0),
    }));
  const formSubtotal = linesSubtotal(formLines);
  const formTotal = Math.round((formSubtotal + (Number(formData.shippingFee) || 0)) * 100) / 100;

  const setLine = (i: number, patch: Partial<FormLine>) =>
    setFormData(f => ({ ...f, lines: f.lines.map((l, j) => j === i ? { ...l, ...patch } : l) }));

  const pickProduct = (i: number, productId: string) => {
    if (productId === OTHER || !productId) {
      setLine(i, { productId, name: '', sku: '', unitPrice: '' });
      return;
    }
    const p = products.find(x => x.id === productId);
    if (p) setLine(i, { productId, name: p.name || '', sku: p.sku || '', unitPrice: p.price != null ? String(p.price) : '' });
  };

  const closeForm = () => {
    setIsAdding(false);
    setFormError('');
    setFormData(emptyForm());
  };

  const handleAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !user) return;
    if (!formLines.length) {
      setFormError('Add at least one product to the order.');
      return;
    }
    if (formData.lines.some(l => l.productId === OTHER && !l.name.trim())) {
      setFormError('Type a name for each "Other item".');
      return;
    }
    const paid = formData.paymentStatus === 'Paid' ? formTotal
      : formData.paymentStatus === 'Partial' ? Math.min(formTotal, Math.max(0, Number(formData.amountPaid) || 0))
      : 0;
    if (formData.paymentStatus === 'Partial' && !(paid > 0 && paid < formTotal)) {
      setFormError(`For a part payment, enter an amount between RM 0 and ${rm(formTotal)}.`);
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const summary = linesSummary(formLines);
      const orderRef = await addDoc(collection(db, 'orders'), {
        businessId: business.id,
        userId: user.uid,
        customer: formData.customer.trim(),
        customerPhone: formData.customerPhone.trim(),
        // `items` stays as readable text for older screens; `lineItems` holds the products.
        items: summary,
        lineItems: formLines.map(l => ({ productId: l.productId || '', name: l.name, sku: l.sku || '', quantity: l.quantity, unitPrice: l.unitPrice })),
        subtotal: formSubtotal,
        shippingFee: Number(formData.shippingFee) || 0,
        total: formTotal,
        currency: 'MYR',
        status: formData.status,
        paymentStatus: formData.paymentStatus,
        amountPaid: paid,
        ...(formData.paymentStatus === 'Paid' ? { paidAt: new Date().toISOString() } : {}),
        notes: formData.notes.trim(),
        source: 'manual',
        date: new Date().toLocaleDateString(),
        createdAt: serverTimestamp()
      });

      // A sale logged by hand takes the units off the shelf too.
      if (formData.lowerStock && formData.status !== 'Cancelled') {
        const batch = writeBatch(db);
        let any = false;
        for (const l of formLines) {
          const p = l.productId && products.find(x => x.id === l.productId);
          if (p && typeof p.stock === 'number') {
            batch.update(doc(db, 'products', p.id), { stock: increment(-l.quantity) });
            any = true;
          }
        }
        if (any) await batch.commit().catch(err => console.warn('Order saved, but stock was not lowered:', err));
      }

      // Runs in the background; automation errors never block saving the order.
      runAutomationsFor('new_order', {
        businessId: business.id,
        userId: user.uid,
        storeName: business.name,
        order: { id: orderRef.id, customer: formData.customer, total: formTotal, items: summary }
      });
      closeForm();
      fetchOrders();
      fetchProducts();
    } catch (err) {
      console.error("Error adding order:", err);
      setFormError('Could not save the order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ----- Payments -----

  const openPayment = (order: any) => {
    const status = paymentStatusOf(order);
    setPaying(order);
    setPayForm({ paymentStatus: status === 'Unpaid' ? 'Paid' : status, amountPaid: status === 'Partial' ? String(amountPaid(order)) : '' });
  };

  const savePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paying) return;
    const total = Number(paying.total) || 0;
    const paid = payForm.paymentStatus === 'Paid' ? total
      : payForm.paymentStatus === 'Partial' ? Math.min(total, Math.max(0, Number(payForm.amountPaid) || 0))
      : 0;
    const update: any = { paymentStatus: payForm.paymentStatus, amountPaid: paid };
    if (payForm.paymentStatus === 'Paid' && !paying.paidAt) update.paidAt = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'orders', paying.id), update);
      setOrders(list => list.map(o => o.id === paying.id ? { ...o, ...update } : o));
      setPaying(null);
    } catch (err) {
      console.error('Could not update payment:', err);
    }
  };

  const updateFulfilment = async (order: any, status: string) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), { status });
      setOrders(list => list.map(o => o.id === order.id ? { ...o, status } : o));
    } catch (err) {
      console.error('Could not update order status:', err);
    }
  };

  // ----- Lists -----

  const owing = useMemo(() => debtors(orders), [orders]);
  const totalOwed = owing.reduce((s, d) => s + d.owed, 0);

  const unpaidCount = orders.filter(o => o.status === 'Pending Payment').length;
  const term = searchTerm.toLowerCase();
  const filteredOrders = orders.filter(o => {
    if (!showUnpaid && o.status === 'Pending Payment') return false;
    if (paymentFilter === 'Owes money' && amountOwed(o) <= 0) return false;
    if (paymentFilter !== 'All' && paymentFilter !== 'Owes money' && paymentStatusOf(o) !== paymentFilter) return false;
    if (!term) return true;
    return customerName(o).toLowerCase().includes(term)
      || o.id?.toLowerCase().includes(term)
      || String(o.orderNumber || '').toLowerCase().includes(term)
      || orderLines(o).some(l => l.name.toLowerCase().includes(term) || (l.sku || '').toLowerCase().includes(term));
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Orders</h1>
          <p className="text-sm text-zinc-500 mt-1">Manage and track customer sales orders.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/dashboard/reports"><Button variant="outline">Sales reports</Button></Link>
          <Button className="gap-2" onClick={() => setIsAdding(true)}>
            <Plus className="w-4 h-4" /> Create Order
          </Button>
        </div>
      </div>

      {owing.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Wallet className="w-5 h-5 text-red-700 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-red-900">{rm(totalOwed)} owed by {owing.length} customer{owing.length === 1 ? '' : 's'}</p>
                <p className="text-xs text-red-800">Unpaid and part-paid orders. Record a payment when the money comes in.</p>
              </div>
            </div>
            <Button variant="outline" className="bg-white" onClick={() => setPaymentFilter(paymentFilter === 'Owes money' ? 'All' : 'Owes money')}>
              {paymentFilter === 'Owes money' ? 'Show all orders' : 'Show who owes'}
            </Button>
          </div>
          {paymentFilter === 'Owes money' && (
            <ul className="mt-3 divide-y divide-red-100 bg-white rounded-lg border border-red-100">
              {owing.map(d => {
                const wa = d.phone ? whatsappLink(d.phone, `Hi ${d.name}, a friendly reminder about your balance of ${rm(d.owed)} with ${business?.name || 'us'}. Thank you!`) : '';
                return (
                  <li key={d.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="font-medium text-zinc-900">{d.name} <span className="text-xs font-normal text-zinc-500">· {d.orders.length} order{d.orders.length === 1 ? '' : 's'}</span></span>
                    <span className="flex items-center gap-3">
                      {wa && <a href={wa} target="_blank" rel="noreferrer" className="text-xs font-medium text-emerald-700 hover:underline">WhatsApp reminder</a>}
                      <span className="font-semibold text-red-700">{rm(d.owed)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {isAdding && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100 sticky top-0 bg-white">
              <h2 className="font-semibold text-zinc-900">New Sales Order</h2>
              <button aria-label="Close" onClick={closeForm} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddOrder} className="p-4 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-zinc-700 mb-1">Customer Name *</label>
                  <Input required value={formData.customer} onChange={e => setFormData({ ...formData, customer: e.target.value })} placeholder="e.g. Aiman, or Walk-in" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-700 mb-1">Phone (for WhatsApp)</label>
                  <Input value={formData.customerPhone} onChange={e => setFormData({ ...formData, customerPhone: e.target.value })} placeholder="e.g. 012-345 6789" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Products *</label>
                <div className="space-y-2">
                  {formData.lines.map((line, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-start">
                      <div className="col-span-12 sm:col-span-6 space-y-1">
                        <select aria-label={`Product ${i + 1}`} className={selectClass} value={line.productId} onChange={e => pickProduct(i, e.target.value)}>
                          <option value="">Choose a product…</option>
                          {products.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name}{p.sku ? ` (${p.sku})` : ''}{typeof p.stock === 'number' ? ` · ${p.stock} left` : ''}
                            </option>
                          ))}
                          <option value={OTHER}>Other item…</option>
                        </select>
                        {line.productId === OTHER && (
                          <Input aria-label={`Item name ${i + 1}`} value={line.name} onChange={e => setLine(i, { name: e.target.value })} placeholder="Item name" />
                        )}
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Input aria-label={`Quantity ${i + 1}`} type="number" min="1" step="1" value={line.quantity} onChange={e => setLine(i, { quantity: e.target.value })} placeholder="Qty" />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <Input aria-label={`Unit price ${i + 1}`} type="number" min="0" step="0.01" value={line.unitPrice} onChange={e => setLine(i, { unitPrice: e.target.value })} placeholder="Price (RM)" />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-center pt-2">
                        {formData.lines.length > 1 && (
                          <button type="button" aria-label={`Remove product ${i + 1}`} className="text-zinc-400 hover:text-red-600"
                            onClick={() => setFormData(f => ({ ...f, lines: f.lines.filter((_, j) => j !== i) }))}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" className="mt-2 text-sm font-medium text-zinc-700 hover:text-zinc-900"
                  onClick={() => setFormData(f => ({ ...f, lines: [...f.lines, emptyLine()] }))}>
                  + Add another product
                </button>
                <p className="text-xs text-zinc-500 mt-1">Change the price for a walk-in or special price.</p>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-zinc-700 mb-1">Delivery fee (RM)</label>
                  <Input type="number" min="0" step="0.01" value={formData.shippingFee} onChange={e => setFormData({ ...formData, shippingFee: e.target.value })} placeholder="0.00" />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <p className="text-sm text-zinc-600">Total: <span className="text-lg font-semibold text-zinc-900">{rm(formTotal)}</span></p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-zinc-700 mb-1">Payment</label>
                  <select className={selectClass} value={formData.paymentStatus} onChange={e => setFormData({ ...formData, paymentStatus: e.target.value as PaymentStatus })}>
                    <option value="Paid">Paid</option>
                    <option value="Unpaid">Unpaid (customer owes)</option>
                    <option value="Partial">Part paid</option>
                  </select>
                  {formData.paymentStatus === 'Partial' && (
                    <Input className="mt-2" type="number" min="0" step="0.01" value={formData.amountPaid} onChange={e => setFormData({ ...formData, amountPaid: e.target.value })} placeholder="Amount paid so far (RM)" />
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-700 mb-1">Order status</label>
                  <select className={selectClass} value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })}>
                    {FULFILMENT_STATUSES.filter(s => s !== 'Cancelled').map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Notes</label>
                <Input value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} placeholder="Optional" />
              </div>

              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" checked={formData.lowerStock} onChange={e => setFormData({ ...formData, lowerStock: e.target.checked })} />
                Take these units off stock
              </label>

              {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}

              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={closeForm}>Cancel</Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Order'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {paying && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100">
              <h2 className="font-semibold text-zinc-900">Payment for {customerName(paying)}</h2>
              <button aria-label="Close" onClick={() => setPaying(null)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={savePayment} className="p-4 space-y-4">
              <p className="text-sm text-zinc-600">Order total {rm(paying.total)}</p>
              <select aria-label="Payment status" className={selectClass} value={payForm.paymentStatus} onChange={e => setPayForm({ ...payForm, paymentStatus: e.target.value as PaymentStatus })}>
                {PAYMENT_STATUSES.map(s => <option key={s} value={s}>{s === 'Partial' ? 'Part paid' : s}</option>)}
              </select>
              {payForm.paymentStatus === 'Partial' && (
                <Input type="number" min="0" step="0.01" value={payForm.amountPaid} onChange={e => setPayForm({ ...payForm, amountPaid: e.target.value })} placeholder="Amount paid so far (RM)" />
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setPaying(null)}>Cancel</Button>
                <Button type="submit">Save</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50">
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <Input
                className="pl-9 bg-white"
                placeholder="Search customer, product or SKU..."
                aria-label="Search orders"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            <select aria-label="Filter by payment" className={`${selectClass} sm:w-44`} value={paymentFilter} onChange={e => setPaymentFilter(e.target.value as any)}>
              <option value="All">All payments</option>
              <option value="Owes money">Owes money</option>
              {PAYMENT_STATUSES.map(s => <option key={s} value={s}>{s === 'Partial' ? 'Part paid' : s}</option>)}
            </select>
          </div>
          {unpaidCount > 0 && (
            <label className="flex items-center gap-2 text-xs text-zinc-600">
              <input type="checkbox" checked={showUnpaid} onChange={e => setShowUnpaid(e.target.checked)} />
              Show {unpaidCount} unfinished online checkout{unpaidCount === 1 ? '' : 's'}
            </label>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-zinc-500 uppercase bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="px-6 py-4 font-medium">Order</th>
                <th className="px-6 py-4 font-medium">Date</th>
                <th className="px-6 py-4 font-medium">Customer</th>
                <th className="px-6 py-4 font-medium">Products</th>
                <th className="px-6 py-4 font-medium">Payment</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-zinc-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-zinc-400" />
                    Loading orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-zinc-500">
                    <CreditCard className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
                    {orders.length ? 'No orders match these filters.' : 'No orders recorded yet. Click "Create Order" to log your first sale.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const lines = orderLines(order);
                  const pay = paymentStatusOf(order);
                  const owed = amountOwed(order);
                  const isCheckout = ['Pending Payment', 'Payment Pending', 'Payment Review', 'Paid', 'Refunded'].includes(order.status);
                  return (
                    <tr key={order.id} className="bg-white hover:bg-zinc-50 transition-colors">
                      <td className="px-6 py-4 font-mono text-xs text-zinc-600">{order.orderNumber || `${order.id.slice(0, 8)}...`}</td>
                      <td className="px-6 py-4 text-zinc-500 whitespace-nowrap">{formatDate(order)}</td>
                      <td className="px-6 py-4 font-medium text-zinc-900">
                        {customerName(order)}
                        {(order.customerPhone || order.deliveryLabel) && (
                          <span className="block text-xs font-normal text-zinc-500">
                            {[order.customerPhone, order.deliveryLabel].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {order.shippingAddress && (
                          <span className="block text-xs font-normal text-zinc-500 max-w-xs truncate" title={order.shippingAddress}>{order.shippingAddress}</span>
                        )}
                        {order.notes && <span className="block text-xs font-normal text-zinc-500 max-w-xs truncate" title={order.notes}>{order.notes}</span>}
                        {order.stockWarning && (
                          <span className="block text-xs font-semibold text-amber-700">Paid, but stock ran out. Contact the customer.</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-zinc-600">
                        {lines.length ? lines.map((l, i) => (
                          <span key={i} className="block">
                            {l.quantity}× {l.name || <span className="italic text-zinc-400">No product name</span>}
                            {l.sku && <span className="text-xs text-zinc-400"> · {l.sku}</span>}
                          </span>
                        )) : <span className="italic text-zinc-400">No products saved</span>}
                      </td>
                      <td className="px-6 py-4">
                        <button type="button" onClick={() => openPayment(order)} title="Record a payment"
                          className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium hover:ring-2 hover:ring-zinc-200 ${PAYMENT_BADGE[pay]}`}>
                          {pay === 'Partial' ? 'Part paid' : pay}
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        {isCheckout ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-zinc-100 text-zinc-700">{order.status}</span>
                        ) : (
                          <select aria-label="Order status" value={order.status} onChange={e => updateFulfilment(order, e.target.value)}
                            className="border border-zinc-200 rounded-md px-2 py-1 text-xs bg-white">
                            {[...new Set([order.status, ...FULFILMENT_STATUSES])].filter(Boolean).map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        )}
                      </td>
                      <td className="px-6 py-4 font-medium text-zinc-900 whitespace-nowrap">
                        {rm(order.total)}
                        {owed > 0 && <span className="block text-xs font-semibold text-red-700">Owes {rm(owed)}</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
