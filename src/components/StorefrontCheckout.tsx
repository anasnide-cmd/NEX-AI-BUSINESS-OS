import React, { useEffect, useRef, useState } from 'react';
import { Loader2, CheckCircle2, AlertCircle, Phone, Minus, Plus, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deliveryChoices, ShippingSettings, DeliveryOption } from '@/lib/shipping';

interface StorefrontCheckoutProps {
  businessId: string;
  product: { id: string; name: string; price: number; stock?: number };
  clientId: string;
  whatsappLink: string;
  shipping?: ShippingSettings;
}

// The one-time payment SDK uses its own namespace so it can sit next to the
// subscription SDK (which PayPal loads with different options).
let checkoutSdkPromise: Promise<any> | null = null;
function loadCheckoutSdk(clientId: string): Promise<any> {
  if ((window as any).paypalCheckout) return Promise.resolve((window as any).paypalCheckout);
  if (checkoutSdkPromise) return checkoutSdkPromise;
  checkoutSdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = 'paypal-checkout-sdk';
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=MYR&intent=capture&components=buttons`;
    script.setAttribute('data-namespace', 'paypalCheckout');
    script.async = true;
    script.onload = () => resolve((window as any).paypalCheckout);
    script.onerror = () => {
      checkoutSdkPromise = null;
      reject(new Error('PayPal failed to load'));
    };
    document.body.appendChild(script);
  });
  return checkoutSdkPromise;
}

export const StorefrontCheckout: React.FC<StorefrontCheckoutProps> = ({ businessId, product, clientId, whatsappLink, shipping }) => {
  const [quantity, setQuantity] = useState(1);
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '' });
  const [step, setStep] = useState<'details' | 'pay' | 'done'>('details');
  const [error, setError] = useState<string | null>(null);
  const [sdkLoading, setSdkLoading] = useState(false);
  const [paidOrderId, setPaidOrderId] = useState<string | null>(null);
  const buttonsRef = useRef<HTMLDivElement>(null);
  const orderIdRef = useRef<string | null>(null);

  const maxQty = typeof product.stock === 'number' ? Math.max(1, Math.min(99, product.stock)) : 99;
  const subtotal = Math.round((product.price || 0) * quantity * 100) / 100;
  const choices = deliveryChoices(shipping, subtotal);
  const [delivery, setDelivery] = useState<DeliveryOption>(choices[0].id);
  const choice = choices.find(c => c.id === delivery) || choices[0];
  const total = Math.round((subtotal + choice.fee) * 100) / 100;
  const needsAddress = Boolean(shipping?.enabled) && choice.id !== 'pickup';

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter your name and a valid email.');
      return;
    }
    if (needsAddress && !form.address.trim()) {
      setError('Please enter your delivery address.');
      return;
    }
    setError(null);
    setStep('pay');
  };

  useEffect(() => {
    if (step !== 'pay') return;
    let cancelled = false;
    setSdkLoading(true);

    loadCheckoutSdk(clientId)
      .then((paypal) => {
        if (cancelled || !buttonsRef.current || !paypal?.Buttons) return;
        buttonsRef.current.innerHTML = '';
        paypal.Buttons({
          style: { shape: 'pill', layout: 'vertical', height: 44 },
          createOrder: async () => {
            setError(null);
            const res = await fetch('/api/storefront/checkout/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                businessId,
                items: [{ productId: product.id, quantity }],
                customer: form,
                delivery: choice.id
              })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.paypalOrderId) {
              throw new Error(data.error || 'Could not start the payment.');
            }
            orderIdRef.current = data.orderId;
            return data.paypalOrderId;
          },
          onApprove: async () => {
            const res = await fetch('/api/storefront/checkout/capture', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ orderId: orderIdRef.current })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
              setPaidOrderId(data.orderId);
              setStep('done');
            } else {
              setError(data.error || 'The payment could not be confirmed.');
            }
          },
          onCancel: () => setError('Payment cancelled. You have not been charged.'),
          onError: (err: any) => {
            console.warn('Storefront checkout error:', err);
            setError(err?.message && !String(err.message).includes('Window') ? err.message : 'The payment could not be completed. Please try again or order via WhatsApp.');
          }
        }).render(buttonsRef.current);
      })
      .catch(() => {
        if (!cancelled) setError('PayPal could not be loaded. Please order via WhatsApp instead.');
      })
      .finally(() => {
        if (!cancelled) setSdkLoading(false);
      });

    return () => {
      cancelled = true;
      if (buttonsRef.current) buttonsRef.current.innerHTML = '';
    };
  }, [step, clientId, businessId, product.id, quantity, choice.id]);

  if (step === 'done') {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-2">
        <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h4 className="text-base font-bold text-emerald-900">Payment received!</h4>
        <p className="text-xs text-emerald-700">
          Thank you, {form.name.split(' ')[0]}. Your order for {quantity}× <strong>{product.name}</strong> (RM {total.toFixed(2)}) is confirmed.
        </p>
        <p className="text-[11px] font-mono text-emerald-800">Order ID: {paidOrderId}</p>
        {whatsappLink && (
          <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-emerald-700 underline">
            <Phone className="w-3 h-3" /> Message the store about delivery
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="pt-4 border-t border-zinc-100 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs text-zinc-500 font-bold uppercase block">Total</span>
          <span className="text-2xl font-extrabold text-zinc-900">RM {total.toFixed(2)}</span>
          {choice.fee > 0 && (
            <span className="block text-xs text-zinc-500">incl. RM {choice.fee.toFixed(2)} delivery</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={step !== 'details' || quantity <= 1}
            onClick={() => setQuantity(q => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="w-8 h-8 rounded-full border border-zinc-200 flex items-center justify-center disabled:opacity-40"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="w-6 text-center text-sm font-semibold" aria-live="polite">{quantity}</span>
          <button
            type="button"
            disabled={step !== 'details' || quantity >= maxQty}
            onClick={() => setQuantity(q => Math.min(maxQty, q + 1))}
            aria-label="Increase quantity"
            className="w-8 h-8 rounded-full border border-zinc-200 flex items-center justify-center disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {step === 'details' ? (
        <form onSubmit={handleContinue} className="space-y-2">
          {choices.length > 1 && (
            <fieldset className="space-y-1">
              <legend className="text-xs font-semibold text-zinc-600 mb-1">Delivery</legend>
              {choices.map(c => (
                <label key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs cursor-pointer has-[:checked]:border-zinc-900">
                  <span className="flex items-center gap-2">
                    <input type="radio" name="delivery" value={c.id} checked={delivery === c.id} onChange={() => setDelivery(c.id)} />
                    {c.label}
                  </span>
                  <span className="font-semibold">{c.fee > 0 ? `RM ${c.fee.toFixed(2)}` : 'Free'}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input required aria-label="Full name" autoComplete="name" placeholder="Full name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="bg-white text-xs h-9" />
            <Input required type="email" aria-label="Email" autoComplete="email" placeholder="Email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="bg-white text-xs h-9" />
            <Input type="tel" aria-label="Phone" autoComplete="tel" placeholder="Phone (for delivery)" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className="bg-white text-xs h-9" />
            <Input required={needsAddress} aria-label="Delivery address" autoComplete="street-address" placeholder={choice.id === 'pickup' ? 'Delivery address (not needed for pickup)' : 'Delivery address'} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="bg-white text-xs h-9" />
          </div>
          <Button type="submit" className="w-full bg-zinc-900 text-white font-bold">Continue to payment</Button>
        </form>
      ) : (
        <div className="space-y-2">
          {sdkLoading && (
            <div className="flex items-center justify-center py-3 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading secure payment...
            </div>
          )}
          <div ref={buttonsRef} />
          <button type="button" onClick={() => { setStep('details'); setError(null); }} className="text-[11px] text-zinc-500 underline w-full text-center">
            Edit details
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600 flex items-start gap-1">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> <span>{error}</span>
        </p>
      )}

      {whatsappLink && (
        <>
          <div className="flex items-center gap-2 text-[10px] text-zinc-400">
            <div className="flex-1 border-t border-zinc-100" /> or <div className="flex-1 border-t border-zinc-100" />
          </div>
          <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="block">
            <Button type="button" variant="outline" className="w-full gap-2 text-emerald-700 border-emerald-200 font-semibold">
              <Phone className="w-4 h-4" /> Order via WhatsApp
            </Button>
          </a>
        </>
      )}
      <p className="text-[10px] text-zinc-500 text-center flex items-center justify-center gap-1">
        <ShieldCheck className="w-3 h-3 text-emerald-600" /> Pay securely with PayPal or card.
      </p>
    </div>
  );
};
