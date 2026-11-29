import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Pencil, Trash2, Loader2, X, ImagePlus, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { db } from '@/services/firestore';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { runAutomationsFor } from '@/services/automations';
import { limitsFor, atLimit } from '@/constants/planLimits';
import { uploadProductImage } from '@/services/productImages';

const STATUSES = ['Active', 'Low Stock', 'Out of Stock', 'Draft'] as const;

const EMPTY_FORM = {
  name: '',
  sku: '',
  price: '',
  stock: '',
  status: 'Active',
  description: '',
  imageUrl: ''
};

const selectClass = 'flex h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white px-3 py-2 text-sm ring-offset-white dark:ring-offset-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-400';

export default function ProductsPage() {
  const { user, business } = useAuth();
  const { toastSuccess, toastError, confirm } = useToast();
  const planLimits = limitsFor(business?.subscription);
  const [limitMessage, setLimitMessage] = useState('');
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // null = closed, 'new' = adding, otherwise the id of the product being edited
  const [editing, setEditing] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [formData, setFormData] = useState(EMPTY_FORM);

  const fetchProducts = async () => {
    if (!user) return;
    try {
      const q = query(collection(db, 'products'), where('userId', '==', user.uid));
      const snapshot = await getDocs(q);
      setProducts(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('Error fetching products:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (business?.id && user) {
      fetchProducts();
    } else {
      setLoading(false);
    }
  }, [business?.id, user]);

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter(p =>
      (statusFilter === 'All' || p.status === statusFilter) &&
      (!term || String(p.name || '').toLowerCase().includes(term) || String(p.sku || '').toLowerCase().includes(term))
    );
  }, [products, search, statusFilter]);

  const openAdd = () => {
    if (atLimit(products.length, planLimits.products)) {
      setLimitMessage(`The ${planLimits.name} plan allows up to ${planLimits.products} products. Upgrade on the Subscriptions page to add more.`);
      return;
    }
    setLimitMessage('');
    setFormError('');
    setFormData(EMPTY_FORM);
    setEditing('new');
  };

  const openEdit = (product: any) => {
    setFormError('');
    setFormData({
      name: product.name || '',
      sku: product.sku || '',
      price: product.price != null ? String(product.price) : '',
      stock: product.stock != null ? String(product.stock) : '',
      status: product.status || 'Active',
      description: product.description || '',
      imageUrl: product.imageUrl || ''
    });
    setEditing(product.id);
  };

  const handlePhoto = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploading(true);
    setFormError('');
    try {
      const url = await uploadProductImage(user.uid, file);
      setFormData(f => ({ ...f, imageUrl: url }));
    } catch (err: any) {
      console.error('Photo upload failed:', err);
      setFormError(err?.code?.startsWith?.('storage/')
        ? 'Photo upload is not available right now. You can paste an image link instead.'
        : (err?.message || 'Could not upload this photo.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !user || !editing) return;
    const imageUrl = formData.imageUrl.trim();
    if (imageUrl && !/^https:\/\//i.test(imageUrl)) {
      setFormError('The image link must start with https://');
      return;
    }
    setSubmitting(true);
    const stock = parseInt(formData.stock) || 0;
    const fields = {
      name: formData.name.trim(),
      sku: formData.sku.trim(),
      price: parseFloat(formData.price) || 0,
      stock,
      status: formData.status,
      description: formData.description.trim().slice(0, 2000),
      imageUrl
    };
    try {
      let productId = editing;
      if (editing === 'new') {
        const productRef = await addDoc(collection(db, 'products'), {
          ...fields,
          businessId: business.id,
          userId: user.uid,
          createdAt: serverTimestamp()
        });
        productId = productRef.id;
        toastSuccess('Product added', fields.name);
      } else {
        await updateDoc(doc(db, 'products', editing), { ...fields, updatedAt: serverTimestamp() });
        toastSuccess('Product updated', fields.name);
      }
      // Runs in the background; automation errors never block saving the product.
      runAutomationsFor('low_stock', {
        businessId: business.id,
        userId: user.uid,
        storeName: business.name,
        product: { id: productId, name: fields.name, stock }
      });
      setEditing(null);
      setFormData(EMPTY_FORM);
      fetchProducts();
    } catch (err) {
      console.error('Error saving product:', err);
      setFormError('Could not save this product. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (product: any) => {
    confirm({
      title: 'Delete product?',
      description: `"${product.name}" will be removed from your catalog and storefront.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'products', product.id));
          setProducts(prev => prev.filter(p => p.id !== product.id));
          toastSuccess('Product deleted');
        } catch (err) {
          console.error('Error deleting product:', err);
          toastError('Could not delete this product.');
        }
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">Products</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">Manage your inventory and product catalog.</p>
        </div>
        <Button className="gap-2" onClick={openAdd}>
          <Plus className="w-4 h-4" /> Add Product
        </Button>
      </div>

      {limitMessage && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          {limitMessage}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 dark:bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="product-form-title">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100 dark:border-zinc-800">
              <h2 id="product-form-title" className="font-semibold text-zinc-900 dark:text-white">
                {editing === 'new' ? 'Add New Product' : 'Edit Product'}
              </h2>
              <button onClick={() => setEditing(null)} aria-label="Close" className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-4">
              <div>
                <span className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Photo</span>
                <div className="flex items-center gap-3">
                  <div className="w-20 h-20 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                    {formData.imageUrl ? (
                      <img src={formData.imageUrl} alt="Product photo preview" className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-7 h-7 text-zinc-300" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-2 flex-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800">
                      {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                      {uploading ? 'Uploading...' : formData.imageUrl ? 'Change photo' : 'Upload photo'}
                      <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={e => handlePhoto(e.target.files?.[0])} />
                    </label>
                    {formData.imageUrl && (
                      <button type="button" className="block text-xs text-zinc-500 underline" onClick={() => setFormData({ ...formData, imageUrl: '' })}>
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
                <label htmlFor="product-image-url" className="sr-only">Image link</label>
                <Input id="product-image-url" className="mt-2 text-xs" value={formData.imageUrl} onChange={e => setFormData({ ...formData, imageUrl: e.target.value })} placeholder="or paste an image link (https://...)" />
              </div>
              <div>
                <label htmlFor="product-name" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Product Name *</label>
                <Input id="product-name" required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Premium T-Shirt" />
              </div>
              <div>
                <label htmlFor="product-description" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
                <textarea
                  id="product-description"
                  rows={3}
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Size, material, what's included..."
                  className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="product-sku" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">SKU</label>
                <Input id="product-sku" value={formData.sku} onChange={e => setFormData({ ...formData, sku: e.target.value })} placeholder="e.g. TSHIRT-01" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="product-price" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Price (RM) *</label>
                  <Input id="product-price" required type="number" inputMode="decimal" step="0.01" min="0" value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} placeholder="0.00" />
                </div>
                <div>
                  <label htmlFor="product-stock" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Stock *</label>
                  <Input id="product-stock" required type="number" inputMode="numeric" min="0" value={formData.stock} onChange={e => setFormData({ ...formData, stock: e.target.value })} placeholder="0" />
                </div>
              </div>
              <div>
                <label htmlFor="product-status" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Status</label>
                <select id="product-status" className={selectClass} value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })}>
                  {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <p className="text-xs text-zinc-500 mt-1">Draft products are hidden from your storefront.</p>
              </div>
              {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={submitting || uploading}>
                  {submitting ? 'Saving...' : 'Save Product'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50 dark:bg-zinc-950/40">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" aria-hidden="true" />
            <Input className="pl-9" placeholder="Search by name or SKU..." aria-label="Search products" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <select aria-label="Filter by status" className={`${selectClass} sm:w-auto`} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="All">All Status</option>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-zinc-500 dark:text-zinc-400 uppercase bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-6 py-4 font-medium">Product</th>
                <th className="px-6 py-4 font-medium">SKU</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Inventory</th>
                <th className="px-6 py-4 font-medium">Price</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-500 dark:text-zinc-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-zinc-400 dark:text-zinc-500" />
                    Loading products...
                  </td>
                </tr>
              ) : visibleProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-500 dark:text-zinc-400">
                    {products.length === 0 ? 'No products found. Add your first product to get started.' : 'No products match your search.'}
                  </td>
                </tr>
              ) : (
                visibleProducts.map((product) => (
                  <tr key={product.id} className="bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
                    <td className="px-6 py-4 font-medium text-zinc-900 dark:text-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-md bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                          {product.imageUrl ? (
                            <img src={product.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-4 h-4 text-zinc-300" aria-hidden="true" />
                          )}
                        </div>
                        <span>{product.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-zinc-500 dark:text-zinc-400">{product.sku || '-'}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                        ${product.status === 'Active' ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' :
                           product.status === 'Low Stock' ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800' :
                           product.status === 'Draft' ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700' :
                           'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'}`}>
                        {product.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-zinc-600 dark:text-zinc-300">{product.stock} in stock</td>
                    <td className="px-6 py-4 text-zinc-600 dark:text-zinc-300">RM {Number(product.price || 0).toFixed(2)}</td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button onClick={() => openEdit(product)} aria-label={`Edit ${product.name}`} className="p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(product)} aria-label={`Delete ${product.name}`} className="p-2 text-zinc-400 hover:text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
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
