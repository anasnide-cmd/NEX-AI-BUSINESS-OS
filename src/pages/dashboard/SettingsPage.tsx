import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme, ThemeMode } from '@/contexts/ThemeContext';
import { db, logPlatformEvent } from '@/services/firestore';
import { doc, updateDoc, collection, query, where, getDocs, limit, orderBy } from 'firebase/firestore';
import { Loader2, Upload, X, ShieldCheck, Eye, Lock, AlertTriangle, Plus, Trash2, Check, CheckCircle2, RefreshCw, Sun, Moon, Monitor, Palette, Repeat, CreditCard } from 'lucide-react';
import { DlpRuleConfig, scanAndSanitizeText, DEFAULT_DLP_CONFIG, logDlpAuditEvent } from '@/lib/dlp';

export default function SettingsPage() {
  const { business, user, isAdmin } = useAuth();
  const { theme, setTheme, effectiveTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [dlpSaving, setDlpSaving] = useState(false);

  const [success, setSuccess] = useState(false);
  const [dlpSuccess, setDlpSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    type: '',
    website: '',
    description: '',
    logoUrl: '',
  });

  // DLP Configuration state
  const [dlpEnabled, setDlpEnabled] = useState(true);
  const [dlpConfig, setDlpConfig] = useState<DlpRuleConfig>(DEFAULT_DLP_CONFIG);
  const [newBlacklistWord, setNewBlacklistWord] = useState('');

  // Live DLP Sandbox Test state
  const [testInput, setTestInput] = useState('My card is 4532-1122-3344-5566 and my API key is sk-1234567890abcdef12345678.');
  const [testResult, setTestResult] = useState<ReturnType<typeof scanAndSanitizeText> | null>(null);

  // DLP Audit Logs state
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);

  useEffect(() => {
    if (business) {
      setFormData({
        name: business.name || '',
        type: business.type || '',
        website: business.website || '',
        description: business.description || '',
        logoUrl: business.logoUrl || '',
      });

      if (business.dlpConfig) {
        setDlpEnabled(business.dlpEnabled ?? true);
        setDlpConfig({
          ...DEFAULT_DLP_CONFIG,
          ...business.dlpConfig,
        });
      }
    }
  }, [business]);

  // Run initial sandbox test
  useEffect(() => {
    if (testInput) {
      setTestResult(scanAndSanitizeText(testInput, dlpConfig));
    } else {
      setTestResult(null);
    }
  }, [testInput, dlpConfig]);

  // Fetch DLP Audit logs
  const fetchAuditLogs = async () => {
    if (!user) return;
    setLoadingAuditLogs(true);
    try {
      const q = query(
        collection(db, 'dlp_audit_logs'),
        where('userId', '==', user.uid),
        limit(10)
      );
      const snap = await getDocs(q);
      const logs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAuditLogs(logs);
    } catch (err) {
      console.warn("Could not fetch DLP audit logs:", err);
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchAuditLogs();
    }
  }, [user]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024) {
      setError("Image must be smaller than 500KB");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData(prev => ({ ...prev, logoUrl: reader.result as string }));
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => {
    setFormData(prev => ({ ...prev, logoUrl: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !user) return;
    
    setLoading(true);
    setError(null);
    setSuccess(false);
    
    try {
      const businessRef = doc(db, 'businesses', business.id);
      await updateDoc(businessRef, {
        name: formData.name,
        type: formData.type,
        website: formData.website,
        description: formData.description,
        logoUrl: formData.logoUrl,
        userId: user.uid
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      console.error("Error updating business:", err);
      setError(err.message || "Failed to update profile.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDlpSettings = async () => {
    if (!business?.id || !user) return;
    setDlpSaving(true);
    setDlpSuccess(false);
    try {
      const businessRef = doc(db, 'businesses', business.id);
      await updateDoc(businessRef, {
        dlpEnabled,
        dlpConfig,
      });
      setDlpSuccess(true);
      setTimeout(() => setDlpSuccess(false), 3000);
    } catch (err) {
      console.error("Error saving DLP rules:", err);
    } finally {
      setDlpSaving(false);
    }
  };

  const addBlacklistWord = () => {
    if (!newBlacklistWord.trim()) return;
    if (!dlpConfig.customBlacklist.includes(newBlacklistWord.trim())) {
      setDlpConfig(prev => ({
        ...prev,
        customBlacklist: [...prev.customBlacklist, newBlacklistWord.trim()]
      }));
    }
    setNewBlacklistWord('');
  };

  const removeBlacklistWord = (wordToRemove: string) => {
    setDlpConfig(prev => ({
      ...prev,
      customBlacklist: prev.customBlacklist.filter(w => w !== wordToRemove)
    }));
  };

  const handleUpgradePlan = async () => {
    try {
      await logPlatformEvent('Subscription Update', 'Merchant upgraded subscription plan to Pro Enterprise', user?.uid || 'merchant', { plan: 'Pro Enterprise' });
      alert('Subscription plan successfully updated to Pro Enterprise!');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="max-w-4xl space-y-8">
      {isAdmin && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-zinc-900 to-zinc-800 text-white p-6 rounded-2xl shadow-sm">
          <div>
            <span className="text-xs bg-emerald-500 text-white font-semibold px-2.5 py-0.5 rounded-full">
              Founder Access
            </span>
            <h1 className="text-xl font-bold tracking-tight text-white mt-1">NEX Founder Admin Portal</h1>
            <p className="text-xs text-zinc-300 mt-0.5">Manage platform-wide users, global business data, and client payouts.</p>
          </div>
          <a
            href="/dashboard/admin"
            className="inline-flex items-center justify-center gap-2 bg-white text-zinc-900 hover:bg-zinc-100 font-semibold px-4 py-2.5 rounded-xl text-xs transition-colors shrink-0 shadow-sm"
          >
            Open Admin Dashboard &rarr;
          </a>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">Settings & Security</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">Manage business preferences, workspace theme, profile, and Data Loss Prevention (DLP).</p>
      </div>

      {/* Dark Theme & Appearance Setting */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-zinc-900 dark:bg-zinc-800 text-white flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                Workspace Theme & Appearance
                <span className="text-xs font-mono font-bold uppercase bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                  {effectiveTheme.toUpperCase()} MODE ACTIVE
                </span>
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Choose your preferred workspace theme across the dashboard interface.</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {/* Light Theme */}
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`p-4 rounded-xl border-2 text-left flex flex-col justify-between transition-all ${
              theme === 'light'
                ? 'border-zinc-900 dark:border-indigo-500 bg-zinc-50 dark:bg-zinc-800/80 ring-2 ring-zinc-900/10 dark:ring-indigo-500/30'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                <Sun className="w-4 h-4" />
              </div>
              {theme === 'light' && (
                <span className="text-[10px] font-bold text-white bg-zinc-900 px-2 py-0.5 rounded-full">Selected</span>
              )}
            </div>
            <div>
              <h3 className="font-bold text-sm text-zinc-900 dark:text-white">Light Mode</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Clean high-contrast light background for daytime use.</p>
            </div>
          </button>

          {/* Dark Theme */}
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`p-4 rounded-xl border-2 text-left flex flex-col justify-between transition-all ${
              theme === 'dark'
                ? 'border-zinc-900 dark:border-indigo-500 bg-zinc-900 text-white ring-2 ring-indigo-500/30'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-950 text-indigo-400 border border-indigo-800 flex items-center justify-center">
                <Moon className="w-4 h-4" />
              </div>
              {theme === 'dark' && (
                <span className="text-[10px] font-bold text-zinc-900 bg-white px-2 py-0.5 rounded-full">Selected</span>
              )}
            </div>
            <div>
              <h3 className="font-bold text-sm text-zinc-900 dark:text-white">Dark Mode</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Sleek dark canvas for low-light environment & eye comfort.</p>
            </div>
          </button>

          {/* System Auto */}
          <button
            type="button"
            onClick={() => setTheme('system')}
            className={`p-4 rounded-xl border-2 text-left flex flex-col justify-between transition-all ${
              theme === 'system'
                ? 'border-zinc-900 dark:border-indigo-500 bg-zinc-50 dark:bg-zinc-800/80 ring-2 ring-zinc-900/10 dark:ring-indigo-500/30'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
                <Monitor className="w-4 h-4" />
              </div>
              {theme === 'system' && (
                <span className="text-[10px] font-bold text-white bg-zinc-900 dark:bg-indigo-600 px-2 py-0.5 rounded-full">Auto</span>
              )}
            </div>
            <div>
              <h3 className="font-bold text-sm text-zinc-900 dark:text-white">System Preference</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Sync automatically with your operating system settings.</p>
            </div>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden">

        {/* Business Profile */}
        <div className="p-6 border-b border-zinc-200">
          <h2 className="text-lg font-semibold text-zinc-900 mb-1">Business Profile</h2>
          <p className="text-sm text-zinc-500 mb-6">Update your business details and branding.</p>
          
          {error && (
            <div className="p-3 mb-4 text-sm text-red-600 bg-red-50 rounded-md border border-red-100">
              {error}
            </div>
          )}
          
          {success && (
            <div className="p-3 mb-4 text-sm text-emerald-700 bg-emerald-50 rounded-md border border-emerald-100">
              Profile updated successfully!
            </div>
          )}
          
          <form onSubmit={handleUpdateProfile} className="space-y-6 max-w-xl">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-3">Business Logo</label>
              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center overflow-hidden shrink-0">
                  {formData.logoUrl ? (
                    <img src={formData.logoUrl} alt="Logo" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-zinc-400 font-medium text-xl">
                      {formData.name ? formData.name.charAt(0).toUpperCase() : 'N'}
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                    />
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      className="gap-2"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="w-4 h-4" />
                      Upload Logo
                    </Button>
                    {formData.logoUrl && (
                      <Button 
                        type="button" 
                        variant="ghost" 
                        size="sm"
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 px-2"
                        onClick={removeLogo}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">Recommended: Square image, max 500KB.</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Business Name</label>
                <Input 
                  value={formData.name} 
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Business Type</label>
                <Input 
                  value={formData.type} 
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  placeholder="e.g. E-commerce, Retail"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Website</label>
                <Input 
                  type="url"
                  value={formData.website} 
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  placeholder="https://example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Description</label>
                <textarea 
                  className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 min-h-[100px]"
                  value={formData.description} 
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
            </div>
            
            <Button type="submit" disabled={loading || !business}>
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {loading ? 'Saving...' : 'Save Profile Changes'}
            </Button>
          </form>
        </div>

        {/* DATA LOSS PREVENTION (DLP) SECTION */}
        <div className="p-6 border-b border-zinc-200 bg-zinc-50/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-zinc-900 flex items-center gap-2">
                  Data Loss Prevention (DLP)
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-medium px-2 py-0.5 rounded-full">
                    Active Guard
                  </span>
                </h2>
                <p className="text-sm text-zinc-500">
                  Protect sensitive PII, credit card details, National IDs, and API keys from leaking through AI agents or storefront chats.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={dlpEnabled} 
                  onChange={e => setDlpEnabled(e.target.checked)} 
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-zinc-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
              <span className="text-xs font-semibold text-zinc-700">
                {dlpEnabled ? 'DLP Enabled' : 'DLP Disabled'}
              </span>
            </div>
          </div>

          {dlpSuccess && (
            <div className="p-3 mb-4 text-sm text-emerald-700 bg-emerald-50 rounded-md border border-emerald-100 flex items-center gap-2">
              <Check className="w-4 h-4" /> Data Loss Prevention policies updated successfully!
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            {/* DLP Detection Rules */}
            <div className="bg-white p-5 rounded-xl border border-zinc-200 space-y-4">
              <h3 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-zinc-500" /> Automated Sanitization Rules
              </h3>

              <div className="space-y-3">
                <label className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-100 hover:bg-zinc-50 cursor-pointer text-xs">
                  <div>
                    <span className="font-medium text-zinc-900 block">Credit Card Numbers</span>
                    <span className="text-zinc-500 text-[11px]">Redacts 13 to 19 digit Visa, MasterCard, Amex patterns</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={dlpConfig.maskCreditCards}
                    onChange={e => setDlpConfig({ ...dlpConfig, maskCreditCards: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-100 hover:bg-zinc-50 cursor-pointer text-xs">
                  <div>
                    <span className="font-medium text-zinc-900 block">National ID / MyKad / SSN</span>
                    <span className="text-zinc-500 text-[11px]">Redacts identity numbers (e.g. 900101-14-5566)</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={dlpConfig.maskNationalId}
                    onChange={e => setDlpConfig({ ...dlpConfig, maskNationalId: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-100 hover:bg-zinc-50 cursor-pointer text-xs">
                  <div>
                    <span className="font-medium text-zinc-900 block">API Keys & Secret Credentials</span>
                    <span className="text-zinc-500 text-[11px]">Redacts tokens (sk-..., AIzaSy..., ghp_...)</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={dlpConfig.maskApiKeys}
                    onChange={e => setDlpConfig({ ...dlpConfig, maskApiKeys: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-100 hover:bg-zinc-50 cursor-pointer text-xs">
                  <div>
                    <span className="font-medium text-zinc-900 block">Phone Numbers</span>
                    <span className="text-zinc-500 text-[11px]">Redacts customer phone numbers</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={dlpConfig.maskPhoneNumbers}
                    onChange={e => setDlpConfig({ ...dlpConfig, maskPhoneNumbers: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                </label>
              </div>

              {/* Custom Blacklist */}
              <div className="pt-2 border-t border-zinc-100">
                <label className="block text-xs font-semibold text-zinc-900 mb-2">Custom Blacklisted Keywords</label>
                <div className="flex gap-2 mb-2">
                  <Input 
                    value={newBlacklistWord}
                    onChange={e => setNewBlacklistWord(e.target.value)}
                    placeholder="Add sensitive word (e.g. payroll)"
                    className="text-xs h-8"
                  />
                  <Button type="button" size="sm" onClick={addBlacklistWord} className="h-8 px-3 text-xs gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {dlpConfig.customBlacklist.map((word, index) => (
                    <span key={`${word}-${index}`} className="inline-flex items-center gap-1 bg-zinc-100 text-zinc-800 text-[11px] px-2 py-0.5 rounded border border-zinc-200">
                      {word}
                      <button onClick={() => removeBlacklistWord(word)} className="text-zinc-400 hover:text-red-600">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive DLP Live Inspection Sandbox */}
            <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 flex items-center gap-2 mb-1">
                  <Eye className="w-4 h-4 text-indigo-600" /> Live DLP Redaction Sandbox
                </h3>
                <p className="text-xs text-zinc-500 mb-3">Test input text below to preview real-time DLP data sanitization.</p>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1">Raw Input Text</label>
                    <textarea 
                      value={testInput} 
                      onChange={e => setTestInput(e.target.value)}
                      className="w-full text-xs border border-zinc-200 rounded-md p-2 h-20 bg-zinc-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-zinc-900 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500 mb-1 flex items-center justify-between">
                      <span>Sanitized DLP Output</span>
                      {testResult?.hasMatches && (
                        <span className="text-[10px] bg-red-100 text-red-700 font-semibold px-1.5 py-0.5 rounded">
                          {testResult.matchesCount} Sensitive Item(s) Redacted
                        </span>
                      )}
                    </label>
                    <div className="w-full text-xs border border-zinc-200 rounded-md p-2 h-20 bg-emerald-50/50 text-zinc-900 font-mono overflow-y-auto">
                      {testResult ? testResult.sanitizedText : testInput}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Button onClick={handleSaveDlpSettings} disabled={dlpSaving} className="w-full gap-2 text-xs bg-zinc-900 text-white">
                  {dlpSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {dlpSaving ? 'Saving DLP Policies...' : 'Save DLP Security Configuration'}
                </Button>
              </div>
            </div>
          </div>

          {/* DLP Audit Logs */}
          <div className="mt-6 bg-white rounded-xl border border-zinc-200 p-5">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" /> Recent DLP Security Audit Logs
                </h3>
                <p className="text-xs text-zinc-500">Log of intercepted sensitive data items redacted across your workspace.</p>
              </div>
              <Button size="sm" variant="ghost" className="h-7 text-xs gap-1 text-zinc-500" onClick={fetchAuditLogs}>
                <RefreshCw className="w-3 h-3" /> Refresh
              </Button>
            </div>

            {loadingAuditLogs ? (
              <div className="text-center py-6 text-xs text-zinc-400">Loading security logs...</div>
            ) : auditLogs.length === 0 ? (
              <div className="text-center py-6 text-xs text-zinc-500 bg-zinc-50 rounded-lg border border-dashed border-zinc-200">
                No security violations detected. Your workspace data is clean and protected.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 text-zinc-500 uppercase font-medium border-b border-zinc-200">
                    <tr>
                      <th className="px-3 py-2">Timestamp</th>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Detected Types</th>
                      <th className="px-3 py-2 text-right">Redacted Items</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {auditLogs.map((log, i) => (
                      <tr key={log.id || i} className="hover:bg-zinc-50">
                        <td className="px-3 py-2 text-zinc-500">{log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Recent'}</td>
                        <td className="px-3 py-2 font-medium text-zinc-900">{log.source || 'AI Agent Chat'}</td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1 flex-wrap">
                            {log.detectedTypes?.map((t: string, idx: number) => (
                              <span key={`${t}-${idx}`} className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-medium">
                                {t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-red-600">{log.matchesCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Billing & Subscription */}
        <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[11px] font-semibold mb-1">
                <Repeat className="w-3 h-3" />
                <span>PayPal Subscriptions</span>
              </div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Billing & Subscription</h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Automated recurring membership, invoices, and payment methods via PayPal.
              </p>
            </div>
            <Link to="/dashboard/subscriptions">
              <Button className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold gap-1.5 shadow-sm">
                <Repeat className="w-3.5 h-3.5" />
                <span>Manage PayPal Subscriptions</span>
              </Button>
            </Link>
          </div>
          
          <div className="bg-zinc-50 dark:bg-zinc-800/60 p-5 rounded-xl border border-zinc-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-zinc-900 dark:text-white text-base">
                  {business?.subscription?.planName || 'Starter Plan'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Active via PayPal
                </span>
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-400">
                {business?.subscription?.currency || 'MYR'} {business?.subscription?.amount ?? 39} / {business?.subscription?.billingCycle || 'month'}
                {' • '}
                <span>Renews on {business?.subscription?.nextBillingDate ? new Date(business.subscription.nextBillingDate).toLocaleDateString() : 'Dec 15, 2026'}</span>
              </div>
              <div className="text-[11px] font-mono text-zinc-400">
                PayPal Subscription ID: {business?.subscription?.paypalSubscriptionId || 'I-STARTER-DEFAULT'}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link to="/dashboard/subscriptions">
                <Button variant="outline" size="sm" className="text-xs gap-1">
                  Change Plan & Invoices &rarr;
                </Button>
              </Link>
            </div>
          </div>
        </div>
        
        {/* Danger Zone */}
        <div className="p-6">
          <h2 className="text-lg font-semibold text-red-600 mb-1">Danger Zone</h2>
          <p className="text-sm text-zinc-500 mb-6">Irreversible actions for your account.</p>
          
          <Button variant="destructive">Delete Business</Button>
        </div>
      </div>
    </div>
  );
}

