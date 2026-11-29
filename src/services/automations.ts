import {
  collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc,
  serverTimestamp, increment, arrayUnion
} from 'firebase/firestore';
import { db } from './firestore';
import { authFetch } from '@/lib/api';

/**
 * Automations run in the merchant's browser while they use the dashboard:
 * - "new order", "new customer" and "low stock" run when the merchant adds an order,
 *   a customer or a product;
 * - "low stock" and "high spender" can also be run on demand over all records.
 * Each run is saved in automation_runs so the merchant can see what happened.
 */

export type AutomationTrigger = 'new_order' | 'new_customer' | 'low_stock' | 'high_spender';
export type AutomationAction = 'notify_owner' | 'tag_customer' | 'ai_draft' | 'whatsapp_message';

export interface Automation {
  id: string;
  businessId: string;
  userId: string;
  name: string;
  trigger: AutomationTrigger;
  action: AutomationAction;
  // Trigger setting: minimum order total, stock threshold or spend threshold.
  threshold?: number;
  // Action setting: tag name, message template or AI instruction. Supports {name},
  // {product}, {stock}, {total}, {spent}, {store} placeholders.
  actionValue?: string;
  status: 'Active' | 'Paused';
  runs: number;
  lastRunAt?: any;
  createdAt?: any;
}

export interface AutomationRun {
  id: string;
  automationId: string;
  automationName: string;
  trigger: AutomationTrigger;
  action: AutomationAction;
  status: 'Success' | 'Failed';
  summary: string;
  output?: string;
  link?: string;
  createdAt?: any;
}

export const TRIGGER_OPTIONS: Array<{ value: AutomationTrigger; label: string; thresholdLabel?: string; canRunNow: boolean }> = [
  { value: 'new_order', label: 'New Order', thresholdLabel: 'Only when order total is at least (RM, optional)', canRunNow: false },
  { value: 'new_customer', label: 'New Customer', canRunNow: false },
  { value: 'low_stock', label: 'Low Stock', thresholdLabel: 'Stock below', canRunNow: true },
  { value: 'high_spender', label: 'High Spender', thresholdLabel: 'Customer has spent at least (RM)', canRunNow: true },
];

export const ACTION_OPTIONS: Array<{ value: AutomationAction; label: string; valueLabel: string; placeholder: string; customerOnly?: boolean }> = [
  { value: 'notify_owner', label: 'Notify Owner', valueLabel: 'Message (optional)', placeholder: 'e.g. Restock {product}, only {stock} left' },
  { value: 'tag_customer', label: 'Tag Customer', valueLabel: 'Tag', placeholder: 'e.g. VIP', customerOnly: true },
  { value: 'ai_draft', label: 'AI Draft Message', valueLabel: 'What should the AI write?', placeholder: 'e.g. A warm welcome email for {name} with a 10% code' },
  { value: 'whatsapp_message', label: 'WhatsApp Message', valueLabel: 'Message template', placeholder: 'e.g. Hi {name}, thanks for shopping at {store}!', customerOnly: true },
];

export const triggerLabel = (t: string) => TRIGGER_OPTIONS.find(o => o.value === t)?.label || t;
export const actionLabel = (a: string) => ACTION_OPTIONS.find(o => o.value === a)?.label || a;

export const STARTER_AUTOMATIONS: Array<Pick<Automation, 'name' | 'trigger' | 'action' | 'threshold' | 'actionValue'>> = [
  { name: 'New Customer Welcome', trigger: 'new_customer', action: 'ai_draft', actionValue: 'A short, warm welcome email for {name} from {store}' },
  { name: 'Low Inventory Alert', trigger: 'low_stock', action: 'notify_owner', threshold: 5, actionValue: 'Restock {product}: only {stock} left' },
  { name: 'VIP Customer Tagging', trigger: 'high_spender', action: 'tag_customer', threshold: 500, actionValue: 'VIP' },
];

export interface AutomationEvent {
  businessId: string;
  userId: string;
  storeName?: string;
  storeWhatsapp?: string;
  customer?: { id?: string; name?: string; email?: string; phone?: string; spent?: number };
  product?: { id?: string; name?: string; stock?: number };
  order?: { id?: string; customer?: string; total?: number; items?: string };
}

