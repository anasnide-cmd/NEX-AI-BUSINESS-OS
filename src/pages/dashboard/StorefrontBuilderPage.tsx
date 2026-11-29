import React, { useState, useEffect } from 'react';
import { isSampleReview } from '@/lib/sampleContent';
import { storeWhatsAppDigits } from '@/lib/whatsapp';
import { 
  Store, Save, Layout, Palette, Type, Loader2, ExternalLink, Monitor, Smartphone, 
  Sparkles, Clock, MessageSquare, HelpCircle, Tag, Award, Star, Phone, MapPin, 
  ShieldCheck, CheckCircle2, Sliders, Eye, RefreshCw, Zap, Utensils, Shirt, Laptop, 
  HeartHandshake, Briefcase, Package, Box, Plus, Trash2, Check, Copy, Globe, Tablet
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/services/firestore';
import { doc, updateDoc, collection, query, where, getDocs, limit } from 'firebase/firestore';
import { NICHE_PRESETS, NichePreset } from '@/constants/nichePresets';

export default function StorefrontBuilderPage() {
  const { business, user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployedUrl, setDeployedUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activeTab, setActiveTab] = useState<'niche' | 'theme' | 'header' | 'blocks' | 'contact'>('niche');
  const [sampleProducts, setSampleProducts] = useState<any[]>([]);

  // Selected Niche
  const [selectedNicheId, setSelectedNicheId] = useState<string>('fashion');

  // Comprehensive Storefront Configuration State
  const [config, setConfig] = useState<NichePreset>({ ...NICHE_PRESETS.fashion });

  const colorPresets = [
    { name: 'Midnight Black', hex: '#09090b' },
    { name: 'Sizzling Amber', hex: '#ea580c' },
    { name: 'Cyber Blue', hex: '#2563eb' },
    { name: 'Rose Gold', hex: '#db2777' },
    { name: 'Corporate Sapphire', hex: '#0284c7' },
    { name: 'Warm Terracotta', hex: '#d97706' },
    { name: 'Industrial Slate', hex: '#475569' },
    { name: 'Emerald Luxe', hex: '#059669' }
  ];

  const layoutThemes = [
    {
      id: 'minimal' as const,
      name: 'Minimal Editorial',
      badge: 'Popular',
      tagline: 'Clean, spacious & typography-driven',
      desc: 'Fine typography, hairline borders, generous whitespace, and sleek linear cards.',
      recommendedFont: 'sans' as const,
      recommendedRadius: 'rounded' as const,
      previewGradient: 'from-zinc-100 to-zinc-200'
    },
    {
      id: 'bold' as const,
      name: 'Bold High-Impact',
      badge: 'High Conversion',
      tagline: 'Vibrant hero, pill buttons & elevated cards',
      desc: 'High-energy layout with bold contrast banners, pill badges, and elevated action buttons.',
      recommendedFont: 'sans' as const,
      recommendedRadius: 'pill' as const,
      previewGradient: 'from-amber-500 to-red-500'
    },
    {
      id: 'modern' as const,
      name: 'Modern Ecommerce',
      badge: 'Standard',
      tagline: 'Balanced, classic & versatile layout',
      desc: 'Centered hero banner, badged feature grid, and standard multi-column product card layout.',
      recommendedFont: 'sans' as const,
      recommendedRadius: 'rounded' as const,
      previewGradient: 'from-blue-600 to-indigo-600'
    },
    {
      id: 'boutique' as const,
      name: 'Boutique Luxury',
      badge: 'Premium',
      tagline: 'Serif headlines, gold trim & luxury seal',
      desc: 'Double-line gold trim accents, centered emblem seal, serif titles, and editorial quotes.',
      recommendedFont: 'serif' as const,
      recommendedRadius: 'pill' as const,
      previewGradient: 'from-amber-800 to-rose-900'
    },
    {
      id: 'bento' as const,
      name: 'Bento Grid Showcase',
      badge: 'Interactive',
      tagline: 'Modular cards & interactive grid structure',
      desc: 'Modular grid organizing hero header, flash promos, product picks, and hours into Bento tiles.',
      recommendedFont: 'mono' as const,
      recommendedRadius: 'sharp' as const,
      previewGradient: 'from-emerald-600 to-teal-800'
    }
  ];

  const fontOptions = [
    { id: 'sans', label: 'Inter (Sans-Serif)', sample: 'Clean & Modern' },
    { id: 'serif', label: 'Merriweather (Serif)', sample: 'Luxury & Classic' },
    { id: 'mono', label: 'Fira Code (Monospace)', sample: 'Tech & Modern' }
  ];

  // Load existing configuration from Firestore or set niche defaults
  useEffect(() => {
    if (business) {
      const storedConfig = business.storefrontConfig || {};
      const nicheKey = storedConfig.nicheId || 'fashion';
      setSelectedNicheId(nicheKey);

      setConfig({
        id: storedConfig.id || nicheKey,
        name: storedConfig.name || business.name || 'Storefront',
        iconName: storedConfig.iconName || 'Shirt',
        description: storedConfig.description || business.description || '',
        primaryColor: storedConfig.primaryColor || '#09090b',
        themeMode: storedConfig.themeMode || 'light',
        fontFamily: storedConfig.fontFamily || 'sans',
        borderRadius: storedConfig.borderRadius || 'rounded',
        layoutStyle: storedConfig.layoutStyle || NICHE_PRESETS[nicheKey]?.layoutStyle || 'modern',
        heroHeadline: storedConfig.heroHeadline || `Welcome to ${business.name}`,
        heroSubheadline: storedConfig.heroSubheadline || business.description || 'Discover our curated selection of products.',
        heroCtaText: storedConfig.heroCtaText || 'Shop Collection',
        announcementEnabled: storedConfig.announcementEnabled ?? true,
        announcementText: storedConfig.announcementText || '✨ Welcome to our official online store!',
        announcementBg: storedConfig.announcementBg || '#09090b',
        badgesEnabled: storedConfig.badgesEnabled ?? true,
        badges: storedConfig.badges || [
          { icon: 'Award', title: 'Quality Guarantee', desc: '100% verified authentic products' },
          { icon: 'Zap', title: 'Fast Delivery', desc: 'Quick dispatch nationwide' },
          { icon: 'ShieldCheck', title: 'Secure Payment', desc: 'Encrypted checkout process' }
        ],
        promoEnabled: storedConfig.promoEnabled ?? false,
        promoHeadline: storedConfig.promoHeadline || 'Special Launch Discount',
        promoSubheadline: storedConfig.promoSubheadline || 'Enjoy 15% OFF on your first purchase.',
        promoCode: storedConfig.promoCode || 'WELCOME15',
        promoEndsInHours: storedConfig.promoEndsInHours || 24,
        testimonialsEnabled: storedConfig.testimonialsEnabled ?? false,
        // Only the seller's own reviews; made-up samples from older versions are dropped.
        testimonials: (storedConfig.testimonials || []).filter((t: any) => !isSampleReview(t)),
        faqEnabled: storedConfig.faqEnabled ?? true,
        faqs: storedConfig.faqs || [
          { question: 'How do I place an order?', answer: 'Browse our catalog, click Buy, or order directly via WhatsApp.' },
          { question: 'What payment methods do you accept?', answer: 'Edit this answer to list the payment methods you actually accept.' }
        ],
        hoursEnabled: storedConfig.hoursEnabled ?? true,
        businessHours: storedConfig.businessHours || '',
        address: storedConfig.address || '',
        shippingInfo: storedConfig.shippingInfo || '',
        shipping: storedConfig.shipping || { enabled: false, westFee: 8, eastFee: 15, freeOver: 0, pickup: false },
        whatsappPhone: storeWhatsAppDigits(storedConfig.whatsappPhone) ? storedConfig.whatsappPhone : '',
        aiWidgetEnabled: storedConfig.aiWidgetEnabled ?? true
      });
    }
  }, [business]);

  // Load sample products for live preview
  useEffect(() => {
    const fetchSampleProducts = async () => {
      if (!business?.id) return;
      try {
        const q = query(
          collection(db, 'products'),
          where('businessId', '==', business.id),
          limit(4)
        );
        const snapshot = await getDocs(q);
        const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setSampleProducts(items);
      } catch (err) {
        console.error("Error fetching sample products:", err);
      }
    };
    fetchSampleProducts();
  }, [business?.id]);

  // Apply Industry Niche Preset
  const handleApplyNichePreset = (nicheKey: string) => {
    const preset = NICHE_PRESETS[nicheKey];
    if (!preset) return;
    
    setSelectedNicheId(nicheKey);
    setConfig({
      ...preset,
      // Retain business custom address/phone if present
      whatsappPhone: config.whatsappPhone,
      shippingInfo: config.shippingInfo,
      shipping: config.shipping,
      address: config.address || preset.address,
    });

    setSuccess(true);
    setTimeout(() => setSuccess(false), 2500);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!business?.id || !user) return;
    
    setLoading(true);
    setError(null);
    setSuccess(false);
    
    try {
      const businessRef = doc(db, 'businesses', business.id);
      await updateDoc(businessRef, {
        storefrontConfig: {
          ...config,
          nicheId: selectedNicheId,
          status: 'draft',
          updatedAt: new Date().toISOString()
        }
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      console.error("Error saving storefront config:", err);
      setError(err.message || "Failed to save storefront configuration.");
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !user) return;
    
    setIsDeploying(true);
    setDeployedUrl(null);
    
    try {
      const businessRef = doc(db, 'businesses', business.id);
      await updateDoc(businessRef, {
        storefrontConfig: {
          ...config,
          nicheId: selectedNicheId,
          status: 'published',
          publishedAt: new Date().toISOString()
        }
      });
      
      
      const mockUrl = `${window.location.origin}/store/${business.id}`;
      setDeployedUrl(mockUrl);
    } catch (err) {
      console.error("Deployment failed:", err);
      setError("Failed to deploy storefront.");
    } finally {
      setIsDeploying(false);
    }
  };

  // Helper icon renderer for niche presets
  const renderNicheIcon = (iconName: string) => {
    switch (iconName) {
      case 'Shirt': return <Shirt className="w-5 h-5" />;
      case 'Utensils': return <Utensils className="w-5 h-5" />;
      case 'Laptop': return <Laptop className="w-5 h-5" />;
      case 'HeartHandshake': return <HeartHandshake className="w-5 h-5" />;
      case 'Briefcase': return <Briefcase className="w-5 h-5" />;
      case 'Box': return <Box className="w-5 h-5" />;
      case 'Package': return <Package className="w-5 h-5" />;
      default: return <Store className="w-5 h-5" />;
    }
  };

  const currentStatus = isDeploying ? 'deploying' : (business?.storefrontConfig?.status || 'draft');

  return (
    <div className="space-y-6 min-h-[calc(100vh-8rem)] flex flex-col">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 bg-white p-5 rounded-2xl border border-zinc-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 flex items-center gap-2">
              <Store className="w-6 h-6 text-emerald-600" /> Storefront Studio
            </h1>
            {currentStatus === 'deploying' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                <Loader2 className="w-3 h-3 animate-spin" /> Deploying
              </span>
            )}
            {currentStatus === 'published' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Published Live
              </span>
            )}
            {currentStatus === 'draft' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-800 border border-zinc-200">
                <span className="w-2 h-2 rounded-full bg-zinc-400"></span>
                Draft Mode
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Build, customize, and publish your industry-tailored e-commerce storefront with real-time AI tools.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          {business?.id && (
            <a 
              href={`/store/${business.id}`} 
              target="_blank" 
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 px-3 py-2 rounded-lg transition-colors"
            >
              <Eye className="w-3.5 h-3.5" /> View Store <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <Button variant="outline" size="sm" className="gap-1.5 text-xs font-semibold" onClick={() => handleSave()} disabled={loading || !business || isDeploying}>
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Draft
          </Button>

          <Button size="sm" className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold" onClick={handlePublish} disabled={loading || !business || isDeploying}>
            {isDeploying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
            {isDeploying ? 'Publishing...' : 'Publish to Web'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-600 bg-red-50 rounded-xl border border-red-200 shrink-0">
          {error}
        </div>
      )}
      
      {success && !deployedUrl && (
        <div className="p-3 text-xs font-medium text-emerald-800 bg-emerald-50 rounded-xl border border-emerald-200 shrink-0 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Storefront draft saved successfully!
        </div>
      )}

      {deployedUrl && (
        <div className="p-4 text-xs text-zinc-900 bg-gradient-to-r from-emerald-50 via-zinc-50 to-emerald-50 rounded-xl border border-emerald-200 shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <div>
              <span className="font-bold text-emerald-900">Your Storefront is Live!</span>
              <p className="text-zinc-600 mt-0.5 font-mono text-[11px]">{deployedUrl}</p>
            </div>
          </div>
          <a 
            href={deployedUrl} 
            target="_blank" 
            rel="noreferrer"
            className="flex items-center gap-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded-lg shadow-xs"
          >
            Visit Live Store <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Main Workspace Grid: Builder Tools on Left, Live Device Preview on Right */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-6">
        
        {/* Editor Controls Panel */}
        <div className="w-full lg:w-5/12 flex flex-col bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden shrink-0 max-h-[820px]">
          
          {/* Navigation Tabs */}
          <div className="p-2 border-b border-zinc-200 bg-zinc-50/80 grid grid-cols-5 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('niche')}
              className={`py-2 px-1 text-[11px] font-bold rounded-lg flex flex-col items-center gap-1 transition-all ${
                activeTab === 'niche' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:bg-zinc-200/60'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Niche</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('theme')}
              className={`py-2 px-1 text-[11px] font-bold rounded-lg flex flex-col items-center gap-1 transition-all ${
                activeTab === 'theme' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:bg-zinc-200/60'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Theme</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('header')}
              className={`py-2 px-1 text-[11px] font-bold rounded-lg flex flex-col items-center gap-1 transition-all ${
                activeTab === 'header' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:bg-zinc-200/60'
              }`}
            >
              <Layout className="w-3.5 h-3.5" />
              <span>Header</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('blocks')}
              className={`py-2 px-1 text-[11px] font-bold rounded-lg flex flex-col items-center gap-1 transition-all ${
                activeTab === 'blocks' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:bg-zinc-200/60'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Blocks</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('contact')}
              className={`py-2 px-1 text-[11px] font-bold rounded-lg flex flex-col items-center gap-1 transition-all ${
                activeTab === 'contact' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:bg-zinc-200/60'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Contact</span>
            </button>
          </div>

          {/* Tab Content Container */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            
            {/* TAB 1: INDUSTRY NICHE & AI PRESETS */}
            {activeTab === 'niche' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-600" /> Industry & Niche Selector
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1">
                    Select your business industry. Applying a preset instantly configures headline copy, brand palette, feature badges, promo codes, and FAQs tailored to your niche!
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {Object.values(NICHE_PRESETS).map((niche) => {
                    const isSelected = selectedNicheId === niche.id;
                    return (
                      <div
                        key={niche.id}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                          isSelected 
                            ? 'border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500' 
                            : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                        }`}
                        onClick={() => handleApplyNichePreset(niche.id)}
                      >
                        <div className="flex items-start gap-3">
                          <div 
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
                            style={{ backgroundColor: niche.primaryColor }}
                          >
                            {renderNicheIcon(niche.iconName)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-bold text-zinc-900">{niche.name}</h4>
                              {isSelected && (
                                <span className="bg-emerald-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                                  Active Niche
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{niche.description}</p>
                          </div>
                        </div>

                        <Button 
                          size="sm" 
                          variant={isSelected ? "default" : "outline"}
                          className={`text-[10px] h-7 px-2.5 shrink-0 ${isSelected ? 'bg-emerald-600 hover:bg-emerald-700' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleApplyNichePreset(niche.id);
                          }}
                        >
                          {isSelected ? 'Applied' : 'Apply AI Preset'}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: THEME & STYLING */}
            {activeTab === 'theme' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                    <Palette className="w-4 h-4 text-emerald-600" /> Theme & Brand Palette
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Customize your storefront UI layout structure, primary color, typography, and canvas atmosphere.</p>
                </div>

                {/* Theme Layout Selector Component */}
                <div className="space-y-3 bg-zinc-50/80 p-4 rounded-xl border border-zinc-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
                      <Sliders className="w-4 h-4 text-emerald-600" /> Storefront UI Layout Theme
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase">
                      {(config.layoutStyle || 'modern')} Layout
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-snug">
                    Select a predefined UI layout. Switching layouts rearranges your hero header, section framing, cards, and CTA buttons in real time!
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    {layoutThemes.map((themeItem) => {
                      const isCurrent = (config.layoutStyle || 'modern') === themeItem.id;
                      return (
                        <div
                          key={themeItem.id}
                          onClick={() => {
                            setConfig({
                              ...config,
                              layoutStyle: themeItem.id,
                              fontFamily: themeItem.recommendedFont,
                              borderRadius: themeItem.recommendedRadius
                            });
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                            isCurrent
                              ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-500 shadow-xs'
                              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                          }`}
                        >
                          <div className={`w-12 h-10 rounded-lg shrink-0 bg-gradient-to-br ${themeItem.previewGradient} flex items-center justify-center text-white font-mono font-bold text-xs shadow-xs`}>
                            {themeItem.id === 'minimal' && 'MIN'}
                            {themeItem.id === 'bold' && 'BOLD'}
                            {themeItem.id === 'modern' && 'MOD'}
                            {themeItem.id === 'boutique' && 'LUXE'}
                            {themeItem.id === 'bento' && 'BENTO'}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
                                {themeItem.name}
                                {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                              </h4>
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-700 shrink-0">
                                {themeItem.badge}
                              </span>
                            </div>
                            <p className="text-[10px] text-zinc-500 font-medium truncate">{themeItem.tagline}</p>
                            <p className="text-[10px] text-zinc-400 mt-0.5 leading-tight line-clamp-1">{themeItem.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Primary Accent Color */}
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-zinc-700">Primary Brand Accent</label>
                  <div className="grid grid-cols-4 gap-2">
                    {colorPresets.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setConfig({ ...config, primaryColor: c.hex })}
                        className={`p-2 rounded-lg border text-left flex items-center gap-2 text-xs transition-all ${
                          config.primaryColor === c.hex ? 'border-zinc-900 bg-zinc-100 font-bold' : 'border-zinc-200 hover:bg-zinc-50'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full border border-black/10 shrink-0 shadow-xs" style={{ backgroundColor: c.hex }} />
                        <span className="truncate text-[10px]">{c.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <input 
                      type="color" 
                      value={config.primaryColor}
                      onChange={(e) => setConfig({ ...config, primaryColor: e.target.value })}
                      className="w-10 h-10 p-1 rounded-lg border border-zinc-200 cursor-pointer"
                    />
                    <Input 
                      value={config.primaryColor}
                      onChange={(e) => setConfig({ ...config, primaryColor: e.target.value })}
                      className="font-mono text-xs uppercase flex-1"
                      placeholder="#000000"
                    />
                  </div>
                </div>

                {/* Theme Background Mode */}
                <div className="space-y-3 pt-3 border-t border-zinc-100">
                  <label className="block text-xs font-semibold text-zinc-700">Background Canvas Atmosphere</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'light', label: 'Light Clean', bg: '#ffffff', text: '#09090b' },
                      { id: 'cream', label: 'Warm Cream', bg: '#fafaf9', text: '#292524' },
                      { id: 'dark', label: 'Dark Elegance', bg: '#09090b', text: '#ffffff' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setConfig({ ...config, themeMode: mode.id as any })}
                        className={`p-3 rounded-xl border text-center text-xs font-semibold transition-all ${
                          config.themeMode === mode.id 
                            ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500 text-zinc-900' 
                            : 'border-zinc-200 hover:border-zinc-300'
                        }`}
                      >
                        <div 
                          className="w-full h-8 rounded-md mb-2 border border-zinc-200 flex items-center justify-center font-bold text-[10px]"
                          style={{ backgroundColor: mode.bg, color: mode.text }}
                        >
                          Aa
                        </div>
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Typography Selection */}
                <div className="space-y-3 pt-3 border-t border-zinc-100">
                  <label className="block text-xs font-semibold text-zinc-700">Typography Font Pairing</label>
                  <div className="space-y-2">
                    {fontOptions.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setConfig({ ...config, fontFamily: f.id as any })}
                        className={`w-full p-3 rounded-xl border text-left flex items-center justify-between text-xs transition-all ${
                          config.fontFamily === f.id ? 'border-zinc-900 bg-zinc-900 text-white font-bold' : 'border-zinc-200 hover:bg-zinc-50 text-zinc-800'
                        }`}
                      >
                        <div>
                          <p className="font-semibold">{f.label}</p>
                          <p className={`text-[11px] opacity-80 mt-0.5 ${f.id === 'serif' ? 'font-serif' : f.id === 'mono' ? 'font-mono' : 'font-sans'}`}>
                            {f.sample}
                          </p>
                        </div>
                        {config.fontFamily === f.id && <Check className="w-4 h-4 text-emerald-400" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Corner Radius */}
                <div className="space-y-3 pt-3 border-t border-zinc-100">
                  <label className="block text-xs font-semibold text-zinc-700">Control Corner Radius</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'sharp', label: 'Sharp (0px)', class: 'rounded-none' },
                      { id: 'rounded', label: 'Rounded (8px)', class: 'rounded-lg' },
                      { id: 'pill', label: 'Pill (24px)', class: 'rounded-full' }
                    ].map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setConfig({ ...config, borderRadius: r.id as any })}
                        className={`p-2.5 border text-xs font-semibold text-center transition-all ${r.class} ${
                          config.borderRadius === r.id ? 'border-zinc-900 bg-zinc-100 text-zinc-900' : 'border-zinc-200 hover:bg-zinc-50 text-zinc-600'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: HEADER & ANNOUNCEMENT BAR */}
            {activeTab === 'header' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                    <Layout className="w-4 h-4 text-emerald-600" /> Header & Hero Banner
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Customize your announcement bar, hero headline, and call-to-action button.</p>
                </div>

                {/* Announcement Bar */}
                <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900 flex items-center gap-2">
                      <Tag className="w-3.5 h-3.5 text-emerald-600" /> Top Announcement Notice Bar
                    </label>
                    <input 
                      type="checkbox" 
                      checked={config.announcementEnabled}
                      onChange={(e) => setConfig({ ...config, announcementEnabled: e.target.checked })}
                      className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </div>

                  {config.announcementEnabled && (
                    <div className="space-y-2.5 pt-1">
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">Notice Message</label>
                        <Input 
                          value={config.announcementText}
                          onChange={(e) => setConfig({ ...config, announcementText: e.target.value })}
                          placeholder="e.g. Free delivery on orders over RM 100!"
                          className="text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">Bar Background Color</label>
                        <div className="flex items-center gap-2">
                          <input 
                            type="color" 
                            value={config.announcementBg}
                            onChange={(e) => setConfig({ ...config, announcementBg: e.target.value })}
                            className="w-8 h-8 p-0.5 rounded border border-zinc-200 cursor-pointer"
                          />
                          <Input 
                            value={config.announcementBg}
                            onChange={(e) => setConfig({ ...config, announcementBg: e.target.value })}
                            className="font-mono text-xs uppercase flex-1"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Hero Headline & Copy */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Main Hero Headline</label>
                    <Input 
                      value={config.heroHeadline}
                      onChange={(e) => setConfig({ ...config, heroHeadline: e.target.value })}
                      placeholder="e.g. Welcome to our flagship store"
                      className="text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Hero Subheadline & Value Proposition</label>
                    <textarea 
                      className="flex w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs ring-offset-white placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 min-h-[75px]"
                      value={config.heroSubheadline}
                      onChange={(e) => setConfig({ ...config, heroSubheadline: e.target.value })}
                      placeholder="Describe what makes your store unique..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Primary Call-To-Action (CTA) Button Text</label>
                    <Input 
                      value={config.heroCtaText}
                      onChange={(e) => setConfig({ ...config, heroCtaText: e.target.value })}
                      placeholder="e.g. Shop Now / Order Menu / Book Session"
                      className="text-xs font-medium"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: MODULAR SECTION BLOCKS */}
            {activeTab === 'blocks' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-emerald-600" /> Modular Section Blocks
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Toggle and configure section components on your storefront page.</p>
                </div>

                {/* Block 1: Value Proposition Badges */}
                <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900 flex items-center gap-2">
                      <Award className="w-3.5 h-3.5 text-emerald-600" /> Industry Feature Badges
                    </label>
                    <input 
                      type="checkbox" 
                      checked={config.badgesEnabled}
                      onChange={(e) => setConfig({ ...config, badgesEnabled: e.target.checked })}
                      className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </div>

                  {config.badgesEnabled && (
                    <div className="space-y-2 pt-1">
                      {config.badges?.map((badge, idx) => (
                        <div key={idx} className="p-2.5 bg-white rounded-lg border border-zinc-200 space-y-1 text-xs relative group">
                          <div className="flex items-center gap-2">
                            <Input 
                              value={badge.title} 
                              onChange={(e) => {
                                const updated = [...config.badges];
                                updated[idx].title = e.target.value;
                                setConfig({ ...config, badges: updated });
                              }}
                              className="text-xs font-bold h-7 flex-1"
                              placeholder="Badge Title"
                            />
                            {config.badges.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = config.badges.filter((_, i) => i !== idx);
                                  setConfig({ ...config, badges: updated });
                                }}
                                className="text-zinc-400 hover:text-red-500 p-1"
                                title="Remove badge"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <Input 
                            value={badge.desc} 
                            onChange={(e) => {
                              const updated = [...config.badges];
                              updated[idx].desc = e.target.value;
                              setConfig({ ...config, badges: updated });
                            }}
                            className="text-xs h-7 text-zinc-500"
                            placeholder="Badge Subtext"
                          />
                        </div>
                      ))}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const updated = [...(config.badges || []), { icon: 'Award', title: 'New Highlight', desc: 'Custom feature highlight' }];
                          setConfig({ ...config, badges: updated });
                        }}
                        className="w-full text-xs h-8 border-dashed gap-1 text-zinc-600 hover:text-zinc-900"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Feature Badge
                      </Button>
                    </div>
                  )}
                </div>

                {/* Block 2: Promotional Countdown Timer Banner */}
                <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" /> Promotional Countdown Banner
                    </label>
                    <input 
                      type="checkbox" 
                      checked={config.promoEnabled}
                      onChange={(e) => setConfig({ ...config, promoEnabled: e.target.checked })}
                      className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </div>

                  {config.promoEnabled && (
                    <div className="space-y-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">Promo Campaign Headline</label>
                        <Input 
                          value={config.promoHeadline} 
                          onChange={(e) => setConfig({ ...config, promoHeadline: e.target.value })}
                          className="text-xs font-bold"
                          placeholder="e.g. Mid-Season Flash Sale"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">Offer Details</label>
                        <Input 
                          value={config.promoSubheadline} 
                          onChange={(e) => setConfig({ ...config, promoSubheadline: e.target.value })}
                          className="text-xs"
                          placeholder="e.g. Save 20% on all orders today."
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">Coupon Code</label>
                          <Input 
                            value={config.promoCode} 
                            onChange={(e) => setConfig({ ...config, promoCode: e.target.value })}
                            className="text-xs font-mono uppercase font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 uppercase mb-1">Timer (Hours)</label>
                          <Input 
                            type="number"
                            value={config.promoEndsInHours} 
                            onChange={(e) => setConfig({ ...config, promoEndsInHours: Number(e.target.value) || 24 })}
                            className="text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Block 3: Customer Testimonials */}
                <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900 flex items-center gap-2">
                      <Star className="w-3.5 h-3.5 text-amber-500" /> Customer Reviews & Social Proof
                    </label>
                    <input 
                      type="checkbox" 
                      checked={config.testimonialsEnabled}
                      onChange={(e) => setConfig({ ...config, testimonialsEnabled: e.target.checked })}
                      className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </div>

                  {config.testimonialsEnabled && (
                    <div className="space-y-2 pt-1">
                      {config.testimonials?.map((t, idx) => (
                        <div key={idx} className="p-2.5 bg-white rounded-lg border border-zinc-200 space-y-1.5 text-xs">
                          <div className="flex items-center gap-2">
                            <Input 
                              value={t.name} 
                              onChange={(e) => {
                                const updated = [...config.testimonials];
                                updated[idx].name = e.target.value;
                                setConfig({ ...config, testimonials: updated });
                              }}
                              className="text-xs font-bold h-7"
                              placeholder="Customer Name"
                            />
                            <Input 
                              value={t.role} 
                              onChange={(e) => {
                                const updated = [...config.testimonials];
                                updated[idx].role = e.target.value;
                                setConfig({ ...config, testimonials: updated });
                              }}
                              className="text-xs text-zinc-500 h-7"
                              placeholder="Role e.g. Verified Buyer"
                            />
                            {config.testimonials.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = config.testimonials.filter((_, i) => i !== idx);
                                  setConfig({ ...config, testimonials: updated });
                                }}
                                className="text-zinc-400 hover:text-red-500 p-1 shrink-0"
                                title="Remove testimonial"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <textarea 
                            value={t.text}
                            onChange={(e) => {
                              const updated = [...config.testimonials];
                              updated[idx].text = e.target.value;
                              setConfig({ ...config, testimonials: updated });
                            }}
                            className="w-full text-xs p-2 border border-zinc-200 rounded-md"
                            rows={2}
                          />
                        </div>
                      ))}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const updated = [...(config.testimonials || []), { name: '', role: 'Customer', text: '', rating: 5 }];
                          setConfig({ ...config, testimonials: updated });
                        }}
                        className="w-full text-xs h-8 border-dashed gap-1 text-zinc-600 hover:text-zinc-900"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Customer Review
                      </Button>
                    </div>
                  )}
                </div>

                {/* Block 4: FAQ Accordion */}
                <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-900 flex items-center gap-2">
                      <HelpCircle className="w-3.5 h-3.5 text-blue-600" /> FAQ Accordion Block
                    </label>
                    <input 
                      type="checkbox" 
                      checked={config.faqEnabled}
                      onChange={(e) => setConfig({ ...config, faqEnabled: e.target.checked })}
                      className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </div>

                  {config.faqEnabled && (
                    <div className="space-y-2 pt-1">
                      {config.faqs?.map((f, idx) => (
                        <div key={idx} className="p-2.5 bg-white rounded-lg border border-zinc-200 space-y-1.5 text-xs">
                          <div className="flex items-center gap-2">
                            <Input 
                              value={f.question}
                              onChange={(e) => {
                                const updated = [...config.faqs];
                                updated[idx].question = e.target.value;
                                setConfig({ ...config, faqs: updated });
                              }}
                              className="text-xs font-bold h-7 flex-1"
                              placeholder="Question"
                            />
                            {config.faqs.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = config.faqs.filter((_, i) => i !== idx);
                                  setConfig({ ...config, faqs: updated });
                                }}
                                className="text-zinc-400 hover:text-red-500 p-1 shrink-0"
                                title="Remove FAQ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <Input 
                            value={f.answer}
                            onChange={(e) => {
                              const updated = [...config.faqs];
                              updated[idx].answer = e.target.value;
                              setConfig({ ...config, faqs: updated });
                            }}
                            className="text-xs h-7 text-zinc-600"
                            placeholder="Answer"
                          />
                        </div>
                      ))}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const updated = [...(config.faqs || []), { question: 'What is your delivery timeframe?', answer: 'We dispatch orders within 24 hours of confirmation.' }];
                          setConfig({ ...config, faqs: updated });
                        }}
                        className="w-full text-xs h-8 border-dashed gap-1 text-zinc-600 hover:text-zinc-900"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add FAQ Item
                      </Button>
                    </div>
                  )}
                </div>

                {/* Block 5: Floating AI Storefront Concierge Widget */}
                <div className="p-3.5 bg-gradient-to-r from-zinc-900 via-zinc-800 to-zinc-900 text-white rounded-xl border border-zinc-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-white flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-emerald-400" /> AI Storefront Concierge Chat
                    </label>
                    <input 
                      type="checkbox" 
                      checked={config.aiWidgetEnabled}
                      onChange={(e) => setConfig({ ...config, aiWidgetEnabled: e.target.checked })}
                      className="rounded border-zinc-600 text-emerald-500 focus:ring-emerald-400"
                    />
                  </div>
                  <p className="text-[11px] text-zinc-300">
                    Enables a floating live AI assistant widget on your store so shoppers can ask questions, get recommendations, and view catalog items in real-time.
                  </p>
                </div>
              </div>
            )}

            {/* TAB 5: CONTACT & OPERATING HOURS */}
            {activeTab === 'contact' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-600" /> Business Contact & Location
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Set up your WhatsApp ordering link, physical store address, and operating hours.</p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp Direct Order Number
                    </label>
                    <Input 
                      value={config.whatsappPhone}
                      onChange={(e) => setConfig({ ...config, whatsappPhone: e.target.value })}
                      placeholder="e.g. +60 12-345 6789"
                      className="text-xs font-mono"
                    />
                    <p className="text-[10px] text-zinc-400 mt-0.5">Shoppers can click "Buy via WhatsApp" to instantly send order details to your phone.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-zinc-600" /> Business Operating Hours
                    </label>
                    <Input 
                      value={config.businessHours}
                      onChange={(e) => setConfig({ ...config, businessHours: e.target.value })}
                      placeholder="e.g. Mon - Sun: 10:00 AM - 10:00 PM"
                      className="text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-red-500" /> Physical Store Address
                    </label>
                    <Input 
                      value={config.address}
                      onChange={(e) => setConfig({ ...config, address: e.target.value })}
                      placeholder="e.g. Lot G-042, Mid Valley Megamall, Kuala Lumpur"
                      className="text-xs"
                    />
                  </div>

                  <div>
                    <label htmlFor="shippingInfo" className="block text-xs font-semibold text-zinc-700 mb-1">
                      Delivery &amp; returns info
                    </label>
                    <textarea
                      id="shippingInfo"
                      value={config.shippingInfo || ''}
                      onChange={(e) => setConfig({ ...config, shippingInfo: e.target.value.slice(0, 500) })}
                      placeholder="e.g. Postage RM8 (West Malaysia), RM15 (Sabah/Sarawak). Ships in 1-2 working days. Returns within 7 days if unused."
                      rows={3}
                      className="w-full rounded-md border border-zinc-200 px-3 py-2 text-xs"
                    />
                    <p className="text-[12px] text-zinc-500 mt-1">The store assistant quotes this when shoppers ask about delivery.</p>
                  </div>

                  <fieldset className="rounded-lg border border-zinc-200 p-3 space-y-2">
                    <legend className="px-1 text-xs font-semibold text-zinc-700">Delivery charges at online checkout</legend>
                    <label className="flex items-center gap-2 text-xs text-zinc-700">
                      <input
                        type="checkbox"
                        checked={Boolean(config.shipping?.enabled)}
                        onChange={(e) => setConfig({ ...config, shipping: { ...(config.shipping || {}), enabled: e.target.checked } })}
                      />
                      Charge delivery when shoppers pay online
                    </label>
                    {config.shipping?.enabled && (
                      <div className="grid grid-cols-2 gap-2">
                        {([
                          ['westFee', 'Peninsular (RM)'],
                          ['eastFee', 'Sabah / Sarawak (RM)'],
                          ['freeOver', 'Free delivery over (RM, 0 = off)']
                        ] as const).map(([key, label]) => (
                          <div key={key}>
                            <label htmlFor={`ship-${key}`} className="block text-[12px] text-zinc-600 mb-0.5">{label}</label>
                            <Input
                              id={`ship-${key}`}
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.01"
                              value={config.shipping?.[key] ?? 0}
                              onChange={(e) => setConfig({ ...config, shipping: { ...(config.shipping || {}), [key]: Math.max(0, parseFloat(e.target.value) || 0) } })}
                              className="text-xs"
                            />
                          </div>
                        ))}
                        <label className="flex items-center gap-2 text-xs text-zinc-700 self-end pb-2">
                          <input
                            type="checkbox"
                            checked={Boolean(config.shipping?.pickup)}
                            onChange={(e) => setConfig({ ...config, shipping: { ...(config.shipping || {}), pickup: e.target.checked } })}
                          />
                          Allow self pickup
                        </label>
                      </div>
                    )}
                  </fieldset>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* RIGHT PANEL: LIVE INTERACTIVE DEVICE PREVIEW */}
        <div className="w-full lg:w-7/12 flex flex-col bg-zinc-200/70 rounded-2xl border border-zinc-300 shadow-inner overflow-hidden shrink-0 min-h-[600px] max-h-[820px]">
          
          {/* Frame Top Bar */}
          <div className="p-3 border-b border-zinc-300 bg-zinc-100 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-red-400 inline-block"></span>
              <span className="w-3 h-3 rounded-full bg-amber-400 inline-block"></span>
              <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block"></span>
              <span className="text-xs font-mono text-zinc-500 ml-2 truncate max-w-[200px]">
                store.nex/{business?.id || 'demo'}
              </span>
            </div>

            <div className="flex items-center gap-1 bg-white rounded-lg border border-zinc-300 p-0.5 shadow-xs">
              <button 
                type="button"
                onClick={() => setPreviewMode('desktop')}
                className={`p-1.5 rounded-md text-xs flex items-center gap-1 font-semibold transition-colors ${
                  previewMode === 'desktop' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" /> Desktop
              </button>

              <button 
                type="button"
                onClick={() => setPreviewMode('tablet')}
                className={`p-1.5 rounded-md text-xs flex items-center gap-1 font-semibold transition-colors ${
                  previewMode === 'tablet' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Tablet className="w-3.5 h-3.5" /> Tablet
              </button>

              <button 
                type="button"
                onClick={() => setPreviewMode('mobile')}
                className={`p-1.5 rounded-md text-xs flex items-center gap-1 font-semibold transition-colors ${
                  previewMode === 'mobile' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" /> Mobile
              </button>
            </div>
          </div>
          
          {/* Canvas Wrapper */}
          <div className="flex-1 overflow-y-auto p-4 md:p-8 flex items-center justify-center bg-zinc-300/40">
            
            {/* Rendered Device Container */}
            <div 
              className={`bg-white shadow-2xl transition-all duration-300 ease-in-out border border-zinc-300 overflow-y-auto ${
                previewMode === 'mobile' 
                  ? 'w-[375px] h-[667px] rounded-[2.5rem] border-8 border-zinc-800 ring-1 ring-zinc-950/10' 
                  : previewMode === 'tablet'
                  ? 'w-[640px] h-[720px] rounded-[1.5rem] border-4 border-zinc-700'
                  : 'w-full h-full rounded-b-xl'
              } ${
                config.fontFamily === 'serif' ? 'font-serif' : config.fontFamily === 'mono' ? 'font-mono' : 'font-sans'
              } ${
                config.themeMode === 'dark' 
                  ? 'bg-zinc-950 text-white' 
                  : config.themeMode === 'cream' 
                  ? 'bg-[#fefcf8] text-zinc-900' 
                  : 'bg-white text-zinc-900'
              }`}
            >
              <div className="min-h-full flex flex-col">
                
                {/* 1. Announcement Bar */}
                {config.announcementEnabled && (
                  <div 
                    className="px-4 py-2 text-center text-xs font-semibold text-white truncate"
                    style={{ backgroundColor: config.announcementBg || config.primaryColor }}
                  >
                    {config.announcementText}
                  </div>
                )}

                {/* 2. Public Store Navbar */}
                <nav className={`px-5 py-3 border-b flex items-center justify-between sticky top-0 z-10 backdrop-blur-md ${
                  config.themeMode === 'dark' ? 'bg-zinc-900/90 border-zinc-800' : 'bg-white/90 border-zinc-200/80'
                }`}>
                  <div className="flex items-center gap-2.5">
                    {business?.logoUrl ? (
                      <img src={business.logoUrl} alt="Logo" className="w-7 h-7 object-cover rounded-md" />
                    ) : (
                      <div 
                        className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 shadow-xs" 
                        style={{ backgroundColor: config.primaryColor }}
                      >
                        <span className="text-white font-bold text-xs">
                          {business?.name ? business.name.charAt(0).toUpperCase() : 'N'}
                        </span>
                      </div>
                    )}
                    <span className="font-extrabold text-sm truncate max-w-[140px]">
                      {business?.name || 'NEX Storefront'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {NICHE_PRESETS[selectedNicheId]?.name || 'E-Commerce'}
                    </span>
                  </div>
                </nav>

                {/* 3. Hero Section */}
                <header className={`px-6 py-12 text-center border-b ${
                  config.themeMode === 'dark' ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-100 bg-gradient-to-b from-zinc-50/80 to-transparent'
                }`}>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-3">
                    {config.heroHeadline}
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto mb-6 leading-relaxed">
                    {config.heroSubheadline}
                  </p>
                  <Button 
                    style={{ backgroundColor: config.primaryColor, color: '#fff' }} 
                    className={`px-6 py-2.5 text-xs font-bold shadow-md hover:opacity-90 ${
                      config.borderRadius === 'pill' ? 'rounded-full' : config.borderRadius === 'sharp' ? 'rounded-none' : 'rounded-lg'
                    }`}
                  >
                    {config.heroCtaText}
                  </Button>
                </header>

                {/* 4. Feature Badges Section */}
                {config.badgesEnabled && (
                  <section className={`px-5 py-6 border-b grid grid-cols-1 sm:grid-cols-3 gap-3 ${
                    config.themeMode === 'dark' ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-100 bg-zinc-50/50'
                  }`}>
                    {config.badges?.map((badge, i) => (
                      <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-zinc-200/50 bg-white/50 text-left">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-bold text-zinc-900">{badge.title}</h4>
                          <p className="text-[10px] text-zinc-500">{badge.desc}</p>
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {/* 5. Promotional Countdown Banner */}
                {config.promoEnabled && (
                  <section className="mx-5 my-6 p-4 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white shadow-md">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-[9px] font-mono font-bold uppercase tracking-widest bg-black/20 px-2 py-0.5 rounded">
                          Limited Offer
                        </span>
                        <h3 className="text-base font-extrabold mt-1">{config.promoHeadline}</h3>
                        <p className="text-xs text-white/90">{config.promoSubheadline}</p>
                      </div>

                      <div className="bg-white/20 backdrop-blur-xs p-2.5 rounded-xl text-center shrink-0 border border-white/20">
                        <p className="text-[9px] font-bold uppercase">Use Code</p>
                        <p className="text-sm font-mono font-extrabold tracking-wider">{config.promoCode}</p>
                      </div>
                    </div>
                  </section>
                )}

                {/* 6. Featured Products Section */}
                <section className="px-5 py-8 flex-1">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-base font-bold tracking-tight">Featured Products</h2>
                    <span className="text-xs text-zinc-500 font-medium">{sampleProducts.length || 0} items available</span>
                  </div>

                  {sampleProducts.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                      {sampleProducts.map((p) => (
                        <div 
                          key={p.id} 
                          className={`p-3 rounded-xl border flex flex-col justify-between ${
                            config.themeMode === 'dark' ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
                          }`}
                        >
                          <div>
                            <div className="aspect-square bg-zinc-100 rounded-lg mb-2 flex items-center justify-center">
                              <Store className="w-8 h-8 text-zinc-400" />
                            </div>
                            <h3 className="font-bold text-xs truncate">{p.name}</h3>
                            <p className="text-xs font-extrabold text-emerald-600 mt-1">RM {(p.price || 0).toFixed(2)}</p>
                          </div>
                          <Button 
                            size="sm" 
                            style={{ backgroundColor: config.primaryColor, color: '#fff' }}
                            className="w-full text-[10px] h-7 mt-3 font-bold"
                          >
                            Buy Now
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-10 px-4 rounded-xl border border-dashed border-zinc-300">
                      <Store className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
                      <p className="text-xs font-bold">No Products Uploaded Yet</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5">Add items in your dashboard to see them rendered live.</p>
                    </div>
                  )}
                </section>

                {/* 7. Customer Testimonials */}
                {config.testimonialsEnabled && config.testimonials?.length > 0 && (
                  <section className={`px-5 py-8 border-t ${
                    config.themeMode === 'dark' ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-100 bg-zinc-50/60'
                  }`}>
                    <h3 className="text-sm font-bold mb-4 text-center">Loved by Our Customers</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {config.testimonials.map((t, idx) => (
                        <div key={idx} className="p-3 bg-white rounded-xl border border-zinc-200 text-xs space-y-1.5 shadow-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-zinc-900">{t.name}</span>
                            <div className="flex text-amber-400">
                              {[...Array(t.rating || 5)].map((_, i) => (
                                <Star key={i} className="w-3 h-3 fill-amber-400" />
                              ))}
                            </div>
                          </div>
                          <p className="text-[11px] text-zinc-600 italic">"{t.text}"</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 8. FAQ Accordion */}
                {config.faqEnabled && config.faqs?.length > 0 && (
                  <section className="px-5 py-8 border-t border-zinc-200">
                    <h3 className="text-sm font-bold mb-4">Frequently Asked Questions</h3>
                    <div className="space-y-2 text-xs">
                      {config.faqs.map((f, idx) => (
                        <div key={idx} className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 space-y-1">
                          <p className="font-bold text-zinc-900 flex items-center justify-between">
                            {f.question}
                          </p>
                          <p className="text-[11px] text-zinc-600 leading-relaxed pt-1 border-t border-zinc-200/50">
                            {f.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 9. Business Contact & Operating Hours */}
                <footer className={`p-6 border-t mt-auto text-center space-y-3 ${
                  config.themeMode === 'dark' ? 'border-zinc-800 bg-zinc-950 text-zinc-400' : 'border-zinc-200 bg-white text-zinc-600'
                }`}>
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-zinc-900">{business?.name}</p>
                    <p className="text-[11px]">{config.address}</p>
                    <p className="text-[11px] text-emerald-600 font-semibold">{config.businessHours}</p>
                  </div>
                  <p className="text-[10px] text-zinc-400">© {new Date().getFullYear()} All rights reserved • Powered by NEX</p>
                </footer>

              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
