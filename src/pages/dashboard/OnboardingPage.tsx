import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, diagnoseBusinessCreation, logPlatformEvent } from '@/services/firestore';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { user, business, businessLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  useEffect(() => {
    if (business && !businessLoading) {
      navigate('/dashboard');
    }
  }, [business, businessLoading, navigate]);

  const [formData, setFormData] = useState({
    name: '',
    type: '',
    description: '',
    website: '',
    currency: 'MYR',
    timezone: 'Asia/Kuala_Lumpur',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    
    setLoading(true);
    setError(null);

    try {
      const payload = {
        userId: user.uid,
        name: formData.name,
        type: formData.type,
        description: formData.description,
        website: formData.website,
        currency: formData.currency,
        timezone: formData.timezone,
        createdAt: serverTimestamp(),
      };
      
      diagnoseBusinessCreation(user.uid, payload);
      
      await addDoc(collection(db, 'businesses'), payload);
      await logPlatformEvent('Business Creation', `New business workspace "${formData.name}" created (${formData.type || 'General'})`, user.uid, { businessName: formData.name, type: formData.type });
      setSuccess(true);
      
      // Let AuthContext pick up the change and navigate via useEffect, or fallback:
      setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'An error occurred during onboarding');
      setLoading(false);
    }
  };

  if (businessLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-900 mb-4" />
        <p className="text-zinc-500">Checking your workspace...</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-12 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 mb-2">Tell us about your business</h1>
        <p className="text-zinc-600">Let's set up your NEX workspace. You can change these details later.</p>
      </div>

      {error && (
        <div className="p-4 mb-6 text-sm text-red-600 bg-red-50 rounded-lg border border-red-100">
          {error}
        </div>
      )}
      
      {success && (
        <div className="p-4 mb-6 text-sm text-emerald-700 bg-emerald-50 rounded-lg border border-emerald-100 flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500" />
          Business workspace created successfully! Redirecting...
        </div>
      )}

      <div className="bg-white p-8 rounded-2xl border border-zinc-200 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">Business Name *</label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                placeholder="e.g. Acme Clothing"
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
                value={formData.website}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                placeholder="https://example.com"
                type="url"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Currency</label>
                <select 
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm ring-offset-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2"
                  value={formData.currency}
                  onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="MYR">MYR (RM)</option>
                  <option value="SGD">SGD ($)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Timezone</label>
                <select 
                  className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm ring-offset-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2"
                  value={formData.timezone}
                  onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                >
                  <option value="America/New_York">Eastern Time (ET)</option>
                  <option value="America/Los_Angeles">Pacific Time (PT)</option>
                  <option value="Europe/London">London (GMT)</option>
                  <option value="Asia/Singapore">Singapore (SGT)</option>
                  <option value="Asia/Kuala_Lumpur">Kuala Lumpur (MYT)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">Brief Description</label>
              <textarea
                className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 min-h-[100px]"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="What does your business do? Who are your customers?"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
            <Button type="button" variant="ghost" onClick={() => navigate('/dashboard')}>
              Skip for now
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Creating...' : 'Create Business Workspace'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
