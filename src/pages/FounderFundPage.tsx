import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/button';
import { 
  Heart, 
  Coffee, 
  Zap, 
  Sparkles, 
  CheckCircle2, 
  ArrowLeft, 
  ShieldCheck, 
  Copy, 
  ExternalLink, 
  Share2, 
  Award, 
  Flame, 
  MessageSquare, 
  CreditCard, 
  Wallet, 
  ChevronRight, 
  Download, 
  ThumbsUp,
  Settings,
  Lock,
  Globe,
  Check,
  Send,
  Building,
  UserCheck,
  Users
} from 'lucide-react';
import nexLogo from '@/assets/nex-logo.png';
import { 
  DEFAULT_FOUNDER_TIERS, 
  DEFAULT_CAMPAIGN_CONFIG, 
  FounderDonation, 
  FounderCampaignConfig, 
  fetchFounderDonations, 
  submitFounderDonation, 
  fetchCampaignConfig, 
  saveCampaignConfig 
} from '@/services/founderFund';
import { FOUNDER_ADMIN_EMAIL } from '@/constants/admin';

export default function FounderFundPage() {
  const { user, business, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [donations, setDonations] = useState<FounderDonation[]>([]);
  const [config, setConfig] = useState<FounderCampaignConfig>(DEFAULT_CAMPAIGN_CONFIG);
  const [loading, setLoading] = useState(true);

  // Form State
  const [selectedTierId, setSelectedTierId] = useState<string>('compute');
  const [customAmount, setCustomAmount] = useState<string>('');
  const [frequency, setFrequency] = useState<'one_time' | 'monthly'>('one_time');
  const [donorName, setDonorName] = useState<string>('');
  const [donorEmail, setDonorEmail] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [isAnonymous, setIsAnonymous] = useState<boolean>(false);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'crypto' | 'paypal' | 'coffee'>('card');
  const [cryptoCurrency, setCryptoCurrency] = useState<'ETH' | 'BTC' | 'SOL'>('ETH');
  const [cryptoTxHash, setCryptoTxHash] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Card Simulation State
  const [cardNumber, setCardNumber] = useState('•••• •••• •••• 4242');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvc, setCardCvc] = useState('888');

  // Success Celebration Modal
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lastPledge, setLastPledge] = useState<FounderDonation | null>(null);

  // Admin / Founder Edit Modal
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editGoalAmount, setEditGoalAmount] = useState(config.targetGoalAmount);
  const [editGoalTitle, setEditGoalTitle] = useState(config.goalTitle);
  const [editGoalDesc, setEditGoalDesc] = useState(config.goalDescription);
  const [editEthWallet, setEditEthWallet] = useState(config.cryptoWallets.eth);
  const [editBtcWallet, setEditBtcWallet] = useState(config.cryptoWallets.btc);
  const [editSolWallet, setEditSolWallet] = useState(config.cryptoWallets.sol);

  // Wall Filter
  const [wallFilter, setWallFilter] = useState<'all' | 'top' | 'recent'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [likedDonationIds, setLikedDonationIds] = useState<string[]>([]);

  const isFounder = user?.email === FOUNDER_ADMIN_EMAIL || isAdmin;

  // Initialize data
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const [fetchedDonations, fetchedConfig] = await Promise.all([
        fetchFounderDonations(),
        fetchCampaignConfig()
      ]);
      setDonations(fetchedDonations);
      setConfig(fetchedConfig);
      setEditGoalAmount(fetchedConfig.targetGoalAmount);
      setEditGoalTitle(fetchedConfig.goalTitle);
      setEditGoalDesc(fetchedConfig.goalDescription);
      setEditEthWallet(fetchedConfig.cryptoWallets.eth);
      setEditBtcWallet(fetchedConfig.cryptoWallets.btc);
      setEditSolWallet(fetchedConfig.cryptoWallets.sol);
      setLoading(false);
    }
    loadData();
  }, []);

  // Prepopulate donor name/email if user is logged in
  useEffect(() => {
    if (user && !donorName) {
      setDonorName(user.displayName || business?.name || user.email?.split('@')[0] || '');
      setDonorEmail(user.email || '');
    }
  }, [user, business, donorName]);

  // Determine current pledge amount
  const currentAmount = useMemo(() => {
    if (selectedTierId === 'custom') {
      const parsed = parseFloat(customAmount);
      return isNaN(parsed) || parsed <= 0 ? 10 : parsed;
    }
    const tier = DEFAULT_FOUNDER_TIERS.find(t => t.id === selectedTierId);
    return tier ? tier.amount : 25;
  }, [selectedTierId, customAmount]);

  const currentTier = useMemo(() => {
    if (selectedTierId === 'custom') {
      return {
        id: 'custom',
        name: 'Custom Patron Contribution',
        amount: currentAmount,
        icon: '💖',
        perk: 'Custom personalized support directly empowering the founder and project.',
        color: 'indigo'
      };
    }
    return DEFAULT_FOUNDER_TIERS.find(t => t.id === selectedTierId) || DEFAULT_FOUNDER_TIERS[1];
  }, [selectedTierId, currentAmount]);

  // Aggregate stats
  const totalRaised = useMemo(() => {
    return donations.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  }, [donations]);

  const goalPercent = useMemo(() => {
    if (!config.targetGoalAmount || config.targetGoalAmount <= 0) return 100;
    return Math.min(100, Math.round((totalRaised / config.targetGoalAmount) * 100));
  }, [totalRaised, config.targetGoalAmount]);

  const supportersCount = donations.length;

  // Filtered Backers Wall
  const filteredDonations = useMemo(() => {
    let list = donations.filter(d => d.isPublic !== false);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(d => 
        (d.donorName || '').toLowerCase().includes(q) || 
        (d.message || '').toLowerCase().includes(q) ||
        (d.tierName || '').toLowerCase().includes(q)
      );
    }

    if (wallFilter === 'top') {
      return [...list].sort((a, b) => b.amount - a.amount);
    }
    if (wallFilter === 'recent') {
      return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list;
  }, [donations, searchQuery, wallFilter]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedAddress(label);
    showToast(`${label} address copied to clipboard!`, 'success');
    setTimeout(() => setCopiedAddress(null), 3000);
  };

  const handleLike = (donationId?: string) => {
    if (!donationId) return;
    if (likedDonationIds.includes(donationId)) return;
    setLikedDonationIds(prev => [...prev, donationId]);
    setDonations(prev => prev.map(d => {
      if (d.id === donationId) {
        return { ...d, likes: (d.likes || 0) + 1 };
      }
      return d;
    }));
    showToast('Heart reaction added! ❤️', 'success');
  };

  const handleSubmitPledge = async (e: React.FormEvent) => {
    e.preventDefault();

    if (currentAmount < 1) {
      showToast('Please enter a valid contribution amount of at least $1', 'error');
      return;
    }

    const finalDonorName = isAnonymous 
      ? 'Anonymous Supporter' 
      : (donorName.trim() || 'Friendly Backer');

    setIsSubmitting(true);

    try {
      const newDonationPayload: Omit<FounderDonation, 'id'> = {
        donorName: finalDonorName,
        donorEmail: donorEmail.trim() || undefined,
        amount: currentAmount,
        tierId: currentTier.id,
        tierName: currentTier.name,
        frequency,
        message: message.trim() || 'Excited to support Anas and the future of NEX!',
        paymentMethod,
        cryptoCurrency: paymentMethod === 'crypto' ? cryptoCurrency : undefined,
        cryptoTxHash: paymentMethod === 'crypto' ? cryptoTxHash.trim() : undefined,
        isPublic,
        userId: user?.uid,
        likes: 1,
        createdAt: new Date().toISOString()
      };

      const created = await submitFounderDonation(newDonationPayload);
      
      setDonations(prev => [created, ...prev]);
      setLastPledge(created);
      setShowSuccessModal(true);
      setMessage('');
      setCryptoTxHash('');
      showToast('Thank you so much! Your contribution has been recorded.', 'success');
    } catch (err: any) {
      console.error('Error submitting pledge:', err);
      showToast('Something went wrong submitting pledge. Please try again.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveConfig = async () => {
    const updated: Partial<FounderCampaignConfig> = {
      targetGoalAmount: Number(editGoalAmount) || config.targetGoalAmount,
      goalTitle: editGoalTitle,
      goalDescription: editGoalDesc,
      cryptoWallets: {
        eth: editEthWallet,
        btc: editBtcWallet,
        sol: editSolWallet
      }
    };
    await saveCampaignConfig(updated);
    setConfig(prev => ({ ...prev, ...updated }));
    setShowConfigModal(false);
    showToast('Founder campaign settings updated successfully!', 'success');
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors">
      {/* Founder / Admin Bar */}
      {isFounder && (
        <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-4 py-2.5 text-xs sm:text-sm font-medium shadow-sm">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-200" />
              <span>
                <strong>Founder Mode:</strong> Logged in as <strong>Anas (Founder / Admin)</strong>. You have administrative controls over this fund.
              </span>
            </div>
            <button
              onClick={() => setShowConfigModal(true)}
              className="inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white px-3 py-1 rounded-md text-xs font-semibold backdrop-blur-xs transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Manage Campaign Settings
            </button>
          </div>
        </div>
      )}

      {/* Navigation Header */}
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link 
              to={user ? "/dashboard" : "/"}
              className="p-2 -ml-2 text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{user ? "Back to Dashboard" : "Back to Home"}</span>
            </Link>
            <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700 hidden sm:block" />
            <Link to="/" className="flex items-center gap-2">
              <img src={nexLogo} alt="NEX Logo" className="h-7 w-auto object-contain dark:invert dark:brightness-200" />
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50 text-xs font-semibold">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500 animate-pulse" />
              <span>Official Founder Fund</span>
            </div>
            {user ? (
              <Link to="/dashboard">
                <Button size="sm" variant="outline" className="hidden sm:inline-flex">
                  Dashboard
                </Button>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900">
                  Log in
                </Link>
                <Link to="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-16 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-white via-zinc-50 to-zinc-100/60 dark:from-zinc-900 dark:via-zinc-900/80 dark:to-zinc-950">
        <div className="max-w-5xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold mb-6 border border-zinc-200 dark:border-zinc-700 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Empower Independent Builders • Keep NEX Accessible</span>
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-zinc-900 dark:text-white mb-6 leading-tight">
            Support the Founder & Fuel the <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-purple-600 to-rose-600 dark:from-indigo-400 dark:via-purple-400 dark:to-rose-400">
              Autonomous AI Workforce
            </span>
          </h1>

          <p className="text-base sm:text-xl text-zinc-600 dark:text-zinc-400 max-w-3xl mx-auto mb-8 leading-relaxed">
            NEX is crafted independently by <strong>Anas</strong> to give creators, merchants, and growing businesses an elite, tireless AI team. Your contribution directly sponsors high-performance GPU inferences, server clusters, and continuous open innovation.
          </p>

          {/* Founder Bio Card */}
          <div className="max-w-2xl mx-auto bg-white dark:bg-zinc-900 rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col sm:flex-row items-center gap-5 text-left mb-10">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-rose-500 p-0.5 flex-shrink-0 shadow-md">
              <div className="w-full h-full bg-zinc-900 rounded-[14px] flex items-center justify-center text-white font-bold text-2xl">
                A
              </div>
            </div>
            <div className="flex-1 min-w-0 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2 mb-1 flex-wrap">
                <h3 className="font-bold text-lg text-zinc-900 dark:text-white">Anas</h3>
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded font-semibold border border-indigo-200 dark:border-indigo-900/50">
                  <UserCheck className="w-3 h-3" /> Founder & Lead Architect
                </span>
                <span className="text-xs text-zinc-400 dark:text-zinc-500">• {FOUNDER_ADMIN_EMAIL}</span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-normal">
                "{config.founderBio}"
              </p>
            </div>
          </div>

          {/* Live Progress Bar & Fund Tracker */}
          <div className="max-w-3xl mx-auto bg-white dark:bg-zinc-900 rounded-2xl p-6 sm:p-8 border border-zinc-200 dark:border-zinc-800 shadow-md text-left">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-1">
                  {config.goalTitle}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-extrabold text-zinc-900 dark:text-white">
                    ${totalRaised.toLocaleString()}
                  </span>
                  <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    raised of ${config.targetGoalAmount.toLocaleString()} target
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-2xl sm:text-3xl font-bold text-indigo-600 dark:text-indigo-400">
                  {goalPercent}%
                </span>
                <span className="text-xs text-zinc-500 block">funded by community</span>
              </div>
            </div>

            {/* Visual Progress Track */}
            <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-4 rounded-full overflow-hidden p-0.5 relative shadow-inner mb-4">
              <div 
                className="bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500 h-full rounded-full transition-all duration-1000 relative shadow-sm"
                style={{ width: `${Math.max(5, goalPercent)}%` }}
              >
                <div className="absolute top-0 right-0 bottom-0 w-2 bg-white/40 animate-pulse rounded-full" />
              </div>
            </div>

            {/* Metrics Trio */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 text-center">
              <div>
                <span className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white block">
                  {supportersCount}
                </span>
                <span className="text-xs text-zinc-500 flex items-center justify-center gap-1">
                  <Users className="w-3 h-3 text-indigo-500" /> Backers
                </span>
              </div>
              <div>
                <span className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white block">
                  {goalPercent}%
                </span>
                <span className="text-xs text-zinc-500 flex items-center justify-center gap-1">
                  <Flame className="w-3 h-3 text-orange-500" /> Goal Reached
                </span>
              </div>
              <div>
                <span className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white block">
                  ~{(totalRaised * 100).toLocaleString()}+
                </span>
                <span className="text-xs text-zinc-500 flex items-center justify-center gap-1">
                  <Zap className="w-3 h-3 text-amber-500" /> AI Runs Funded
                </span>
              </div>
              <div>
                <span className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white block">
                  100%
                </span>
                <span className="text-xs text-zinc-500 flex items-center justify-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-500" /> Direct to Founder
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Support & Donation Grid */}
      <section className="py-16 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Interactive Contribution Form (7 cols) */}
          <div className="lg:col-span-7 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between pb-6 border-b border-zinc-100 dark:border-zinc-800 mb-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Heart className="w-6 h-6 text-rose-500 fill-rose-500" />
                  Make a Contribution
                </h2>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                  Choose your support tier or custom amount. Every pledge empowers NEX.
                </p>
              </div>

              {/* Frequency Toggle */}
              <div className="bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl flex items-center text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setFrequency('one_time')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    frequency === 'one_time'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                  }`}
                >
                  One-time
                </button>
                <button
                  type="button"
                  onClick={() => setFrequency('monthly')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                    frequency === 'monthly'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  Monthly
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmitPledge} className="space-y-6">
              {/* Preset Support Tiers */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-3">
                  1. Select a Support Tier
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  {DEFAULT_FOUNDER_TIERS.map((tier) => {
                    const isSelected = selectedTierId === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          setSelectedTierId(tier.id);
                          setCustomAmount('');
                        }}
                        className={`p-4 rounded-xl text-left border transition-all relative flex flex-col justify-between ${
                          isSelected
                            ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-600/20 shadow-xs'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900'
                        }`}
                      >
                        {tier.popular && (
                          <span className="absolute -top-2.5 right-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-2xs">
                            Most Popular
                          </span>
                        )}
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xl">{tier.icon}</span>
                              <span className="font-bold text-sm text-zinc-900 dark:text-white">{tier.name}</span>
                            </div>
                            <span className="font-extrabold text-base text-zinc-900 dark:text-white">
                              ${tier.amount}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug">
                            {tier.perk}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                          {isSelected ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 fill-indigo-600 text-white dark:fill-indigo-500" />
                              <span>Selected tier</span>
                            </>
                          ) : (
                            <span className="text-zinc-400 hover:text-zinc-600">Click to select</span>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {/* Custom Amount Button/Card */}
                  <div
                    onClick={() => setSelectedTierId('custom')}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      selectedTierId === 'custom'
                        ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-600/20 shadow-xs'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">✨</span>
                          <span className="font-bold text-sm text-zinc-900 dark:text-white">Custom Contribution</span>
                        </div>
                        <span className="text-xs font-semibold text-zinc-400">Any $</span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug mb-2">
                        Enter any amount you'd like to support the project with.
                      </p>
                    </div>

                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-sm font-bold text-zinc-500">$</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="e.g. 75"
                        value={customAmount}
                        onChange={(e) => {
                          setCustomAmount(e.target.value);
                          setSelectedTierId('custom');
                        }}
                        className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Contributor Details */}
              <div className="space-y-4 pt-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                  2. Backer Information & Note
                </label>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Your Name / Business</label>
                      <button
                        type="button"
                        onClick={() => setIsAnonymous(!isAnonymous)}
                        className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {isAnonymous ? "Use My Name" : "Stay Anonymous"}
                      </button>
                    </div>
                    <input
                      type="text"
                      disabled={isAnonymous}
                      placeholder={isAnonymous ? "Anonymous Supporter" : "e.g. Sarah Connor / Acme Goods"}
                      value={isAnonymous ? "" : donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                      Email Address <span className="text-zinc-400 font-normal">(for digital backer receipt)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. sarah@example.com"
                      value={donorEmail}
                      onChange={(e) => setDonorEmail(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Message to Anas <span className="text-zinc-400 font-normal">(words of encouragement or feedback)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Loving NEX! Excited to see the new AI workforce automations. Keep up the tremendous work!"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl p-3 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isPublic"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                  />
                  <label htmlFor="isPublic" className="text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                    Show my contribution and message on the public <strong>Backer Wall of Honor</strong> below
                  </label>
                </div>
              </div>

              {/* Payment / Contribution Method Tabs */}
              <div className="pt-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-3">
                  3. Select Payment Method
                </label>
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                      paymentMethod === 'card'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Card / Pay</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('crypto')}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                      paymentMethod === 'crypto'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Crypto / Web3</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('coffee')}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                      paymentMethod === 'coffee'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Coffee className="w-4 h-4 text-amber-500" />
                    <span>Buy Me Coffee</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paypal')}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                      paymentMethod === 'paypal'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Globe className="w-4 h-4 text-blue-500" />
                    <span>PayPal / Gate</span>
                  </button>
                </div>

                {/* Sub-view: Card Payment */}
                {paymentMethod === 'card' && (
                  <div className="bg-zinc-50 dark:bg-zinc-800/60 p-4 rounded-xl border border-zinc-200 dark:border-zinc-700 space-y-3">
                    <div className="flex items-center justify-between text-xs text-zinc-500">
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <Lock className="w-3.5 h-3.5" /> 256-bit Encrypted Checkout
                      </span>
                      <span>Visa, Mastercard, Amex, Apple Pay</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(e.target.value)}
                          placeholder="Card Number"
                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 text-xs font-mono text-zinc-900 dark:text-white"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          placeholder="MM/YY"
                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 text-xs font-mono text-zinc-900 dark:text-white text-center"
                        />
                        <input
                          type="text"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value)}
                          placeholder="CVC"
                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 text-xs font-mono text-zinc-900 dark:text-white text-center"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Sub-view: Crypto Wallet */}
                {paymentMethod === 'crypto' && (
                  <div className="bg-zinc-50 dark:bg-zinc-800/60 p-4 rounded-xl border border-zinc-200 dark:border-zinc-700 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Choose Network:</span>
                      <div className="flex items-center gap-1.5 text-xs">
                        {(['ETH', 'BTC', 'SOL'] as const).map((net) => (
                          <button
                            key={net}
                            type="button"
                            onClick={() => setCryptoCurrency(net)}
                            className={`px-2.5 py-1 rounded-md font-bold text-xs ${
                              cryptoCurrency === net
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            {net}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-semibold text-zinc-500">Founder's {cryptoCurrency} Wallet:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const addr = cryptoCurrency === 'ETH' ? config.cryptoWallets.eth :
                                         cryptoCurrency === 'BTC' ? config.cryptoWallets.btc :
                                         config.cryptoWallets.sol;
                            handleCopy(addr, cryptoCurrency);
                          }}
                          className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                        >
                          {copiedAddress === cryptoCurrency ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span className="text-emerald-500 font-bold">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Address</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="font-mono text-xs text-zinc-800 dark:text-zinc-200 truncate select-all">
                        {cryptoCurrency === 'ETH' ? config.cryptoWallets.eth :
                         cryptoCurrency === 'BTC' ? config.cryptoWallets.btc :
                         config.cryptoWallets.sol}
                      </p>
                    </div>

                    <div>
                      <label className="text-[11px] text-zinc-500 block mb-1">
                        Transaction Hash / ID <span className="text-zinc-400">(paste after sending to verify & display on backer wall):</span>
                      </label>
                      <input
                        type="text"
                        placeholder="0x... or tx hash"
                        value={cryptoTxHash}
                        onChange={(e) => setCryptoTxHash(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {/* Sub-view: External Coffee / PayPal Links */}
                {(paymentMethod === 'coffee' || paymentMethod === 'paypal') && (
                  <div className="bg-zinc-50 dark:bg-zinc-800/60 p-4 rounded-xl border border-zinc-200 dark:border-zinc-700 space-y-3">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      You can support directly via {paymentMethod === 'coffee' ? 'Buy Me a Coffee' : 'PayPal'}. After sending your contribution, click the button below to record your badge and message on the Backer Wall!
                    </p>
                    <a
                      href={paymentMethod === 'coffee' ? config.externalLinks.buyMeACoffee : config.externalLinks.paypal}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors"
                    >
                      {paymentMethod === 'coffee' ? <Coffee className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                      Open {paymentMethod === 'coffee' ? 'Buy Me A Coffee' : 'PayPal'} in New Tab
                      <ExternalLink className="w-3.5 h-3.5 ml-1" />
                    </a>
                  </div>
                )}
              </div>

              {/* Submit CTA Button */}
              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  size="lg"
                  className="w-full py-6 text-base font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-rose-600 hover:from-indigo-700 hover:via-purple-700 hover:to-rose-700 text-white shadow-lg transition-all transform active:scale-[0.99] flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <span>Recording Pledge...</span>
                  ) : (
                    <>
                      <Heart className="w-5 h-5 fill-white text-white" />
                      <span>
                        Back Anas with ${currentAmount} {frequency === 'monthly' ? '/ month' : 'Pledge'}
                      </span>
                    </>
                  )}
                </Button>
                <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-500 mt-2">
                  Transparent community funding • Instant digital backer certificate & receipt
                </p>
              </div>
            </form>
          </div>

          {/* Right Column: Why Fund Anas & Transparency (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Mission Statement Box */}
            <div className="bg-gradient-to-br from-indigo-900 to-zinc-900 text-white rounded-2xl p-6 sm:p-7 shadow-sm border border-indigo-800/40 relative overflow-hidden">
              <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
              <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider text-indigo-300 mb-3">
                <Award className="w-4 h-4 text-indigo-400" />
                <span>The Independent Philosophy</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold mb-3 leading-snug">
                Why Support Independent Builders?
              </h3>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed mb-4">
                "Big cloud software vendors lock small businesses into expensive $500+/mo SaaS contracts with opaque pricing. I'm building NEX to be a lean, high-velocity operating system where any store owner can launch AI agents in minutes. When you support NEX, you're not paying venture capitalists — you're funding real compute, real development, and true software craftsmanship."
              </p>
              <div className="flex items-center gap-3 pt-3 border-t border-white/10 text-xs text-zinc-400">
                <span className="font-semibold text-white">Anas</span>
                <span>•</span>
                <span>Solo Architect & Developer</span>
              </div>
            </div>

            {/* Fund Transparency Breakdown */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-1 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Where 100% of Your Support Goes
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-5">
                Full transparency into our operational budget and compute allocations:
              </p>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-zinc-800 dark:text-zinc-200">AI Model & GPU Inferences (Gemini 2.5)</span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-bold">45%</span>
                  </div>
                  <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-indigo-600 h-full rounded-full" style={{ width: '45%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-zinc-800 dark:text-zinc-200">Cloud Clusters & High-Availability DBs</span>
                    <span className="text-purple-600 dark:text-purple-400 font-bold">30%</span>
                  </div>
                  <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-purple-600 h-full rounded-full" style={{ width: '30%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-zinc-800 dark:text-zinc-200">Open Plugins, Tooling & SDK Releases</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">15%</span>
                  </div>
                  <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-emerald-600 h-full rounded-full" style={{ width: '15%' }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-zinc-800 dark:text-zinc-200">Coffee, Books & Sustenance for the Founder</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold">10%</span>
                  </div>
                  <div className="w-full bg-zinc-100 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-amber-500 h-full rounded-full" style={{ width: '10%' }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Campaign Milestones */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-4 flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-500" />
                Target Milestones
              </h3>

              <div className="space-y-4">
                {config.milestones.map((m, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <div className={`mt-0.5 p-1 rounded-full ${
                      m.achieved || totalRaised >= m.target
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500'
                    }`}>
                      <Check className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-900 dark:text-white">
                          {m.title}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 rounded font-semibold">
                          ${m.target.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {m.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* External Direct Links */}
            <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl p-5 border border-zinc-200 dark:border-zinc-700/60 flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block">External Support Options</span>
                <span className="text-xs text-zinc-500">Buy Me a Coffee, PayPal, GitHub</span>
              </div>
              <div className="flex items-center gap-2">
                {config.externalLinks.buyMeACoffee && (
                  <a
                    href={config.externalLinks.buyMeACoffee}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-amber-600 hover:text-amber-700 shadow-2xs transition-colors"
                    title="Buy Me a Coffee"
                  >
                    <Coffee className="w-4 h-4" />
                  </a>
                )}
                {config.externalLinks.paypal && (
                  <a
                    href={config.externalLinks.paypal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-blue-600 hover:text-blue-700 shadow-2xs transition-colors"
                    title="PayPal"
                  >
                    <Globe className="w-4 h-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.share) {
                      navigator.share({
                        title: 'Support Anas & NEX AI',
                        text: 'Support the founder of NEX and fuel autonomous AI agents for independent businesses!',
                        url: window.location.href
                      }).catch(() => {});
                    } else {
                      handleCopy(window.location.href, 'Fund Page Link');
                    }
                  }}
                  className="p-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 shadow-2xs transition-colors"
                  title="Share Campaign"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>

          </div>

        </div>
      </section>

      {/* Public Backer Wall & Community Encouragement */}
      <section className="py-16 px-4 sm:px-6 max-w-7xl mx-auto border-t border-zinc-200 dark:border-zinc-800">
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold mb-3 border border-rose-200 dark:border-rose-900/50">
            <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
            <span>Community Wall of Honor</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-zinc-900 dark:text-white mb-3">
            Voices of Our Backers & Champions
          </h2>
          <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
            Every contribution writes the next chapter of NEX. Here are the generous minds powering Anas's vision.
          </p>
        </div>

        {/* Wall Controls (Search & Filter Tabs) */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl w-full sm:w-auto">
            <button
              onClick={() => setWallFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                wallFilter === 'all'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
              }`}
            >
              All Backers ({donations.length})
            </button>
            <button
              onClick={() => setWallFilter('top')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                wallFilter === 'top'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
              }`}
            >
              Top Champions
            </button>
            <button
              onClick={() => setWallFilter('recent')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                wallFilter === 'recent'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
              }`}
            >
              Most Recent
            </button>
          </div>

          <div className="w-full sm:w-64">
            <input
              type="text"
              placeholder="Search backers or messages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Backers Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDonations.map((donation, idx) => {
            const hasLiked = likedDonationIds.includes(donation.id || '');
            return (
              <div 
                key={donation.id || idx}
                className="bg-white dark:bg-zinc-900 rounded-2xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Top Bar of Card */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shadow-xs">
                        {donation.donorName?.charAt(0)?.toUpperCase() || 'B'}
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-zinc-900 dark:text-white flex items-center gap-1.5">
                          <span>{donation.donorName}</span>
                          {donation.amount >= 100 && (
                            <Award className="w-3.5 h-3.5 text-amber-500" title="VIP Patron" />
                          )}
                        </h4>
                        <span className="text-[11px] text-zinc-400">
                          {new Date(donation.createdAt).toLocaleDateString(undefined, { 
                            month: 'short', 
                            day: 'numeric', 
                            year: 'numeric' 
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="inline-block font-extrabold text-sm text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/40">
                        ${donation.amount}
                      </span>
                      {donation.frequency === 'monthly' && (
                        <span className="block text-[10px] text-zinc-400 font-medium mt-0.5">
                          monthly
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Tier Badge */}
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-full mb-3">
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    <span>{donation.tierName}</span>
                  </div>

                  {/* Backer Message */}
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed italic mb-4">
                    "{donation.message}"
                  </p>
                </div>

                {/* Card Footer Actions */}
                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
                  <span className="text-[11px] uppercase tracking-wider font-mono">
                    {donation.paymentMethod === 'crypto' 
                      ? `🪙 ${donation.cryptoCurrency || 'Crypto'}`
                      : donation.paymentMethod === 'coffee'
                      ? '☕ Coffee'
                      : '💳 Card'}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleLike(donation.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      hasLiked
                        ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                        : 'text-zinc-500 hover:text-rose-600 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${hasLiked ? 'fill-rose-600 text-rose-600' : ''}`} />
                    <span>{donation.likes || 0}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Digital Backer Certificate & Celebration Modal */}
      {showSuccessModal && lastPledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-lg w-full p-6 sm:p-8 border border-zinc-200 dark:border-zinc-800 shadow-2xl relative text-center">
            
            <div className="w-16 h-16 bg-rose-100 dark:bg-rose-950/60 rounded-full flex items-center justify-center mx-auto mb-4 border-2 border-rose-300 dark:border-rose-800">
              <Heart className="w-8 h-8 text-rose-600 fill-rose-600 animate-bounce" />
            </div>

            <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Pledge Confirmed & Recorded
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white mt-1 mb-2">
              Thank You, {lastPledge.donorName}!
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto mb-6">
              Your generous <strong>${lastPledge.amount}</strong> contribution directly empowers Anas to keep NEX running, fast, and accessible to creators worldwide.
            </p>

            {/* Digital Certificate Badge Box */}
            <div className="bg-gradient-to-tr from-zinc-900 via-indigo-950 to-zinc-900 text-white rounded-2xl p-5 text-left border border-indigo-500/30 shadow-md mb-6 relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3">
                <div className="flex items-center gap-2">
                  <img src={nexLogo} alt="NEX" className="h-5 w-auto invert brightness-200" />
                  <span className="text-xs font-bold uppercase tracking-widest text-indigo-300">Official Backer Pass</span>
                </div>
                <span className="font-mono text-[10px] text-zinc-400">ID #{lastPledge.id?.slice(0, 8) || 'NEX-889'}</span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wider block">Champion</span>
                  <span className="font-bold text-white text-sm truncate block">{lastPledge.donorName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wider block">Support Tier</span>
                  <span className="font-bold text-indigo-300 text-sm">{lastPledge.tierName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wider block">Contribution</span>
                  <span className="font-extrabold text-emerald-400 text-base">${lastPledge.amount}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase tracking-wider block">Signed By</span>
                  <span className="font-serif italic text-amber-200 text-sm">Anas, Founder</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                onClick={() => {
                  const shareText = `I just backed Anas and the NEX AI Autonomous Workforce fund! Check it out: ${window.location.href}`;
                  if (navigator.share) {
                    navigator.share({ title: 'Backed NEX AI', text: shareText, url: window.location.href });
                  } else {
                    navigator.clipboard.writeText(shareText);
                    showToast('Share text copied to clipboard!', 'success');
                  }
                }}
                variant="outline"
                className="flex-1 gap-2 text-xs"
              >
                <Share2 className="w-4 h-4" />
                Share on Social
              </Button>

              <Button
                onClick={() => setShowSuccessModal(false)}
                className="flex-1 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold"
              >
                View on Backer Wall
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Admin / Founder Settings Modal */}
      {showConfigModal && isFounder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xl">
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white mb-2 flex items-center gap-2">
              <Settings className="w-5 h-5 text-indigo-600" />
              Founder Campaign Settings
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              Configure your funding goal amount, mission title, and crypto wallet addresses.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">Target Goal ($USD)</label>
                <input
                  type="number"
                  value={editGoalAmount}
                  onChange={(e) => setEditGoalAmount(Number(e.target.value))}
                  className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2 font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">Campaign Title</label>
                <input
                  type="text"
                  value={editGoalTitle}
                  onChange={(e) => setEditGoalTitle(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2"
                />
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">Goal Description / Pitch</label>
                <textarea
                  rows={2}
                  value={editGoalDesc}
                  onChange={(e) => setEditGoalDesc(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg p-2 resize-none"
                />
              </div>

              <div className="border-t border-zinc-100 dark:border-zinc-800 pt-3">
                <span className="font-bold text-zinc-700 dark:text-zinc-300 block mb-2">Crypto Wallets</span>
                
                <div className="space-y-2">
                  <div>
                    <label className="text-[10px] text-zinc-400 uppercase font-mono">Ethereum / Arbitrum / Base</label>
                    <input
                      type="text"
                      value={editEthWallet}
                      onChange={(e) => setEditEthWallet(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg p-1.5 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-400 uppercase font-mono">Solana Address</label>
                    <input
                      type="text"
                      value={editSolWallet}
                      onChange={(e) => setEditSolWallet(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg p-1.5 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-400 uppercase font-mono">Bitcoin Address</label>
                    <input
                      type="text"
                      value={editBtcWallet}
                      onChange={(e) => setEditBtcWallet(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg p-1.5 font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800">
              <Button variant="outline" size="sm" onClick={() => setShowConfigModal(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveConfig}>
                Save Settings
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="py-12 px-4 sm:px-6 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <img src={nexLogo} alt="NEX" className="h-6 w-auto object-contain dark:invert dark:brightness-200" />
            <span>• Built with craftsmanship by Anas</span>
          </div>
          <p>© 2026 NEX AI Business Operating System. All contributions directly support open compute & infrastructure.</p>
        </div>
      </footer>
    </div>
  );
}
