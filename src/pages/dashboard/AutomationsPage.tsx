import React, { useEffect, useState } from 'react';
import { Workflow, Plus, Play, Pause, Trash2, X, Zap, Loader2, ExternalLink, Copy, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  Automation,
  AutomationRun,
  AutomationTrigger,
  AutomationAction,
  TRIGGER_OPTIONS,
  ACTION_OPTIONS,
  STARTER_AUTOMATIONS,
  triggerLabel,
  actionLabel,
  fetchAutomations,
  fetchAutomationRuns,
  createAutomation,
  setAutomationStatus,
  deleteAutomation,
  runAutomationNow
} from '@/services/automations';

const selectClass = 'flex h-10 w-full rounded-md border border-zinc-200 bg-white text-zinc-900 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950';

const emptyForm = { name: '', trigger: 'new_customer' as AutomationTrigger, action: 'notify_owner' as AutomationAction, threshold: '', actionValue: '' };

function formatTime(value: any): string {
  const date = value?.toDate?.() ?? (value ? new Date(value) : null);
  return date && !isNaN(date.getTime())
    ? date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Just now';
}

export default function AutomationsPage() {
  const { user, business } = useAuth();
  const { toastSuccess, toastError, toastWarning, confirm } = useToast();
  const [workflows, setWorkflows] = useState<Automation[]>([]);
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [addingStarters, setAddingStarters] = useState(false);

  const loadData = async () => {
    if (!business?.id || !user) {
      setLoading(false);
      return;
    }
    try {
      const [wf, rn] = await Promise.all([
        fetchAutomations(business.id, user.uid),
        fetchAutomationRuns(business.id, user.uid)
      ]);
      setWorkflows(wf);
      setRuns(rn);
    } catch (err) {
      console.error('Error loading automations:', err);
      toastError('Could not load automations', 'Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [business?.id, user]);

  const triggerInfo = TRIGGER_OPTIONS.find(t => t.value === form.trigger)!;
  const actionInfo = ACTION_OPTIONS.find(a => a.value === form.action)!;
  // Tagging and WhatsApp need a customer, so they only fit customer-based triggers.
  const availableActions = ACTION_OPTIONS.filter(a => !a.customerOnly || form.trigger === 'new_customer' || form.trigger === 'high_spender');

  const handleTriggerChange = (trigger: AutomationTrigger) => {
    const stillValid = ACTION_OPTIONS.find(a => a.value === form.action && (!a.customerOnly || trigger === 'new_customer' || trigger === 'high_spender'));
    setForm({ ...form, trigger, action: stillValid ? form.action : 'notify_owner' });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id || !user) return;
    if (form.action === 'tag_customer' && !form.actionValue.trim()) {
      toastError('Missing tag', 'Enter the tag to add, for example VIP.');
      return;
    }
    setSaving(true);
    try {
      await createAutomation(business.id, user.uid, {
        name: form.name,
        trigger: form.trigger,
        action: form.action,
        threshold: form.threshold === '' ? undefined : Number(form.threshold),
        actionValue: form.actionValue
      });
      toastSuccess('Workflow created', 'It is active and will run automatically.');
      setIsCreating(false);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      console.error('Error creating automation:', err);
      toastError('Could not create workflow', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStarters = async () => {
    if (!business?.id || !user) return;
    setAddingStarters(true);
    try {
      for (const starter of STARTER_AUTOMATIONS) {
        await createAutomation(business.id, user.uid, starter);
      }
      toastSuccess('Starter workflows added', 'You can pause or delete any of them.');
      await loadData();
    } catch (err) {
      console.error('Error adding starter automations:', err);
      toastError('Could not add starter workflows', 'Please try again.');
    } finally {
      setAddingStarters(false);
    }
  };

  const handleToggle = async (wf: Automation) => {
    const next = wf.status === 'Active' ? 'Paused' : 'Active';
    try {
      await setAutomationStatus(wf.id, next);
      setWorkflows(prev => prev.map(w => (w.id === wf.id ? { ...w, status: next } : w)));
    } catch (err) {
      console.error('Error updating automation:', err);
      toastError('Could not update workflow', 'Please try again.');
    }
  };

  const handleDelete = (wf: Automation) => {
    confirm({
      title: 'Delete workflow?',
      description: `"${wf.name}" will stop running. Its past run history is kept.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteAutomation(wf.id);
          setWorkflows(prev => prev.filter(w => w.id !== wf.id));
          toastSuccess('Workflow deleted');
        } catch (err) {
          console.error('Error deleting automation:', err);
          toastError('Could not delete workflow', 'Please try again.');
        }
      }
    });
  };

  const handleRunNow = async (wf: Automation) => {
    if (!business?.id || !user) return;
    setRunningId(wf.id);
    try {
      const newRuns = await runAutomationNow(wf, { businessId: business.id, userId: user.uid, storeName: business.name });
      if (newRuns.length === 0) {
        toastWarning('Nothing matched', wf.trigger === 'low_stock' ? 'No products are below the stock threshold.' : 'No customers match the spend threshold.');
      } else {
        toastSuccess('Workflow ran', `${newRuns.length} ${newRuns.length === 1 ? 'match' : 'matches'} handled.`);
      }
      await loadData();
    } catch (err) {
      console.error('Error running automation:', err);
      toastError('Workflow failed', 'Please try again.');
    } finally {
      setRunningId(null);
    }
  };

  const filteredWorkflows = workflows.filter(w =>
    w.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    triggerLabel(w.trigger).toLowerCase().includes(searchTerm.toLowerCase()) ||
    actionLabel(w.action).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const triggerText = (wf: Automation) => {
    if (wf.trigger === 'low_stock') return `Stock < ${wf.threshold ?? 5}`;
    if (wf.trigger === 'high_spender') return `Spent ≥ RM ${wf.threshold ?? 500}`;
    if (wf.trigger === 'new_order' && typeof wf.threshold === 'number') return `New Order ≥ RM ${wf.threshold}`;
    return triggerLabel(wf.trigger);
  };

  const actionText = (wf: Automation) =>
    wf.action === 'tag_customer' && wf.actionValue ? `Add Tag "${wf.actionValue}"` : actionLabel(wf.action);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Automations</h1>
          <p className="text-sm text-zinc-500 mt-1">Build workflows to automate your business operations.</p>
        </div>
        <Button className="gap-2" onClick={() => setIsCreating(true)}>
          <Plus className="w-4 h-4" /> Create Workflow
        </Button>
      </div>

      {isCreating && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-xl shadow-lg w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100">
              <h2 className="font-semibold text-zinc-900">Create Workflow</h2>
              <button aria-label="Close" onClick={() => setIsCreating(false)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Workflow Name *</label>
                <Input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Low Inventory Alert" />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">When</label>
                <select className={selectClass} value={form.trigger} onChange={e => handleTriggerChange(e.target.value as AutomationTrigger)}>
                  {TRIGGER_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              {triggerInfo.thresholdLabel && (
                <div>
                  <label className="block text-sm font-medium text-zinc-700 mb-1">{triggerInfo.thresholdLabel}</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    required={form.trigger !== 'new_order'}
                    value={form.threshold}
                    onChange={e => setForm({ ...form, threshold: e.target.value })}
                    placeholder={form.trigger === 'low_stock' ? '5' : form.trigger === 'high_spender' ? '500' : 'Any amount'}
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Then</label>
                <select className={selectClass} value={form.action} onChange={e => setForm({ ...form, action: e.target.value as AutomationAction })}>
                  {availableActions.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">{actionInfo.valueLabel}</label>
                <Input value={form.actionValue} onChange={e => setForm({ ...form, actionValue: e.target.value })} placeholder={actionInfo.placeholder} />
                <p className="text-xs text-zinc-400 mt-1">You can use {'{name}'}, {'{product}'}, {'{stock}'}, {'{total}'}, {'{spent}'} and {'{store}'}.</p>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsCreating(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create Workflow'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50">
          <div className="relative w-full sm:w-72">
            <Input className="bg-white" placeholder="Search automations..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-zinc-500 uppercase bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="px-6 py-4 font-medium">Workflow Name</th>
                <th className="px-6 py-4 font-medium">Trigger → Action</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Total Runs</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-10 text-center text-zinc-500">Loading workflows...</td></tr>
              ) : filteredWorkflows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-zinc-500">
                    {workflows.length === 0 ? (
                      <div className="space-y-3">
                        <p>No workflows yet. Start with our recommended set, or create your own.</p>
                        <Button variant="outline" className="gap-2" disabled={addingStarters} onClick={handleAddStarters}>
                          {addingStarters ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                          Add starter workflows
                        </Button>
                      </div>
                    ) : 'No workflows match your search.'}
                  </td>
                </tr>
              ) : filteredWorkflows.map((workflow) => {
                const canRunNow = TRIGGER_OPTIONS.find(t => t.value === workflow.trigger)?.canRunNow;
                return (
                  <tr key={workflow.id} className="bg-white hover:bg-zinc-50 transition-colors">
                    <td className="px-6 py-4 font-medium text-zinc-900 flex items-center gap-3">
                      <Workflow className="w-4 h-4 text-zinc-400" />
                      {workflow.name}
                    </td>
                    <td className="px-6 py-4 text-zinc-600">
                      <span className="bg-zinc-100 px-2 py-1 rounded text-xs">{triggerText(workflow)}</span>
                      <span className="mx-2 text-zinc-300">→</span>
                      <span className="bg-blue-50 text-blue-700 px-2 py-1 rounded text-xs">{actionText(workflow)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleToggle(workflow)}
                        title={workflow.status === 'Active' ? 'Pause' : 'Activate'}
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                          ${workflow.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-700'}`}
                      >
                        {workflow.status === 'Active' ? <Play className="w-3 h-3 mr-1" /> : <Pause className="w-3 h-3 mr-1" />}
                        {workflow.status}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-zinc-500">{workflow.runs || 0}</td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {canRunNow && (
                        <button aria-label="Run now"
                          title="Run now"
                          disabled={runningId === workflow.id || workflow.status !== 'Active'}
                          className="text-zinc-400 hover:text-zinc-900 mr-3 disabled:opacity-40"
                          onClick={() => handleRunNow(workflow)}
                        >
                          {runningId === workflow.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                        </button>
                      )}
                      <button aria-label="Delete" title="Delete" className="text-zinc-400 hover:text-red-600" onClick={() => handleDelete(workflow)}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 bg-zinc-50/50">
          <h2 className="font-semibold text-zinc-900">Recent Runs</h2>
          <p className="text-xs text-zinc-500 mt-0.5">Workflows run when you add orders, customers or products, or when you press Run now.</p>
        </div>
        {runs.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-zinc-500">No runs yet.</p>
        ) : (
          <ul className="divide-y divide-zinc-200">
            {runs.map(run => (
              <li key={run.id} className="px-6 py-4 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="font-medium text-zinc-900">{run.automationName}</span>
                    <span className={`ml-2 inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${run.status === 'Success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                      {run.status}
                    </span>
                    <p className="text-zinc-600 mt-1">{run.summary}</p>
                  </div>
                  <span className="text-xs text-zinc-400 whitespace-nowrap">{formatTime(run.createdAt)}</span>
                </div>
                {run.output && (
                  <div className="mt-2 rounded-md bg-zinc-50 border border-zinc-200 p-3 text-xs text-zinc-700 whitespace-pre-wrap">
                    {run.output}
                  </div>
                )}
                {(run.output || run.link) && (
                  <div className="mt-2 flex gap-3">
                    {run.output && (
                      <button
                        className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-900"
                        onClick={() => { navigator.clipboard?.writeText(run.output || ''); toastSuccess('Copied'); }}
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    )}
                    {run.link && (
                      <a href={run.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-900">
                        <ExternalLink className="w-3 h-3" /> Send on WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