export async function fetchAutomations(businessId: string, userId: string): Promise<Automation[]> {
  const q = query(collection(db, 'automations'), where('businessId', '==', businessId), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() } as Automation))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function fetchAutomationRuns(businessId: string, userId: string): Promise<AutomationRun[]> {
  const q = query(collection(db, 'automation_runs'), where('businessId', '==', businessId), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() } as AutomationRun))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
    .slice(0, 50);
}

export async function createAutomation(
  businessId: string,
  userId: string,
  data: Pick<Automation, 'name' | 'trigger' | 'action' | 'threshold' | 'actionValue'>
): Promise<string> {
  const payload: Record<string, any> = {
    businessId,
    userId,
    name: data.name.trim().slice(0, 120),
    trigger: data.trigger,
    action: data.action,
    actionValue: (data.actionValue || '').slice(0, 1000),
    status: 'Active',
    runs: 0,
    createdAt: serverTimestamp()
  };
  if (typeof data.threshold === 'number' && !isNaN(data.threshold)) payload.threshold = data.threshold;
  const ref = await addDoc(collection(db, 'automations'), payload);
  return ref.id;
}

export async function setAutomationStatus(id: string, status: 'Active' | 'Paused'): Promise<void> {
  await updateDoc(doc(db, 'automations', id), { status });
}

export async function deleteAutomation(id: string): Promise<void> {
  await deleteDoc(doc(db, 'automations', id));
}

function fill(template: string, event: AutomationEvent): string {
  const values: Record<string, string> = {
    name: event.customer?.name || event.order?.customer || 'there',
    product: event.product?.name || '',
    stock: event.product?.stock !== undefined ? String(event.product.stock) : '',
    total: event.order?.total !== undefined ? `RM ${Number(event.order.total).toFixed(2)}` : '',
    spent: event.customer?.spent !== undefined ? `RM ${Number(event.customer.spent).toFixed(2)}` : '',
    store: event.storeName || 'our store',
  };
  return template.replace(/\{(name|product|stock|total|spent|store)\}/g, (_, key) => values[key]);
}

function describeSubject(event: AutomationEvent): string {
  if (event.order) return `order from ${event.order.customer || 'a customer'} (RM ${Number(event.order.total || 0).toFixed(2)})`;
  if (event.product) return `${event.product.name || 'a product'} (stock ${event.product.stock ?? 0})`;
  if (event.customer) return event.customer.name || event.customer.email || 'a customer';
  return 'event';
}

/** Whether an automation's condition holds for this event. */
export function matchesCondition(automation: Automation, event: AutomationEvent): boolean {
  const threshold = automation.threshold;
  switch (automation.trigger) {
    case 'new_order':
      return !!event.order && (typeof threshold !== 'number' || Number(event.order.total || 0) >= threshold);
    case 'new_customer':
      return !!event.customer;
    case 'low_stock':
      return !!event.product && Number(event.product.stock ?? 0) < (typeof threshold === 'number' ? threshold : 5);
    case 'high_spender':
      return !!event.customer && Number(event.customer.spent || 0) >= (typeof threshold === 'number' ? threshold : 500);
    default:
      return false;
  }
}

async function performAction(automation: Automation, event: AutomationEvent): Promise<Omit<AutomationRun, 'id' | 'automationId' | 'automationName' | 'trigger' | 'action' | 'createdAt'>> {
  const subject = describeSubject(event);
  const template = automation.actionValue || '';

  switch (automation.action) {
    case 'notify_owner': {
      const message = template ? fill(template, event) : `${triggerLabel(automation.trigger)}: ${subject}`;
      return { status: 'Success', summary: message };
    }
    case 'tag_customer': {
      const tag = (template || 'VIP').trim().slice(0, 40);
      if (!event.customer?.id) {
        return { status: 'Failed', summary: `Could not tag ${subject}: this trigger has no customer record.` };
      }
      await updateDoc(doc(db, 'customers', event.customer.id), { tags: arrayUnion(tag) });
      return { status: 'Success', summary: `Tagged ${subject} as "${tag}".` };
    }
    case 'ai_draft': {
      const instruction = fill(template || 'A short, friendly message for {name} from {store}', event);
      const res = await authFetch('/api/ai/agent-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: 'marketing',
          agentName: 'Automation Writer',
          taskPrompt: `Write this, ready to send, with no extra commentary: ${instruction}`,
          context: { businessName: event.storeName || 'our store' },
          temperature: 0.7
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.text) {
        return { status: 'Failed', summary: `AI draft for ${subject} failed: ${data.error || 'no response'}` };
      }
      return { status: 'Success', summary: `Drafted a message for ${subject}.`, output: data.text };
    }
    case 'whatsapp_message': {
      const phone = (event.customer?.phone || '').replace(/[^0-9]/g, '');
      if (!phone) {
        return { status: 'Failed', summary: `No phone number for ${subject}, so no WhatsApp message was prepared.` };
      }
      const message = fill(template || 'Hi {name}, thank you for shopping at {store}!', event);
      return {
        status: 'Success',
        summary: `WhatsApp message ready for ${subject}.`,
        output: message,
        link: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      };
    }
    default:
      return { status: 'Failed', summary: 'Unknown action.' };
  }
}

