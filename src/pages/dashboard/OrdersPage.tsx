import React, { useState, useEffect } from 'react';
import { Search, Filter, Eye, Plus, X, Loader2, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/services/firestore';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { runAutomationsFor } from '@/services/automations';

export default function OrdersPage() {
  const { user, business } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  // Checkouts a shopper started but never paid for are hidden unless asked for.
  const [showUnpaid, setShowUnpaid] = useState(false);

  const [formData, setFormData] = useState({
    customer: '',
    items: '',
    total: '',
    status: 'Completed',
  });

  const fetchOrders = async () => {
    if (!user) return;
    try {
      const q = query(collection(db, 'orders'), where('userId', '==', user.uid));
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrders(items);
    } catch (err) {
      console.error("Error fetching orders:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (business?.id && user) {
      fetchOrders();
    } else {
      setLoading(false);
    }
  }, [business?.id, user]);

  const handleAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !user) return;
    setSubmitting(true);
    try {
      const numericTotal = parseFloat(formData.total) || 0;
      const orderRef = await addDoc(collection(db, 'orders'), {
        businessId: business.id,
        userId: user.uid,
        customer: formData.customer,
        items: formData.items,
        total: numericTotal,
        status: formData.status,
        date: new Date().toLocaleDateString(),
        createdAt: serverTimestamp()
      });
      // Runs in the background; automation errors never block saving the order.
      runAutomationsFor('new_order', {
        businessId: business.id,
        userId: user.uid,
        storeName: business.name,
        order: { id: orderRef.id, customer: formData.customer, total: numericTotal, items: formData.items }
      });
      setIsAdding(false);
      setFormData({ customer: '', items: '', total: '', status: 'Completed' });
      fetchOrders();
    } catch (err) {
      console.error("Error adding order:", err);
    } finally {
      setSubmitting(false);
    }
  };

  const unpaidCount = orders.filter(o => o.status === 'Pending Payment').length;
  const filteredOrders = orders.filter(o =>
    (showUnpaid || o.status !== 'Pending Payment') && (
      o.customer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.id?.toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Orders</h1>
          <p className="text-sm text-zinc-500 mt-1">Manage and track customer sales orders.</p>
        </div>
        <Button className="gap-2" onClick={() => setIsAdding(true)}>
          <Plus className="w-4 h-4" /> Create Order
        </Button>
      </div>

      {isAdding && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100">
              <h2 className="font-semibold text-zinc-900">New Sales Order</h2>
              <button aria-label="Close" onClick={() => setIsAdding(false)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddOrder} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Customer Name *</label>
                <Input required value={formData.customer} onChange={e => setFormData({...formData, customer: e.target.value})} placeholder="e.g. Jane Smith" />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Order Items *</label>
                <Input required value={formData.items} onChange={e => setFormData({...formData, items: e.target.value})} placeholder="e.g. Premium Subscription x1" />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Total Amount (RM) *</label>
                <Input required type="number" step="0.01" value={formData.total} onChange={e => setFormData({...formData, total: e.target.value})} placeholder="0.00" />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Status</label>
                <select
                  value={formData.status}
                  onChange={e => setFormData({...formData, status: e.target.value})}
                  className="w-full border border-zinc-200 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900"
                >
                  <option value="Completed">Completed</option>
                  <option value="Processing">Processing</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsAdding(false)}>Cancel</Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Order'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <Input
              className="pl-9 bg-white"
              placeholder="Search orders..."
              aria-label="Search orders"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
          {unpaidCount > 0 && (
            <label className="flex items-center gap-2 text-xs text-zinc-600">
              <input type="checkbox" checked={showUnpaid} onChange={e => setShowUnpaid(e.target.checked)} />
              Show {unpaidCount} unpaid checkout{unpaidCount === 1 ? '' : 's'}
            </label>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-zinc-500 uppercase bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="px-6 py-4 font-medium">Order ID</th>
                <th className="px-6 py-4 font-medium">Date</th>
                <th className="px-6 py-4 font-medium">Customer</th>
                <th className="px-6 py-4 font-medium">Items</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-zinc-400" />
                    Loading orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-500">
                    <CreditCard className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
                    No orders recorded yet. Click "Create Order" to log your first sale.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="bg-white hover:bg-zinc-50 transition-colors">
                    <td className="px-6 py-4 font-mono text-xs text-zinc-600">{order.id.slice(0, 8)}...</td>
                    <td className="px-6 py-4 text-zinc-500">{order.date || 'Today'}</td>
                    <td className="px-6 py-4 font-medium text-zinc-900">
                      {order.customer}
                      {(order.customerPhone || order.deliveryLabel) && (
                        <span className="block text-xs font-normal text-zinc-500">
                          {[order.customerPhone, order.deliveryLabel].filter(Boolean).join(' · ')}
                        </span>
                      )}
                      {order.shippingAddress && (
                        <span className="block text-xs font-normal text-zinc-500 max-w-xs truncate" title={order.shippingAddress}>{order.shippingAddress}</span>
                      )}
                      {order.stockWarning && (
                        <span className="block text-xs font-semibold text-amber-700">Paid, but stock ran out. Contact the customer.</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-zinc-600">{order.items || '-'}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                        ${order.status === 'Completed' || order.status === 'Paid' ? 'bg-emerald-50 text-emerald-700' :
                          order.status === 'Processing' ? 'bg-blue-50 text-blue-700' :
                          'bg-zinc-100 text-zinc-700'}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium text-zinc-900">RM {(Number(order.total) || 0).toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
