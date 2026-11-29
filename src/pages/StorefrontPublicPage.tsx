import React, { useState, useEffect } from 'react';
import { isSampleReview } from '@/lib/sampleContent';
import { useParams, Link } from 'react-router-dom';
import {
  Store, Loader2, MessageSquare, CheckCircle2, Star, Clock, Phone, MapPin,
  X, Send, Bot, ExternalLink, ChevronDown, Sparkles, Tag, ShoppingBag, ShieldCheck,
  Repeat
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { db } from '@/services/firestore';
import { doc, getDoc, collection, query, where, getDocs, setDoc, deleteDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { PayPalSubscriptionButton } from '@/components/PayPalSubscriptionButton';
import { storeWhatsAppDigits } from '@/lib/whatsapp';
import { StorefrontCheckout } from '@/components/StorefrontCheckout';

export default function StorefrontPublicPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [loading, setLoading] = useState(true);
  const [business, setBusiness] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);

  // Selected product modal for checkout / inquiry / subscription
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [purchaseType, setPurchaseType] = useState<'onetime' | 'subscription'>('onetime');
  const [subscriptionFrequency, setSubscriptionFrequency] = useState<'weekly' | 'monthly' | 'bi-monthly'>('monthly');
  const [subscriberName, setSubscriberName] = useState('');
  const [subscriberEmail, setSubscriberEmail] = useState('');
  const [subscriptionSuccess, setSubscriptionSuccess] = useState(false);
  const [confirmedSubscriptionId, setConfirmedSubscriptionId] = useState<string | null>(null);
  // Online checkout is on only when the server has PayPal keys and Firestore access.
  const [checkoutConfig, setCheckoutConfig] = useState<{ enabled: boolean; clientId: string }>({ enabled: false, clientId: '' });
  // Storefront subscriptions use demo PayPal plans, so they are offered only in demo mode.
  const [paypalDemoMode, setPaypalDemoMode] = useState(true);

  useEffect(() => {
    fetch('/api/storefront/checkout-config')
      .then(r => (r.ok ? r.json() : null))
      .then(cfg => { if (cfg) setCheckoutConfig({ enabled: Boolean(cfg.enabled), clientId: cfg.clientId || '' }); })
      .catch(() => {});
    fetch('/api/paypal/config')
      .then(r => (r.ok ? r.json() : null))
      .then(cfg => { if (cfg) setPaypalDemoMode(cfg.demoMode !== false); })
      .catch(() => {});
  }, []);

  // AI Concierge Chat Widget state
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'bot' | 'user'; text: string; time: string }>>([]);
  const [chatInput, setChatInput] = useState('');
  const [isBotThinking, setIsBotThinking] = useState(false);

  // Real-time visitor presence ping
  useEffect(() => {
    if (!businessId) return;

    let sessionVisitorId = sessionStorage.getItem(`nex_vis_${businessId}`);
    if (!sessionVisitorId) {
      sessionVisitorId = `vis_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      sessionStorage.setItem(`nex_vis_${businessId}`, sessionVisitorId);
    }

    const visitorRef = doc(db, 'storefront_visitors', sessionVisitorId);

    const pingPresence = async () => {
      try {
        await setDoc(visitorRef, {
          businessId: businessId,
          visitorId: sessionVisitorId,
          page: window.location.pathname,
          device: /Mobile|Android|iP(hone|od|ad)/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop',
          lastSeen: new Date().toISOString(),
          lastSeenTimestamp: Date.now(),
          joinedAt: sessionStorage.getItem(`nex_vis_joined_${businessId}`) || new Date().toISOString()
        }, { merge: true });

        if (!sessionStorage.getItem(`nex_vis_joined_${businessId}`)) {
          sessionStorage.setItem(`nex_vis_joined_${businessId}`, new Date().toISOString());
        }
      } catch (err) {
        // Silently ignore ping errors
      }
    };

    pingPresence();
    // Every 30 seconds is enough for a "live visitors" count and keeps Firestore costs down.
    const interval = setInterval(pingPresence, 30000);

    const handleBeforeUnload = () => {
      try {
        deleteDoc(visitorRef);
      } catch {}
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      try {
        deleteDoc(visitorRef);
      } catch {}
    };
  }, [businessId]);

  // Fetch business & product data
  useEffect(() => {
    const fetchStoreData = async () => {
      if (!businessId) return;
      try {
        const docRef = doc(db, 'businesses', businessId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const bizData = { id: docSnap.id, ...docSnap.data() } as any;
          setBusiness(bizData);
          document.title = `${bizData.name || 'Store'} | Online Store`;

          // Initialize AI Bot Welcome Message
          setChatMessages([
            {
              sender: 'bot',
              text: `👋 Hello! Welcome to ${bizData.name}. I can answer quick questions about our products, location, opening hours and how to contact us.`,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
          ]);

          // Fetch products for this business
          const q = query(
            collection(db, 'products'),
            where('businessId', '==', businessId)
          );
          const productsSnap = await getDocs(q);
          const items = productsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
          // Drafts and inactive products aren't for sale yet.
          setProducts(items.filter((item: any) => item.status !== 'Inactive' && item.status !== 'Draft'));
        }
      } catch (err) {
        console.error("Error fetching store data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchStoreData();
  }, [businessId]);

  // AI Store Concierge Chat Submit
  const handleSendChatMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || isBotThinking) return;

    const userText = chatInput.trim();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setChatMessages(prev => [...prev, { sender: 'user', text: userText, time: nowTime }]);
    setChatInput('');
    setIsBotThinking(true);

    try {
      // Simple keyword answers that only repeat what the store has entered. It never invents
      // promises (delivery times, free shipping) on the seller's behalf.
      await new Promise(res => setTimeout(res, 400));
      const cfg = business?.storefrontConfig || {};
      const waDigits = storeWhatsAppDigits(cfg.whatsappPhone);
      const contactLine = waDigits ? `Message us on WhatsApp at +${waDigits}.` : `Please use the contact details on this page.`;

      const lower = userText.toLowerCase();
      let botResponse = `Thank you for asking! `;

      if (lower.includes('hour') || lower.includes('open') || lower.includes('time') || lower.includes('location') || lower.includes('address')) {
        const parts = [
          cfg.address ? `We're at: ${cfg.address}.` : '',
          cfg.businessHours ? `Hours: ${cfg.businessHours}.` : ''
        ].filter(Boolean);
        botResponse += parts.length ? parts.join(' ') : `The store hasn't listed its address or hours yet. ${contactLine}`;
      } else if (lower.includes('product') || lower.includes('item') || lower.includes('buy') || lower.includes('catalog') || lower.includes('price')) {
        if (products.length > 0) {
          const top3 = products.slice(0, 3).map(p => `• ${p.name} (RM ${(p.price || 0).toFixed(2)})`).join('\n');
          botResponse += `We have ${products.length} item${products.length === 1 ? '' : 's'} listed.\n\nA few of them:\n${top3}\n\nTap any item to see details and order.`;
        } else {
          botResponse += `We haven't listed products yet. ${contactLine}`;
        }
      } else if (lower.includes('delivery') || lower.includes('ship') || lower.includes('return') || lower.includes('postage')) {
        botResponse += cfg.shippingInfo ? String(cfg.shippingInfo) : `Please ask the store about delivery, postage and returns. ${contactLine}`;
      } else if (lower.includes('whatsapp') || lower.includes('contact') || lower.includes('phone') || lower.includes('call')) {
        botResponse += contactLine;
      } else {
        botResponse += `I can only answer simple questions about products, location, hours and contact. For anything else: ${contactLine}`;
      }

      setChatMessages(prev => [
        ...prev,
        { sender: 'bot', text: botResponse, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
      ]);
    } catch (err) {
      console.error("AI Concierge error:", err);
    } finally {
      setIsBotThinking(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
      </div>
    );
  }

  if (!business) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 p-4 text-center">
        <Store className="w-12 h-12 text-zinc-400 mb-4" />
        <h1 className="text-2xl font-bold text-zinc-900 mb-2">Store Not Found</h1>
        <p className="text-zinc-500 mb-6">The storefront you are looking for does not exist or has been removed.</p>
        <Link to="/">
          <Button>Return to NEX</Button>
        </Link>
      </div>
    );
  }

  const config = business.storefrontConfig || {
    heroHeadline: `Welcome to ${business.name}`,
    heroSubheadline: business.description || 'Discover our curated selection of products.',
    primaryColor: '#09090b',
    themeMode: 'light',
    fontFamily: 'sans',
    borderRadius: 'rounded',
    announcementEnabled: true,
    announcementText: '✨ Welcome to our official online storefront!',
    announcementBg: '#09090b',
    badgesEnabled: true,
    badges: [
      { title: 'Quality Guarantee', desc: '100% verified authentic items' },
      { title: 'Fast Dispatch', desc: 'Ships nationwide in 24 hours' }
    ],
    whatsappPhone: '',
    aiWidgetEnabled: true
  };

  // Hide made-up sample reviews that older versions put into storefront settings.
  const realReviews = (config.testimonials || []).filter((t: any) => !isSampleReview(t));
  const isDark = config.themeMode === 'dark';
  const isCream = config.themeMode === 'cream';

  // Only offer WhatsApp when the store has set its own number.
  const waDigits = storeWhatsAppDigits(config.whatsappPhone);
  const hasWhatsApp = Boolean(waDigits);
  const formatWhatsAppLink = (prodName?: string, price?: number) => {
    if (!hasWhatsApp) return '';
    const rawPhone = waDigits;
    let msg = `Hi ${business.name}! I am interested in purchasing from your storefront.`;
    if (prodName) {
      msg = `Hi ${business.name}! I would like to order: ${prodName} (RM ${(price || 0).toFixed(2)}). Please advise payment & delivery details!`;
    }
    return `https://wa.me/${rawPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleCustomerSubscriptionApproved = async (subId: string, payerData?: any) => {
    try {
      const discountedPrice = Math.round(((selectedProduct?.price || 0) * 0.9) * 100) / 100;
      await addDoc(collection(db, 'customer_subscriptions'), {
        businessId: businessId,
        userId: business?.userId || 'merchant',
        customerName: subscriberName.trim() || payerData?.payerEmail || 'Store Customer',
        customerEmail: subscriberEmail.trim() || payerData?.payerEmail || 'customer@paypal.com',
        productName: selectedProduct?.name || 'Store Product',
        productId: selectedProduct?.id || 'prod_custom',
        amount: discountedPrice,
        currency: 'MYR',
        frequency: subscriptionFrequency,
        status: 'active',
        paypalSubscriptionId: subId,
        createdAt: serverTimestamp(),
        nextRenewalDate: new Date(Date.now() + 30 * 86400000).toISOString()
      });
      setConfirmedSubscriptionId(subId);
      setSubscriptionSuccess(true);
    } catch (err) {
      console.warn("Could not record customer subscription to Firestore:", err);
      setConfirmedSubscriptionId(subId);
      setSubscriptionSuccess(true);
    }
  };

  const handleCloseModal = () => {
    setSelectedProduct(null);
    setPurchaseType('onetime');
    setSubscriptionSuccess(false);
    setConfirmedSubscriptionId(null);
    setSubscriberName('');
    setSubscriberEmail('');
  };

  return (
    <div className={`min-h-screen flex flex-col relative ${
      config.fontFamily === 'serif' ? 'font-serif' : config.fontFamily === 'mono' ? 'font-mono' : 'font-sans'
    } ${
      isDark ? 'bg-zinc-950 text-white' : isCream ? 'bg-[#fafaf8] text-zinc-900' : 'bg-zinc-50 text-zinc-900'
    }`}>

      {/* 1. Announcement Bar */}
      {config.announcementEnabled && config.announcementText && (
        <div
          className="px-4 py-2.5 text-center text-xs font-semibold text-white tracking-wide shadow-xs"
          style={{ backgroundColor: config.announcementBg || config.primaryColor }}
        >
          {config.announcementText}
        </div>
      )}

      {/* 2. Main Store Navbar */}
      <nav className={`px-6 py-4 border-b sticky top-0 z-20 backdrop-blur-md ${
        isDark ? 'bg-zinc-900/90 border-zinc-800' : 'bg-white/90 border-zinc-200'
      }`}>
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            {business.logoUrl ? (
              <img src={business.logoUrl} alt="Logo" className="w-10 h-10 object-cover rounded-lg shadow-xs" />
            ) : (
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 shadow-md text-white font-extrabold text-lg"
                style={{ backgroundColor: config.primaryColor }}
              >
                {business.name ? business.name.charAt(0).toUpperCase() : 'N'}
              </div>
            )}
            <div>
              <span className="font-extrabold text-xl tracking-tight block">
                {business.name || 'NEX Storefront'}
              </span>
              {business.type && (
                <span className="text-xs text-zinc-400 font-medium">{business.type}</span>
              )}
            </div>
          </div>

          {hasWhatsApp && (
            <a href={formatWhatsAppLink()} target="_blank" rel="noopener noreferrer">
              <Button size="sm" variant="outline" className="gap-2 text-xs font-semibold">
                <Phone className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp Direct
              </Button>
            </a>
          )}
        </div>
      </nav>

      {/* 3. Hero Section (Adaptive based on layoutStyle) */}
      {(() => {
        const layoutStyle = config.layoutStyle || 'modern';

        if (layoutStyle === 'minimal') {
          return (
            <header className={`px-6 py-16 md:py-24 border-b ${
              isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-white'
            }`}>
              <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
                <div className="space-y-4 max-w-2xl text-left">
                  <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest px-2.5 py-1 rounded bg-zinc-100 text-zinc-700 border border-zinc-200">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    <span>Curated Official Collection</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-zinc-900 dark:text-white">
                    {config.heroHeadline || `Welcome to ${business.name}`}
                  </h1>
                  <p className="text-zinc-500 text-sm sm:text-base leading-relaxed">
                    {config.heroSubheadline}
                  </p>
                </div>
                <div className="shrink-0">
                  <a href="#catalog">
                    <Button
                      style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                      className="px-8 py-5 text-sm font-bold shadow-xs hover:opacity-90 rounded-lg"
                    >
                      {config.heroCtaText || 'Explore Catalog'}
                    </Button>
                  </a>
                </div>
              </div>
            </header>
          );
        }

        if (layoutStyle === 'bold') {
          return (
            <header className="px-6 py-12 max-w-6xl mx-auto w-full">
              <div className="p-8 md:p-14 rounded-3xl bg-gradient-to-r from-zinc-900 via-zinc-800 to-black text-white shadow-2xl relative overflow-hidden border border-zinc-700">
                <div className="relative z-10 max-w-2xl space-y-5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full bg-amber-500 text-black uppercase tracking-wider shadow">
                    🔥 High Impact Store
                  </span>
                  <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-none">
                    {config.heroHeadline || `Welcome to ${business.name}`}
                  </h1>
                  <p className="text-zinc-300 text-sm sm:text-base leading-relaxed">
                    {config.heroSubheadline}
                  </p>
                  <div>
                    <a href="#catalog">
                      <Button
                        style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                        className="px-10 py-6 text-base font-black shadow-xl hover:scale-105 transition-transform rounded-full"
                      >
                        {config.heroCtaText || 'Shop Collection Now'}
                      </Button>
                    </a>
                  </div>
                </div>
              </div>
            </header>
          );
        }

        if (layoutStyle === 'boutique') {
          return (
            <header className={`px-6 py-20 text-center border-y-2 border-amber-600/40 ${
              isDark ? 'bg-zinc-950 text-amber-100' : 'bg-[#faf7f2] text-amber-950'
            }`}>
              <div className="max-w-3xl mx-auto space-y-5">
                <div className="w-12 h-12 rounded-full border-2 border-amber-500/60 mx-auto flex items-center justify-center text-amber-600 shadow-xs">
                  <Star className="w-5 h-5 fill-amber-500" />
                </div>
                <h1 className="text-3xl sm:text-5xl font-serif font-extrabold tracking-tight leading-tight">
                  {config.heroHeadline || `Welcome to ${business.name}`}
                </h1>
                <p className="text-amber-900/70 dark:text-amber-200/70 text-sm sm:text-base font-serif italic max-w-xl mx-auto leading-relaxed">
                  "{config.heroSubheadline}"
                </p>
                <div className="pt-3">
                  <a href="#catalog">
                    <Button
                      style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                      className="px-10 py-5 text-sm font-bold tracking-wider uppercase rounded-full shadow-md hover:opacity-90 border border-amber-300/30"
                    >
                      {config.heroCtaText || 'Discover Boutique Catalog'}
                    </Button>
                  </a>
                </div>
              </div>
            </header>
          );
        }

        if (layoutStyle === 'bento') {
          return (
            <header className="px-6 py-10 max-w-6xl mx-auto w-full">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Bento Tile 1: Hero Main */}
                <div className="md:col-span-2 p-8 rounded-3xl bg-zinc-900 text-white border border-zinc-800 shadow-lg flex flex-col justify-between space-y-6">
                  <div>
                    <span className="text-xs font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                      Bento Grid Showcase
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-4">
                      {config.heroHeadline || `Welcome to ${business.name}`}
                    </h1>
                    <p className="text-zinc-400 text-xs sm:text-sm mt-2 leading-relaxed">
                      {config.heroSubheadline}
                    </p>
                  </div>
                  <div>
                    <a href="#catalog">
                      <Button
                        style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                        className="px-8 py-5 text-xs font-mono font-bold rounded-xl shadow hover:opacity-90"
                      >
                        {config.heroCtaText || 'Explore Catalog'}
                      </Button>
                    </a>
                  </div>
                </div>

                {/* Bento Tile 2: Live Promo or Hours */}
                <div className="p-6 rounded-3xl bg-emerald-900/30 border border-emerald-700/50 flex flex-col justify-between space-y-4">
                  <div>
                    <span className="text-xs font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-emerald-900 text-emerald-200">
                      Store Info
                    </span>
                    <h3 className="text-base font-bold text-emerald-300 mt-2">Operating Hours</h3>
                    <p className="text-xs text-emerald-100/80 mt-1">{config.businessHours || 'Mon - Sun: 9AM - 9PM'}</p>
                  </div>
                  {config.promoEnabled && (
                    <div className="p-3 bg-zinc-950 rounded-xl border border-emerald-600/40">
                      <p className="text-xs font-mono text-emerald-400 uppercase font-bold">Flash Code</p>
                      <p className="text-sm font-mono font-extrabold text-white">{config.promoCode || 'NEX20'}</p>
                    </div>
                  )}
                </div>
              </div>
            </header>
          );
        }

        // Default: Modern Ecommerce
        return (
          <header className={`px-6 py-20 md:py-28 text-center border-b ${
            isDark ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-200/60 bg-gradient-to-b from-white to-zinc-50/50'
          }`}>
            <div className="max-w-3xl mx-auto space-y-6">
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight">
                {config.heroHeadline || `Welcome to ${business.name}`}
              </h1>
              <p className="text-zinc-500 text-base sm:text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
                {config.heroSubheadline}
              </p>
              <div className="pt-2">
                <a href="#catalog">
                  <Button
                    style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                    className={`px-10 py-6 text-base font-bold shadow-lg hover:opacity-90 transition-opacity ${
                      config.borderRadius === 'pill' ? 'rounded-full' : config.borderRadius === 'sharp' ? 'rounded-none' : 'rounded-xl'
                    }`}
                  >
                    {config.heroCtaText || 'Explore Catalog'}
                  </Button>
                </a>
              </div>
            </div>
          </header>
        );
      })()}

      {/* 4. Feature Badges Section */}
      {config.badgesEnabled && config.badges?.length > 0 && (
        <section className={`px-6 py-8 border-b ${
          isDark ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200/50 bg-white'
        }`}>
          <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4">
            {config.badges.map((badge: any, i: number) => (
              <div key={i} className="flex items-start gap-3 p-4 rounded-xl border border-zinc-200/60 bg-zinc-50/50">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm text-zinc-900">{badge.title}</h4>
                  <p className="text-xs text-zinc-500 mt-0.5">{badge.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Promotional Countdown Banner */}
      {config.promoEnabled && config.promoHeadline && (
        <section className="max-w-6xl mx-auto w-full px-6 py-8">
          <div className="p-6 md:p-8 rounded-3xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2">
              <span className="text-xs font-mono font-bold uppercase tracking-widest bg-black/20 px-3 py-1 rounded-full inline-block">
                🔥 Limited Flash Campaign
              </span>
              <h2 className="text-2xl md:text-3xl font-extrabold">{config.promoHeadline}</h2>
              <p className="text-sm md:text-base text-white/90">{config.promoSubheadline}</p>
            </div>

            <div className="bg-white/20 backdrop-blur-md p-4 rounded-2xl text-center border border-white/30 shrink-0 w-full md:w-auto">
              <p className="text-xs font-bold uppercase tracking-wider">Use Promo Code</p>
              <p className="text-2xl font-mono font-extrabold tracking-widest mt-1 text-yellow-300">{config.promoCode || 'NEX20'}</p>
            </div>
          </div>
        </section>
      )}

      {/* 6. Product Catalog Section */}
      <section id="catalog" className="px-6 py-16 flex-1 max-w-6xl mx-auto w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Our Product Catalog</h2>
            <p className="text-xs text-zinc-500 mt-1">Explore our latest inventory and place direct orders.</p>
          </div>
          <span className="text-xs font-bold text-zinc-500 bg-zinc-200/60 px-3 py-1.5 rounded-full w-fit">
            {products.length} Items Available
          </span>
        </div>

        {products.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {products.map((product) => (
              <div
                key={product.id}
                onClick={() => setSelectedProduct(product)}
                className={`group rounded-2xl border overflow-hidden transition-all duration-200 hover:shadow-xl cursor-pointer flex flex-col ${
                  isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
                }`}
              >
                <div className="aspect-square bg-zinc-100 flex items-center justify-center border-b border-zinc-100 relative group-hover:scale-105 transition-transform duration-300">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <Store className="w-16 h-16 text-zinc-300" />
                  )}
                  {product.sku && (
                    <span className="absolute top-3 left-3 text-xs font-mono bg-black/70 text-white px-2 py-0.5 rounded-md">
                      SKU: {product.sku}
                    </span>
                  )}
                </div>

                <div className="p-5 flex flex-col flex-1 space-y-2">
                  <h3 className="font-bold text-base line-clamp-1">{product.name}</h3>
                  <p className="text-xs text-zinc-500 line-clamp-2 leading-snug">
                    {product.description || ''}
                  </p>

                  <div className="mt-auto pt-4 flex items-center justify-between border-t border-zinc-100">
                    <div>
                      <span className="text-xs uppercase font-bold text-zinc-400 block">Price</span>
                      <span className="font-extrabold text-lg text-emerald-600">RM {(product.price || 0).toFixed(2)}</span>
                    </div>

                    <a
                      href={hasWhatsApp ? formatWhatsAppLink(product.name, product.price) : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => { if (hasWhatsApp) e.stopPropagation(); }}
                    >
                      <Button
                        size="sm"
                        style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                        className="text-xs font-bold gap-1 shadow"
                      >
                        Buy Now
                      </Button>
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 px-4 bg-white rounded-3xl border border-dashed border-zinc-300 space-y-3">
            <Store className="w-12 h-12 text-zinc-300 mx-auto" />
            <h3 className="text-lg font-bold text-zinc-900">No Catalog Products Available</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              This store hasn't published active products yet. Check back soon!
            </p>
            {hasWhatsApp && (
              <a href={formatWhatsAppLink()} target="_blank" rel="noopener noreferrer" className="inline-block pt-2">
                <Button size="sm" className="gap-2">
                  <Phone className="w-3.5 h-3.5" /> Inquiry on WhatsApp
                </Button>
              </a>
            )}
          </div>
        )}
      </section>

      {/* 7. Customer Testimonials */}
      {config.testimonialsEnabled && realReviews.length > 0 && (
        <section className={`px-6 py-16 border-t ${
          isDark ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-200/60 bg-zinc-100/50'
        }`}>
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-2xl md:text-3xl font-extrabold">What Our Customers Say</h2>
              <p className="text-xs text-zinc-500">Real feedback from verified shoppers.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {realReviews.map((t: any, idx: number) => (
                <div key={idx} className="p-6 bg-white rounded-2xl border border-zinc-200 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-zinc-900">{t.name}</p>
                      <p className="text-xs text-zinc-400">{t.role}</p>
                    </div>
                    <div className="flex text-amber-400">
                      {[...Array(t.rating || 5)].map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-amber-400" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-600 italic leading-relaxed">"{t.text}"</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. FAQ Section */}
      {config.faqEnabled && config.faqs?.length > 0 && (
        <section className="px-6 py-16 border-t border-zinc-200 max-w-4xl mx-auto w-full space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl md:text-3xl font-extrabold">Frequently Asked Questions</h2>
            <p className="text-xs text-zinc-500">Got questions? We have quick answers.</p>
          </div>

          <div className="space-y-3">
            {config.faqs.map((f: any, idx: number) => (
              <div key={idx} className="p-5 bg-white rounded-2xl border border-zinc-200 space-y-2 shadow-xs">
                <h4 className="font-bold text-sm text-zinc-900 flex items-center justify-between">
                  {f.question}
                </h4>
                <p className="text-xs text-zinc-600 leading-relaxed pt-2 border-t border-zinc-100">
                  {f.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 9. Footer */}
      <footer className={`mt-auto py-12 border-t text-center space-y-4 ${
        isDark ? 'border-zinc-800 bg-zinc-950 text-zinc-400' : 'border-zinc-200 bg-white text-zinc-600'
      }`}>
        <div className="max-w-md mx-auto space-y-1 px-4">
          <h3 className="font-extrabold text-base text-zinc-900">{business.name}</h3>
          <p className="text-xs text-zinc-500">{config.address || 'Kuala Lumpur, Malaysia'}</p>
          <p className="text-xs text-emerald-600 font-bold">{config.businessHours}</p>
        </div>

        <div className="pt-4 border-t border-zinc-100 max-w-6xl mx-auto text-xs text-zinc-400 flex items-center justify-center gap-2 flex-wrap px-4">
          <span>© {new Date().getFullYear()} {business.name}. Powered by</span>
          <a href="/fund" className="text-zinc-600 hover:text-rose-600 font-semibold transition-colors inline-flex items-center gap-1">
            <span>NEX Platform</span>
            <span className="text-xs text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full border border-rose-200">
              ❤️ Support Founder
            </span>
          </a>
        </div>
      </footer>

      {/* FLOATING AI STORE CONCIERGE WIDGET */}
      {config.aiWidgetEnabled && (
        <div className="fixed bottom-6 right-6 z-50">
          {!isAiOpen ? (
            <button
              onClick={() => setIsAiOpen(true)}
              className="bg-zinc-900 hover:bg-zinc-800 text-white p-4 rounded-full shadow-2xl flex items-center gap-2.5 transition-transform hover:scale-105 border border-zinc-700"
            >
              <div className="relative">
                <Bot className="w-6 h-6 text-emerald-400" />
                <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full absolute -top-1 -right-1 ring-2 ring-zinc-900 animate-pulse" />
              </div>
              <span className="text-xs font-bold pr-1">Ask a question</span>
            </button>
          ) : (
            <div className="w-[360px] sm:w-[400px] h-[520px] bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
              {/* Header */}
              <div className="p-4 bg-zinc-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold flex items-center gap-1.5">
                      {business.name} Assistant <Sparkles className="w-3 h-3 text-emerald-400" />
                    </h4>
                    <p className="text-xs text-zinc-400">Real-time storefront shopping assistant</p>
                  </div>
                </div>

                <button aria-label="Close" onClick={() => setIsAiOpen(false)} className="text-zinc-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Chat Stream */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-zinc-50/50 text-xs">
                {chatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div className={`p-3 rounded-2xl max-w-[85%] whitespace-pre-wrap leading-relaxed shadow-xs ${
                      msg.sender === 'user'
                        ? 'bg-zinc-900 text-white rounded-tr-none'
                        : 'bg-white text-zinc-800 border border-zinc-200 rounded-tl-none'
                    }`}>
                      {msg.text}
                    </div>
                    <span className="text-xs text-zinc-400 mt-1 font-mono px-1">{msg.time}</span>
                  </div>
                ))}

                {isBotThinking && (
                  <div className="flex items-center gap-2 text-zinc-400 italic text-xs p-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                    <span>Assistant is typing...</span>
                  </div>
                )}
              </div>

              {/* Input Form */}
              <form onSubmit={handleSendChatMessage} className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2">
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about products, delivery, hours..."
                  className="text-xs h-9"
                />
                <Button size="sm" type="submit" disabled={isBotThinking || !chatInput.trim()} className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* SELECTED PRODUCT MODAL */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-zinc-200 animate-in fade-in zoom-in-95 my-8">
            <div className="relative aspect-video bg-zinc-100 flex items-center justify-center">
              {selectedProduct.imageUrl ? (
                <img src={selectedProduct.imageUrl} alt={selectedProduct.name} className="w-full h-full object-cover" />
              ) : (
                <Store className="w-16 h-16 text-zinc-300" />
              )}
              <button aria-label="Close"
                onClick={handleCloseModal}
                className="absolute top-4 right-4 bg-black/50 text-white p-2 rounded-full hover:bg-black/70 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {selectedProduct.category || 'Featured Item'}
                  </span>
                  {purchaseType === 'subscription' && (
                    <span className="text-xs uppercase font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 inline-flex items-center gap-1">
                      <Repeat className="w-2.5 h-2.5" /> Save 10% Auto-Ship
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-extrabold text-zinc-900 mt-1">{selectedProduct.name}</h3>
                <p className="text-sm text-zinc-500 mt-2 leading-relaxed">{selectedProduct.description || 'No detailed description available.'}</p>
              </div>

              {/* Purchase Mode Toggle */}
              {!subscriptionSuccess && paypalDemoMode && (
                <div className="bg-zinc-100 p-1 rounded-xl flex text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPurchaseType('onetime')}
                    className={`flex-1 py-2 rounded-lg transition-all text-center ${
                      purchaseType === 'onetime'
                        ? 'bg-white text-zinc-900 shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    One-Time Purchase
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurchaseType('subscription')}
                    className={`flex-1 py-2 rounded-lg transition-all text-center flex items-center justify-center gap-1.5 ${
                      purchaseType === 'subscription'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-zinc-500 hover:text-blue-600'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Subscribe & Save (10% Off)</span>
                  </button>
                </div>
              )}

              {/* SUCCESS STATE */}
              {subscriptionSuccess ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-3">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-bold text-emerald-900">Recurring Subscription Confirmed!</h4>
                  <p className="text-xs text-emerald-700">
                    Thank you! Your automated PayPal subscription has been activated for <strong>{selectedProduct.name}</strong>.
                  </p>
                  <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-200 text-xs font-mono text-emerald-800 text-left space-y-1">
                    <div>PayPal Sub ID: <strong>{confirmedSubscriptionId}</strong></div>
                    <div>Cadence: Every {subscriptionFrequency}</div>
                    <div>Rate: RM {((selectedProduct.price * 0.9)).toFixed(2)}</div>
                  </div>
                  <Button onClick={handleCloseModal} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs">
                    Done
                  </Button>
                </div>
              ) : purchaseType === 'subscription' && paypalDemoMode ? (
                /* SUBSCRIPTION FORM & PAYPAL BUTTON */
                <div className="bg-blue-50/50 border border-blue-100 rounded-2xl p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs uppercase font-bold text-blue-600 tracking-wider">Subscription Rate</span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-black text-blue-900">
                          RM {((selectedProduct.price || 0) * 0.9).toFixed(2)}
                        </span>
                        <span className="text-xs line-through text-zinc-400">
                          RM {(selectedProduct.price || 0).toFixed(2)}
                        </span>
                        <span className="text-xs font-bold text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded">
                          Save 10%
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <label className="text-xs uppercase font-bold text-zinc-500 block mb-1">Frequency</label>
                      <select
                        value={subscriptionFrequency}
                        onChange={(e) => setSubscriptionFrequency(e.target.value as any)}
                        className="text-xs font-semibold bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5 text-zinc-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="bi-monthly">Every 2 Months</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-blue-100">
                    <label className="text-xs font-medium text-zinc-600 block">Subscriber Details</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        placeholder="Your full name"
                        value={subscriberName}
                        onChange={(e) => setSubscriberName(e.target.value)}
                        className="bg-white text-xs h-8"
                      />
                      <Input
                        placeholder="your.email@example.com"
                        type="email"
                        value={subscriberEmail}
                        onChange={(e) => setSubscriberEmail(e.target.value)}
                        className="bg-white text-xs h-8"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <PayPalSubscriptionButton
                      planId={`PLAN-${selectedProduct.id || 'PROD'}-${subscriptionFrequency.toUpperCase()}`}
                      planName={`${selectedProduct.name} (${subscriptionFrequency} delivery)`}
                      amount={Math.round((selectedProduct.price * 0.9) * 100) / 100}
                      currency="MYR"
                      payPalPlanId={`PLAN-${selectedProduct.id || 'PROD'}-${subscriptionFrequency.toUpperCase()}`}
                      billingCycle="monthly"
                      demoMode={paypalDemoMode}
                      onSuccess={handleCustomerSubscriptionApproved}
                      onError={(err) => alert(`PayPal subscription error: ${err}`)}
                    />
                  </div>
                  <p className="text-xs text-zinc-500 text-center flex items-center justify-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>Cancel or modify your subscription at any time via PayPal.</span>
                  </p>
                </div>
              ) : checkoutConfig.enabled && selectedProduct.id && (selectedProduct.price || 0) > 0 ? (
                /* ONE-TIME ORDER: PAY ONLINE, WITH WHATSAPP AS THE ALTERNATIVE */
                <StorefrontCheckout
                  key={selectedProduct.id}
                  businessId={businessId!}
                  product={{ id: selectedProduct.id, name: selectedProduct.name, price: Number(selectedProduct.price) || 0, stock: typeof selectedProduct.stock === 'number' ? selectedProduct.stock : undefined }}
                  clientId={checkoutConfig.clientId}
                  whatsappLink={formatWhatsAppLink(selectedProduct.name, selectedProduct.price)}
                  shipping={config.shipping}
                />
              ) : (
                /* ONE-TIME ORDER VIA WHATSAPP */
                <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
                  <div>
                    <span className="text-xs text-zinc-400 font-bold uppercase block">One-Time Price</span>
                    <span className="text-2xl font-extrabold text-zinc-900">RM {(selectedProduct.price || 0).toFixed(2)}</span>
                  </div>

                  {hasWhatsApp ? (
                    <a href={formatWhatsAppLink(selectedProduct.name, selectedProduct.price)} target="_blank" rel="noopener noreferrer">
                      <Button className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
                        <Phone className="w-4 h-4" /> Order via WhatsApp
                      </Button>
                    </a>
                  ) : (
                    <span className="text-xs text-zinc-500 max-w-[12rem] text-right">This store isn't taking orders online yet.</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