async function runOne(automation: Automation, event: AutomationEvent): Promise<AutomationRun> {
  let result: Awaited<ReturnType<typeof performAction>>;
  try {
    result = await performAction(automation, event);
  } catch (err: any) {
    result = { status: 'Failed', summary: `Error: ${err?.message || err}` };
  }
  const record: Record<string, any> = {
    businessId: event.businessId,
    userId: event.userId,
    automationId: automation.id,
    automationName: automation.name,
    trigger: automation.trigger,
    action: automation.action,
    status: result.status,
    summary: result.summary.slice(0, 500),
    createdAt: serverTimestamp()
  };
  if (result.output) record.output = result.output.slice(0, 10000);
  if (result.link) record.link = result.link.slice(0, 2000);

  const ref = await addDoc(collection(db, 'automation_runs'), record);
  await updateDoc(doc(db, 'automations', automation.id), { runs: increment(1), lastRunAt: serverTimestamp() });
  return { id: ref.id, ...record } as AutomationRun;
}

/**
 * Runs every active automation for this trigger whose condition matches.
 * Never throws, so it can't break the action that triggered it.
 */
export async function runAutomationsFor(trigger: AutomationTrigger, event: AutomationEvent): Promise<AutomationRun[]> {
  try {
    const automations = (await fetchAutomations(event.businessId, event.userId))
      .filter(a => a.status === 'Active' && a.trigger === trigger && matchesCondition(a, event));
    const runs: AutomationRun[] = [];
    for (const automation of automations) {
      runs.push(await runOne(automation, event));
    }
    return runs;
  } catch (err) {
    console.warn(`Automations for "${trigger}" could not run:`, err);
    return [];
  }
}

/**
 * "Run now" for scan-style triggers: checks every product (low stock) or customer
 * (high spender) and runs the automation for each match.
 */
export async function runAutomationNow(automation: Automation, base: Pick<AutomationEvent, 'businessId' | 'userId' | 'storeName'>): Promise<AutomationRun[]> {
  const runs: AutomationRun[] = [];
  if (automation.trigger === 'low_stock') {
    const snap = await getDocs(query(collection(db, 'products'), where('userId', '==', base.userId)));
    for (const d of snap.docs) {
      const p = d.data();
      if (p.businessId && p.businessId !== base.businessId) continue;
      const event: AutomationEvent = { ...base, product: { id: d.id, name: p.name, stock: Number(p.stock ?? 0) } };
      if (matchesCondition(automation, event)) runs.push(await runOne(automation, event));
    }
  } else if (automation.trigger === 'high_spender') {
    const snap = await getDocs(query(collection(db, 'customers'), where('userId', '==', base.userId)));
    for (const d of snap.docs) {
      const c = d.data();
      if (c.businessId && c.businessId !== base.businessId) continue;
      const tag = (automation.actionValue || 'VIP').trim();
      // Don't tag the same customer again on every run.
      if (automation.action === 'tag_customer' && Array.isArray(c.tags) && c.tags.includes(tag)) continue;
      const event: AutomationEvent = {
        ...base,
        customer: { id: d.id, name: c.name, email: c.email, phone: c.phone, spent: Number(c.spent ?? c.totalSpent ?? 0) }
      };
      if (matchesCondition(automation, event)) runs.push(await runOne(automation, event));
    }
  }
  return runs;
}
