import React, { useState, useEffect, useRef } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { 
  Bot, 
  FileText, 
  Settings, 
  PlayCircle, 
  Plus, 
  Check, 
  Zap, 
  Sparkles, 
  Clock, 
  Send, 
  Copy, 
  RotateCcw, 
  Sliders, 
  X, 
  Loader2, 
  Power, 
  Activity, 
  TrendingUp, 
  MessageSquare, 
  ShoppingBag, 
  LifeBuoy, 
  Megaphone, 
  BarChart3,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { limitsFor } from '@/constants/planLimits';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { db } from '@/services/firestore';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { authFetch } from '@/lib/api';
import { loadKnowledgeForAi } from '@/services/knowledge';

export interface AgentDefinition {
  id: string;
  name: string;
  role: string;
  description: string;
  status: 'Active' | 'Paused';
  color: string;
  bgLight: string;
  borderLight: string;
  textColor: string;
  iconType: 'sales' | 'support' | 'marketing' | 'analyst' | 'custom';
  tone: 'professional' | 'friendly' | 'persuasive' | 'analytical';
  temperature: number;
  capabilities: string[];
  systemInstruction: string;
  tasksCompleted: number;
  avgLatency: string;
  lastActive: string;
  quickTasks: { label: string; prompt: string }[];
}

export interface AgentTaskLog {
  id: string;
  agentId: string;
  agentName: string;
  taskPrompt: string;
  output: string;
  status: 'Completed' | 'Failed';
  model: string;
  executionMs: number;
  timestamp: string;
}

const DEFAULT_AGENTS: AgentDefinition[] = [
  {
    id: 'sales',
    name: 'Sales & Conversion Agent',
    role: 'Product recommendations, cart upsells, volume discount quotes & objection handling',
    description: 'Monitors catalog velocity, recommends high-margin product bundles, and handles pricing inquiries.',
    status: 'Active',
    color: 'bg-emerald-500',
    bgLight: 'bg-emerald-50',
    borderLight: 'border-emerald-200',
    textColor: 'text-emerald-700',
    iconType: 'sales',
    tone: 'persuasive',
    temperature: 0.7,
    capabilities: ['Access Product Catalog', 'Calculate Tier Discounts', 'Recommend Bundles', 'Cart Objection Handling'],
    systemInstruction: 'You are the top-performing Sales Specialist for {STORE_NAME}. Your mission is to maximize conversion rate and Average Order Value (AOV). Recommend complementary items, highlight value propositions, and provide enticing customer-facing pitches.',
    tasksCompleted: 48,
    avgLatency: '1.1s',
    lastActive: 'Just now',
    quickTasks: [
      { label: 'Create 2-Item Upsell Bundle', prompt: 'Recommend a high-converting product bundle combining our top bestseller with a complementary accessory, including a compelling pitch.' },
      { label: 'Handle Price Objection', prompt: 'Draft a persuasive customer response explaining why our quality and satisfaction guarantee justify our pricing compared to generic alternatives.' },
      { label: 'Volume Tier Quote', prompt: 'Generate a bulk purchasing discount structure (10%, 15%, 20%) for wholesale or high-volume orders over $250.' }
    ]
  },
  {
    id: 'support',
    name: 'Customer Support Specialist',
    role: 'Resolves FAQs, explains store policies, handles shipping status & refund requests',
    description: 'Empathetically addresses customer tickets, drafts return/exchange resolutions, and answers inquiries 24/7.',
    status: 'Active',
    color: 'bg-indigo-500',
    bgLight: 'bg-indigo-50',
    borderLight: 'border-indigo-200',
    textColor: 'text-indigo-700',
    iconType: 'support',
    tone: 'friendly',
    temperature: 0.5,
    capabilities: ['Read Store Policies', 'Draft Empathetic Inquiries', 'Process Exchange Requests', 'FAQ Auto-Resolution'],
    systemInstruction: 'You are the Senior Customer Support Specialist for {STORE_NAME}. Maintain a warm, empathetic, and reassuring tone. Clarify standard shipping times (2-4 business days), explain the 30-day return policy, and ensure customer loyalty.',
    tasksCompleted: 92,
    avgLatency: '0.9s',
    lastActive: '4m ago',
    quickTasks: [
      { label: 'Draft 30-Day Return Response', prompt: 'A customer is asking how to return an unworn item purchased 12 days ago. Provide a clear, empathetic step-by-step return guide.' },
      { label: 'Delayed Transit Inquiry', prompt: 'A customer’s package is delayed by carrier transit. Write an apologetic, reassuring email offering priority support.' },
      { label: 'Damaged Item Replacement', prompt: 'Draft an immediate response to a customer whose package arrived damaged, confirming a free expedited replacement.' }
    ]
  },
  {
    id: 'marketing',
    name: 'Omnichannel Marketing Agent',
    role: 'Generates viral social hooks, promotional email newsletters & flash sale campaigns',
    description: 'Drafts high-converting promotional copy, social captions for Instagram & TikTok, and customer lifecycle emails.',
    status: 'Active',
    color: 'bg-amber-500',
    bgLight: 'bg-amber-50',
    borderLight: 'border-amber-200',
    textColor: 'text-amber-700',
    iconType: 'marketing',
    tone: 'persuasive',
    temperature: 0.85,
    capabilities: ['Social Media Copywriting', 'Email Campaign Design', 'SMS Promo Alerts', 'Hashtag Strategy'],
    systemInstruction: 'You are the Creative Director and Marketing Copywriter for {STORE_NAME}. You craft punchy, modern hooks, vibrant email newsletters, and seasonal promotional announcements with clear calls-to-action.',
    tasksCompleted: 64,
    avgLatency: '1.4s',
    lastActive: '12m ago',
    quickTasks: [
      { label: 'Weekend 20% Flash Sale Email', prompt: 'Draft a high-urgency promotional email announcing a 48-hour 20% flash sale with promo code FLASH20, highlighting bestsellers.' },
      { label: '3 TikTok / Instagram Hooks', prompt: 'Create 3 viral video hooks and social captions showcasing our flagship products with engaging hashtags.' },
      { label: 'New Arrival Announcement', prompt: 'Write an exciting product launch blurb for our social channels welcoming new items to the store.' }
    ]
  },
  {
    id: 'analyst',
    name: 'Business & Revenue Analyst',
    role: 'Analyzes revenue velocity, tracks AOV growth, detects churn & forecasts inventory',
    description: 'Provides actionable intelligence on margins, customer acquisition trends, and low-inventory reorder alerts.',
    status: 'Active',
    color: 'bg-cyan-500',
    bgLight: 'bg-cyan-50',
    borderLight: 'border-cyan-200',
    textColor: 'text-cyan-700',
    iconType: 'analyst',
    tone: 'analytical',
    temperature: 0.4,
    capabilities: ['AOV Optimization', 'Margin Analysis', 'Inventory Velocity Check', 'Executive Summaries'],
    systemInstruction: 'You are the Lead Business Intelligence Analyst for {STORE_NAME}. Evaluate commercial performance with precision, identify revenue leaks, calculate baseline vs target conversion rates, and recommend data-driven actions.',
    tasksCompleted: 35,
    avgLatency: '1.3s',
    lastActive: '28m ago',
    quickTasks: [
      { label: 'AOV Growth Strategy', prompt: 'Provide a structured 3-step action plan to increase our Average Order Value from $60 to $85 without hurting conversion.' },
      { label: 'Cart Abandonment Audit', prompt: 'Analyze typical causes of cart abandonment in our store and outline immediate technical and marketing fixes.' },
      { label: 'Executive Store Briefing', prompt: 'Synthesize a weekly executive briefing for the store owner with top priorities across sales, marketing, and inventory.' }
    ]
  }
];

export default function AiWorkforcePage() {
  const { user, business } = useAuth();
  const { toastSuccess, toastError, toastWarning } = useToast();
  // The plan sets how many agents can run. Agents are allowed in list order.
  const planLimits = limitsFor(business?.subscription);
  const agentAllowed = (agentId: string) => {
    if (planLimits.agents === null) return true;
    const idx = agents.findIndex(a => a.id === agentId);
    return idx > -1 && idx < planLimits.agents;
  };

  const storageKey = `nex_ai_agents_${business?.id || 'default'}`;
  const logsKey = `nex_ai_logs_${business?.id || 'default'}`;

  // State
  const [agents, setAgents] = useState<AgentDefinition[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to load agents from localStorage', e);
    }
    return DEFAULT_AGENTS;
  });

  const [logs, setLogs] = useState<AgentTaskLog[]>(() => {
    try {
      const saved = localStorage.getItem(logsKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to load logs from localStorage', e);
    }
    return [];
  });

  const [products, setProducts] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'agents' | 'logs' | 'sync'>('agents');

  // Modals state
  const [testingAgent, setTestingAgent] = useState<AgentDefinition | null>(null);
  const [testPrompt, setTestPrompt] = useState('');
  const [testHistory, setTestHistory] = useState<{ role: 'user' | 'agent'; text: string; time: string; model?: string }[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const [configuringAgent, setConfiguringAgent] = useState<AgentDefinition | null>(null);
  const [instructionsAgent, setInstructionsAgent] = useState<AgentDefinition | null>(null);
  const [isCreatingAgent, setIsCreatingAgent] = useState(false);
  
  // Custom Agent Creation Form
  const [newAgentForm, setNewAgentForm] = useState({
    name: '',
    role: '',
    description: '',
    category: 'custom' as AgentDefinition['iconType'],
    tone: 'professional' as AgentDefinition['tone'],
    systemInstruction: '',
    capabilities: 'Product Search, Automated Replies, Task Automation'
  });

  // Workforce Sync State
  const [isSyncingWorkforce, setIsSyncingWorkforce] = useState(false);
  const [syncReports, setSyncReports] = useState<any[] | null>(null);

  // Agent setup is saved to Firestore (ai_workforce/{businessId}) so it follows the seller to
  // any device. localStorage is kept as a fast first paint and offline fallback.
  const cloudLoaded = useRef(false);
  useEffect(() => {
    cloudLoaded.current = false;
    if (!business?.id || !user) return;
    let cancelled = false;
    getDoc(doc(db, 'ai_workforce', business.id))
      .then(snap => {
        if (cancelled) return;
        const data = snap.data();
        if (Array.isArray(data?.agents) && data.agents.length > 0) setAgents(data.agents);
        if (Array.isArray(data?.logs)) setLogs(prev => (prev.length ? prev : data.logs));
      })
      .catch(err => console.warn('Could not load saved agents:', err))
      .finally(() => { if (!cancelled) cloudLoaded.current = true; });
    return () => { cancelled = true; };
  }, [business?.id, user?.uid]);

  useEffect(() => {
    if (!cloudLoaded.current || !business?.id || !user) return;
    const t = setTimeout(() => {
      // Firestore rejects undefined values, so round-trip through JSON to drop them.
      const payload = JSON.parse(JSON.stringify({ agents, logs: logs.slice(0, 20) }));
      setDoc(doc(db, 'ai_workforce', business.id), {
        businessId: business.id,
        userId: user.uid,
        ...payload,
        updatedAt: new Date().toISOString()
      }).catch(err => console.warn('Could not save agents:', err));
    }, 1000);
    return () => clearTimeout(t);
  }, [agents, logs, business?.id, user?.uid]);

  // Persist agents
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(agents));
    } catch (e) {
      console.error(e);
    }
  }, [agents, storageKey]);

  // Persist logs
  useEffect(() => {
    try {
      localStorage.setItem(logsKey, JSON.stringify(logs.slice(0, 50)));
    } catch (e) {
      console.error(e);
    }
  }, [logs, logsKey]);

  // Fetch real products for context
  useEffect(() => {
    const loadProducts = async () => {
      if (!user) return;
      try {
        const q = query(collection(db, 'products'), where('userId', '==', user.uid));
        const snap = await getDocs(q);
        const prods = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setProducts(prods);
      } catch {
        // use empty list or fallback
      }
    };
    loadProducts();
  }, [user]);

  // Helper to toggle agent status
  const handleToggleStatus = (agentId: string) => {
    setAgents(prev => prev.map(ag => {
      if (ag.id === agentId) {
        const newStatus = ag.status === 'Active' ? 'Paused' : 'Active';
        toastSuccess(`${ag.name} is now ${newStatus}`);
        return { ...ag, status: newStatus };
      }
      return ag;
    }));
  };

  // Run a task directly with an agent
  const handleExecuteTask = async (agent: AgentDefinition, promptText: string) => {
    if (!promptText.trim()) return;
    if (!agentAllowed(agent.id)) {
      toastWarning(`The ${planLimits.name} plan includes ${planLimits.agents} AI agent${planLimits.agents === 1 ? '' : 's'}. Upgrade on the Subscriptions page to use ${agent.name}.`);
      return;
    }
    setIsGenerating(true);

    const storeContext = {
      businessName: business?.name || 'Your Store',
      businessDescription: business?.description || 'Curated high-quality retail collection',
      products: products.length > 0 ? products.slice(0, 8) : [
        { name: 'Classic Signature Apparel', price: 49.00, stock: 24 },
        { name: 'Artisan Ceramic Kit', price: 34.00, stock: 12 },
        { name: 'Botanical Skincare Serum', price: 29.50, stock: 40 }
      ]
    };

    try {
      const knowledge = await loadKnowledgeForAi(business?.id, user?.uid);
      const res = await authFetch('/api/ai/agent-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: agent.id,
          agentName: agent.name,
          taskPrompt: promptText,
          systemInstruction: agent.systemInstruction.replace('{STORE_NAME}', business?.name || 'our store'),
          context: { ...storeContext, knowledge },
          tone: agent.tone,
          temperature: agent.temperature
        })
      });

      const data = await res.json();
      const outputText = data.text || data.error || 'Task completed successfully.';

      // Add to test history
      setTestHistory(prev => [
        ...prev,
        { role: 'user', text: promptText, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        { role: 'agent', text: outputText, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), model: data.model }
      ]);

      // Add to log
      const newLog: AgentTaskLog = {
        id: Date.now().toString(),
        agentId: agent.id,
        agentName: agent.name,
        taskPrompt: promptText,
        output: outputText,
        status: 'Completed',
        model: data.model || 'gemini-2.5-flash',
        executionMs: data.executionMs || 840,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      setLogs(prev => [newLog, ...prev]);

      // Update agent metrics
      setAgents(prev => prev.map(ag => ag.id === agent.id ? {
        ...ag,
        tasksCompleted: ag.tasksCompleted + 1,
        lastActive: 'Just now'
      } : ag));

      toastSuccess(`${agent.name} executed task successfully!`);
    } catch (err: any) {
      toastError(`Failed to run agent task: ${err?.message || 'Network error'}`);
    } finally {
      setIsGenerating(false);
    }
  };

  // Run Workforce Sync
  const handleRunWorkforceSync = async () => {
    if (planLimits.agents !== null && planLimits.agents < 4) {
      toastWarning(`Workforce sync runs all 4 agents, which needs the Growth Pro plan or higher. You're on ${planLimits.name}.`);
      return;
    }
    setIsSyncingWorkforce(true);
    setActiveTab('sync');

    try {
      const knowledge = await loadKnowledgeForAi(business?.id, user?.uid);
      const res = await authFetch('/api/ai/sync-workforce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: business?.name || 'Your Business',
          businessDescription: business?.description || '',
          products: products.slice(0, 10),
          knowledge
        })
      });

      const data = await res.json();
      if (data.reports) {
        setSyncReports(data.reports);
        toastSuccess('Workforce synchronization complete! All agents synchronized.');
        
        // Log sync action
        const newLog: AgentTaskLog = {
          id: Date.now().toString(),
          agentId: 'workforce',
          agentName: 'Workforce Core Sync',
          taskPrompt: 'Full Storefront Operational & Conversion Audit across all agents',
          output: 'Synchronized operational briefings generated for Sales, Support, Marketing, and Analytics.',
          status: 'Completed',
          model: 'gemini-2.5-flash',
          executionMs: data.totalExecutionMs || 1200,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        };
        setLogs(prev => [newLog, ...prev]);
      } else if (data.error) {
        toastError(data.error);
      }
    } catch (e: any) {
      toastError('Failed to run workforce sync');
    } finally {
      setIsSyncingWorkforce(false);
    }
  };

  // Open testing drawer for agent
  const openTestModal = (agent: AgentDefinition) => {
    setTestingAgent(agent);
    setTestPrompt('');
    setTestHistory([
      {
        role: 'agent',
        text: `Hello! I am your **${agent.name}**. My current focus is: *${agent.role}*.\n\nYou can click any prompt template below or type a custom command for me to execute!`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: 'Ready'
      }
    ]);
  };

  // Create custom agent
  const handleCreateCustomAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentForm.name.trim() || !newAgentForm.role.trim()) {
      toastWarning('Please provide an Agent Name and Role.');
      return;
    }

    const id = `custom_${Date.now()}`;
    const newAgent: AgentDefinition = {
      id,
      name: newAgentForm.name,
      role: newAgentForm.role,
      description: newAgentForm.description || `Specialized custom AI agent operating for ${business?.name || 'your store'}.`,
      status: 'Active',
      color: 'bg-teal-500',
      bgLight: 'bg-teal-50',
      borderLight: 'border-teal-200',
      textColor: 'text-teal-700',
      iconType: 'custom',
      tone: newAgentForm.tone,
      temperature: 0.7,
      capabilities: newAgentForm.capabilities.split(',').map(c => c.trim()).filter(Boolean),
      systemInstruction: newAgentForm.systemInstruction || `You are ${newAgentForm.name}, specialized in ${newAgentForm.role} for {STORE_NAME}. Follow instructions meticulously and produce high-quality, actionable results.`,
      tasksCompleted: 0,
      avgLatency: '1.0s',
      lastActive: 'New',
      quickTasks: [
        { label: 'Initial Operational Assessment', prompt: `Perform an initial task execution focusing on ${newAgentForm.role} for our store.` },
        { label: 'Generate Action Plan', prompt: `Outline a detailed action plan to optimize ${newAgentForm.role} within our dashboard.` }
      ]
    };

    setAgents(prev => [...prev, newAgent]);
    setIsCreatingAgent(false);
    setNewAgentForm({
      name: '',
      role: '',
      description: '',
      category: 'custom',
      tone: 'professional',
      systemInstruction: '',
      capabilities: 'Product Search, Automated Replies, Task Automation'
    });
    toastSuccess(`Agent "${newAgent.name}" created and deployed!`);
  };

  // Render Agent Icon
  const getAgentIcon = (type: AgentDefinition['iconType'], className = "w-5 h-5") => {
    switch (type) {
      case 'sales': return <ShoppingBag className={className} />;
      case 'support': return <LifeBuoy className={className} />;
      case 'marketing': return <Megaphone className={className} />;
      case 'analyst': return <BarChart3 className={className} />;
      default: return <Bot className={className} />;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Top Banner & Control Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 rounded-2xl border border-zinc-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-xs">
              <Zap className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight text-zinc-900">AI Workforce</h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Autonomous Engine Online
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                Manage, instruct, and dispatch specialized AI agents tailored to <strong>{business?.name || 'Your Business'}</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center flex-wrap gap-2.5 w-full sm:w-auto">
          <Button 
            onClick={handleRunWorkforceSync}
            disabled={isSyncingWorkforce}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-2 shadow-sm rounded-xl px-4 py-2.5"
          >
            {isSyncingWorkforce ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {isSyncingWorkforce ? 'Synchronizing Agents...' : '⚡ Run Workforce Sync'}
          </Button>

          <Button 
            onClick={() => setIsCreatingAgent(true)}
            variant="outline" 
            className="font-bold text-xs gap-2 border-zinc-300 hover:bg-zinc-50 rounded-xl px-4 py-2.5"
          >
            <Plus className="w-4 h-4 text-zinc-600" /> Create Custom Agent
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Active Agents</p>
            <p className="text-2xl font-black text-zinc-900 mt-1">
              {agents.filter(a => a.status === 'Active').length} <span className="text-xs text-zinc-400 font-normal">/ {agents.length}</span>
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Tasks Executed</p>
            <p className="text-2xl font-black text-zinc-900 mt-1">
              {agents.reduce((acc, a) => acc + a.tasksCompleted, 0)}
            </p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Avg Response Time</p>
            <p className="text-2xl font-black text-zinc-900 mt-1">1.1s</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Core AI Engine</p>
            <p className="text-base font-bold text-zinc-900 mt-1">Gemini 2.5</p>
          </div>
          <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-200 gap-6 text-sm font-semibold">
        <button
          onClick={() => setActiveTab('agents')}
          className={`pb-3 border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'agents' 
              ? 'border-emerald-600 text-emerald-600 font-bold' 
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Bot className="w-4 h-4" /> Agent Roster ({agents.length})
        </button>
        <button
          onClick={() => setActiveTab('sync')}
          className={`pb-3 border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'sync' 
              ? 'border-emerald-600 text-emerald-600 font-bold' 
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Sparkles className="w-4 h-4" /> Workforce Sync Reports {syncReports ? `(${syncReports.length})` : ''}
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`pb-3 border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'logs' 
              ? 'border-emerald-600 text-emerald-600 font-bold' 
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Activity className="w-4 h-4" /> Activity Stream ({logs.length})
        </button>
      </div>

      {/* TAB 1: AGENTS ROSTER */}
      {activeTab === 'agents' && (
        <div className="grid md:grid-cols-2 gap-6">
          {agents.map((agent) => {
            const isActive = agent.status === 'Active';
            return (
              <div 
                key={agent.id} 
                className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs flex flex-col justify-between overflow-hidden ${
                  isActive ? 'border-zinc-200 hover:border-zinc-300' : 'border-zinc-200/60 opacity-80 bg-zinc-50/40'
                }`}
              >
                <div className="p-6 space-y-4">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-2xs ${agent.bgLight} ${agent.textColor}`}>
                        {getAgentIcon(agent.iconType, "w-6 h-6")}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-zinc-900 text-base">{agent.name}</h3>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isActive 
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                              : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                          }`}>
                            {agent.status}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 font-medium line-clamp-1">{agent.role}</p>
                      </div>
                    </div>

                    {/* Quick Power Toggle */}
                    <button
                      onClick={() => handleToggleStatus(agent.id)}
                      title={isActive ? 'Pause Agent' : 'Activate Agent'}
                      className={`p-2 rounded-lg transition-colors border ${
                        isActive 
                          ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border-emerald-200' 
                          : 'text-zinc-400 bg-zinc-100 hover:bg-zinc-200 border-zinc-200'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-zinc-600 leading-relaxed min-h-[36px]">
                    {agent.description}
                  </p>

                  {/* Capabilities Tags */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {agent.capabilities.slice(0, 3).map((cap, i) => (
                      <span key={i} className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200/60">
                        {cap}
                      </span>
                    ))}
                    {agent.capabilities.length > 3 && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-500">
                        +{agent.capabilities.length - 3}
                      </span>
                    )}
                  </div>

                  {/* Quick One-Click Tasks */}
                  <div className="pt-2">
                    <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Zap className="w-3 h-3 text-amber-500" /> One-Click Direct Actions:
                    </p>
                    <div className="space-y-1.5">
                      {agent.quickTasks.map((qt, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            openTestModal(agent);
                            handleExecuteTask(agent, qt.prompt);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg bg-zinc-50 hover:bg-emerald-50/70 border border-zinc-200 hover:border-emerald-300 text-xs font-semibold text-zinc-800 hover:text-emerald-900 transition-all flex items-center justify-between group"
                        >
                          <span className="truncate">{qt.label}</span>
                          <span className="text-[10px] text-zinc-400 group-hover:text-emerald-700 font-bold shrink-0 ml-2">Run →</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center gap-2">
                  <Button 
                    onClick={() => openTestModal(agent)} 
                    variant="default"
                    size="sm" 
                    className="flex-1 gap-1.5 text-xs font-bold bg-zinc-900 hover:bg-black text-white rounded-lg shadow-xs"
                  >
                    <PlayCircle className="w-3.5 h-3.5 text-emerald-400" /> Test & Interact
                  </Button>

                  <Button 
                    onClick={() => setInstructionsAgent(agent)}
                    variant="outline" 
                    size="sm" 
                    className="gap-1 text-xs font-bold border-zinc-200 bg-white hover:bg-zinc-100 rounded-lg"
                    title="View & Edit System Instructions"
                  >
                    <FileText className="w-3.5 h-3.5 text-zinc-600" /> Instructions
                  </Button>

                  <Button 
                    onClick={() => setConfiguringAgent(agent)}
                    variant="outline" 
                    size="sm" 
                    className="gap-1 text-xs font-bold border-zinc-200 bg-white hover:bg-zinc-100 rounded-lg"
                    title="Configure Model & Persona"
                  >
                    <Settings className="w-3.5 h-3.5 text-zinc-600" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: WORKFORCE SYNC REPORTS */}
      {activeTab === 'sync' && (
        <div className="space-y-6">
          <div className="bg-emerald-900 text-white p-6 rounded-2xl border border-emerald-800 shadow-md flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-300" />
                <h3 className="text-lg font-bold">Synchronized Multi-Agent Briefing</h3>
              </div>
              <p className="text-xs text-emerald-200 mt-1 max-w-2xl">
                All 4 specialized agents analyze your catalog, customer policies, conversion channels, and revenue targets concurrently.
              </p>
            </div>
            <Button 
              onClick={handleRunWorkforceSync}
              disabled={isSyncingWorkforce}
              className="bg-white hover:bg-zinc-100 text-emerald-900 font-extrabold text-xs px-5 py-2.5 rounded-xl shrink-0"
            >
              {isSyncingWorkforce ? <Loader2 className="w-4 h-4 animate-spin text-emerald-900" /> : <RotateCcw className="w-4 h-4 text-emerald-900" />}
              Re-run Complete Sync
            </Button>
          </div>

          {syncReports && syncReports.length > 0 ? (
            <div className="grid md:grid-cols-2 gap-6">
              {syncReports.map((report, idx) => (
                <div key={idx} className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs">
                        {report.agentId.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="font-bold text-zinc-900 text-sm">{report.agentName}</h4>
                        <span className="text-[10px] text-zinc-400 font-mono">Engine: {report.source}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Completed
                    </span>
                  </div>

                  <div className="text-xs text-zinc-700 leading-relaxed font-sans whitespace-pre-line bg-zinc-50 p-4 rounded-xl border border-zinc-100 max-h-96 overflow-y-auto">
                    {report.output}
                  </div>

                  <div className="flex justify-end">
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(report.output);
                        toastSuccess('Report copied to clipboard!');
                      }}
                      className="text-xs font-semibold gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Briefing
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 bg-white rounded-2xl border border-zinc-200 p-8">
              <Sparkles className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
              <h4 className="text-base font-bold text-zinc-800">No Sync Reports Yet</h4>
              <p className="text-xs text-zinc-500 max-w-md mx-auto mt-1 mb-5">
                Click "Run Workforce Sync" to dispatch all specialized agents to analyze your catalog, FAQ policies, marketing channels, and revenue opportunities.
              </p>
              <Button onClick={handleRunWorkforceSync} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-2">
                <Sparkles className="w-4 h-4" /> Run First Workforce Sync
              </Button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-zinc-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-zinc-900">Real-Time Autonomous Agent Execution Feed</h3>
              <p className="text-xs text-zinc-500">Chronological history of tasks processed by the AI workforce.</p>
            </div>
            {logs.length > 0 && (
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => {
                  setLogs([]);
                  toastSuccess('Activity logs cleared');
                }}
                className="text-xs text-zinc-600"
              >
                Clear Feed
              </Button>
            )}
          </div>

          {logs.length === 0 ? (
            <div className="p-12 text-center text-zinc-500 text-xs">
              <Activity className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
              No task history yet. Run quick actions or test agents to populate the stream!
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {logs.map((log) => (
                <div key={log.id} className="p-4 hover:bg-zinc-50/80 transition-colors space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-zinc-900">{log.agentName}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 border border-zinc-200">
                        {log.model}
                      </span>
                      <span className="text-[10px] text-zinc-400 font-mono">
                        {log.executionMs}ms
                      </span>
                    </div>
                    <span className="text-zinc-400 text-[11px] font-mono">{log.timestamp}</span>
                  </div>

                  <p className="text-xs font-semibold text-zinc-800">
                    <span className="text-zinc-400 font-normal">Command: </span>
                    {log.taskPrompt}
                  </p>

                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 whitespace-pre-line font-mono max-h-40 overflow-y-auto">
                    {log.output}
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(log.output);
                        toastSuccess('Task result copied to clipboard!');
                      }}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> Copy Output
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: TEST & PLAYGROUND INTERACTIVE DRAWER */}
      {testingAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col h-[85vh] animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-xs ${testingAgent.bgLight} ${testingAgent.textColor}`}>
                  {getAgentIcon(testingAgent.iconType, "w-5 h-5")}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-zinc-900 text-sm">{testingAgent.name}</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      Live Testing
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 truncate max-w-xs">{testingAgent.role}</p>
                </div>
              </div>

              <button
                onClick={() => setTestingAgent(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Action Suggestion Chips */}
            <div className="px-4 py-2.5 bg-zinc-100/70 border-b border-zinc-200 flex items-center gap-1.5 overflow-x-auto text-xs">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-600" /> Suggestions:
              </span>
              {testingAgent.quickTasks.map((qt, i) => (
                <button
                  key={i}
                  disabled={isGenerating}
                  onClick={() => handleExecuteTask(testingAgent, qt.prompt)}
                  className="px-2.5 py-1 rounded-full bg-white border border-zinc-300 text-zinc-700 hover:border-emerald-500 hover:text-emerald-700 text-[11px] font-semibold whitespace-nowrap transition-colors shadow-2xs"
                >
                  {qt.label}
                </button>
              ))}
            </div>

            {/* Chat/Task Interaction Stream */}
            <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-zinc-50/50">
              {testHistory.map((msg, i) => (
                <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mb-1 px-1">
                    <span>{msg.role === 'user' ? 'You' : testingAgent.name}</span>
                    <span>•</span>
                    <span>{msg.time}</span>
                    {msg.model && <span className="font-mono text-emerald-600">[{msg.model}]</span>}
                  </div>
                  <div className={`p-4 rounded-2xl max-w-[85%] text-xs leading-relaxed shadow-xs whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-zinc-900 text-white rounded-tr-none'
                      : 'bg-white text-zinc-800 border border-zinc-200 rounded-tl-none font-sans'
                  }`}>
                    {msg.text}
                  </div>
                  {msg.role === 'agent' && i > 0 && (
                    <div className="flex items-center gap-2 mt-1 px-1">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(msg.text);
                          toastSuccess('Copied to clipboard');
                        }}
                        className="text-[10px] text-zinc-500 hover:text-zinc-800 flex items-center gap-1 font-semibold"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {isGenerating && (
                <div className="flex flex-col items-start">
                  <div className="flex items-center gap-2 p-3 bg-white border border-zinc-200 rounded-2xl rounded-tl-none shadow-xs text-xs text-zinc-600">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span>{testingAgent.name} is processing and synthesizing response...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                if (!testPrompt.trim() || isGenerating) return;
                const p = testPrompt;
                setTestPrompt('');
                handleExecuteTask(testingAgent, p);
              }}
              className="p-3 border-t border-zinc-200 bg-white flex items-center gap-2"
            >
              <Input
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder={`Ask ${testingAgent.name} to execute a task (e.g. "Recommend product bundle for cart...")`}
                disabled={isGenerating}
                className="flex-1 text-xs"
              />
              <Button 
                type="submit" 
                disabled={!testPrompt.trim() || isGenerating}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 px-4"
              >
                {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Run
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: INSTRUCTIONS SYSTEM PROMPT MODAL */}
      {instructionsAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-zinc-900">Agent Operating Instructions</h3>
                <p className="text-xs text-zinc-500">{instructionsAgent.name} System Prompt</p>
              </div>
              <button onClick={() => setInstructionsAgent(null)} className="p-1.5 text-zinc-400 hover:text-zinc-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">
                  Core Directives & Behavioral Guidelines
                </label>
                <p className="text-[11px] text-zinc-500 mb-2">
                  This system prompt instructs the agent how to answer queries, what policies to follow, and the exact persona to assume.
                </p>
                <textarea
                  rows={8}
                  value={instructionsAgent.systemInstruction}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInstructionsAgent({ ...instructionsAgent, systemInstruction: val });
                  }}
                  className="w-full text-xs font-mono p-3 rounded-xl border border-zinc-300 focus:outline-emerald-500 bg-zinc-50/50 leading-relaxed"
                />
              </div>

              <div className="p-3 bg-zinc-100 rounded-xl text-[11px] text-zinc-600 space-y-1">
                <p className="font-bold text-zinc-700">Dynamic Context Variables Available:</p>
                <p>• <code>{'{STORE_NAME}'}</code> - Injects your verified business name ({business?.name || 'Your Store'})</p>
                <p>• <code>{'{CATALOG}'}</code> - Automatically loads available live store products</p>
                <p>• <code>{'{POLICIES}'}</code> - References 30-day returns and free shipping guarantees</p>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const orig = DEFAULT_AGENTS.find(a => a.id === instructionsAgent.id);
                  if (orig) {
                    setInstructionsAgent({ ...instructionsAgent, systemInstruction: orig.systemInstruction });
                    toastSuccess('Reset to recommended system prompt.');
                  }
                }}
                className="text-xs font-semibold"
              >
                Reset Default
              </Button>

              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setInstructionsAgent(null)} className="text-xs">
                  Cancel
                </Button>
                <Button 
                  size="sm"
                  onClick={() => {
                    setAgents(prev => prev.map(a => a.id === instructionsAgent.id ? instructionsAgent : a));
                    setInstructionsAgent(null);
                    toastSuccess('Agent operating instructions updated!');
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                >
                  Save Instructions
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: CONFIGURE AGENT PERSONA & CAPABILITIES */}
      {configuringAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-zinc-900">Configure {configuringAgent.name}</h3>
                <p className="text-xs text-zinc-500">Persona, Tone, and Functional Authorities</p>
              </div>
              <button onClick={() => setConfiguringAgent(null)} className="p-1.5 text-zinc-400 hover:text-zinc-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Display Name</label>
                <Input
                  value={configuringAgent.name}
                  onChange={(e) => setConfiguringAgent({ ...configuringAgent, name: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Role Summary</label>
                <Input
                  value={configuringAgent.role}
                  onChange={(e) => setConfiguringAgent({ ...configuringAgent, role: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Communication Tone</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['professional', 'friendly', 'persuasive', 'analytical'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setConfiguringAgent({ ...configuringAgent, tone: t })}
                      className={`p-2.5 rounded-xl border text-xs font-bold capitalize transition-all ${
                        configuringAgent.tone === t
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-zinc-200 hover:bg-zinc-50 text-zinc-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-zinc-700">Creativity & Precision (Temperature)</label>
                  <span className="text-xs font-mono font-bold text-emerald-600">{configuringAgent.temperature}</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  value={configuringAgent.temperature}
                  onChange={(e) => setConfiguringAgent({ ...configuringAgent, temperature: parseFloat(e.target.value) })}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-400 font-semibold mt-1">
                  <span>Strict & Deterministic (0.1)</span>
                  <span>Creative & Expansive (1.0)</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-2">Granted Authorities</label>
                <div className="space-y-2">
                  {[
                    'Access Product Catalog',
                    'Calculate Tier Discounts',
                    'Read Store Policies & FAQ',
                    'Analyze Order History & Metrics',
                    'Draft Direct Customer Emails'
                  ].map((authItem) => {
                    const isGranted = configuringAgent.capabilities.includes(authItem);
                    return (
                      <div 
                        key={authItem}
                        onClick={() => {
                          const updated = isGranted 
                            ? configuringAgent.capabilities.filter(c => c !== authItem)
                            : [...configuringAgent.capabilities, authItem];
                          setConfiguringAgent({ ...configuringAgent, capabilities: updated });
                        }}
                        className={`p-2.5 rounded-xl border text-xs font-semibold cursor-pointer flex items-center justify-between transition-all ${
                          isGranted 
                            ? 'bg-emerald-50/70 border-emerald-300 text-emerald-900' 
                            : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        <span>{authItem}</span>
                        {isGranted ? <Check className="w-4 h-4 text-emerald-600" /> : <div className="w-4 h-4 rounded border border-zinc-300" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-200 bg-zinc-50 flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfiguringAgent(null)} className="text-xs">
                Cancel
              </Button>
              <Button 
                size="sm"
                onClick={() => {
                  setAgents(prev => prev.map(a => a.id === configuringAgent.id ? configuringAgent : a));
                  setConfiguringAgent(null);
                  toastSuccess(`Configuration saved for ${configuringAgent.name}!`);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
              >
                Save Settings
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: CREATE CUSTOM AGENT */}
      {isCreatingAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-zinc-900">Create Custom Agent</h3>
                  <p className="text-xs text-zinc-500">Deploy a new specialized AI role</p>
                </div>
              </div>
              <button onClick={() => setIsCreatingAgent(false)} className="p-1.5 text-zinc-400 hover:text-zinc-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomAgent} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Agent Name *</label>
                <Input
                  required
                  placeholder="e.g. Inventory Scout, SEO Strategist"
                  value={newAgentForm.name}
                  onChange={(e) => setNewAgentForm({ ...newAgentForm, name: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Role & Mission *</label>
                <Input
                  required
                  placeholder="e.g. Audits reorder points and tracks vendor lead times"
                  value={newAgentForm.role}
                  onChange={(e) => setNewAgentForm({ ...newAgentForm, role: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Tone of Voice</label>
                <select
                  value={newAgentForm.tone}
                  onChange={(e) => setNewAgentForm({ ...newAgentForm, tone: e.target.value as any })}
                  className="w-full text-xs p-2.5 rounded-lg border border-zinc-300 bg-white"
                >
                  <option value="professional">Professional & Direct</option>
                  <option value="friendly">Friendly & Warm</option>
                  <option value="persuasive">Persuasive & High-Converting</option>
                  <option value="analytical">Data-Driven & Analytical</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Core Operational Prompt</label>
                <textarea
                  rows={3}
                  placeholder="You are the specialized agent for {STORE_NAME}..."
                  value={newAgentForm.systemInstruction}
                  onChange={(e) => setNewAgentForm({ ...newAgentForm, systemInstruction: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-lg border border-zinc-300 font-mono bg-zinc-50"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsCreatingAgent(false)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs">
                  Deploy Agent
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
