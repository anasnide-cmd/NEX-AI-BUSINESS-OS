import { SUBSCRIPTION_PLANS } from './plans';

/**
 * What each plan allows, used by both the dashboard and the server.
 * Accounts without an active paid plan are on the free plan.
 * Change the numbers here to adjust limits; null means unlimited.
 */
export type PlanKey = 'free' | 'starter' | 'growth' | 'enterprise';

export interface PlanLimits {
  name: string;
  products: number | null;
  monthlyOrders: number | null;
  agents: number | null;
  aiRequestsPerDay: number | null;
}

export const PLAN_LIMITS: Record<PlanKey, PlanLimits> = {
  free: { name: 'Free', products: 10, monthlyOrders: 30, agents: 1, aiRequestsPerDay: 15 },
  starter: { name: 'Starter Plan', products: 50, monthlyOrders: 500, agents: 1, aiRequestsPerDay: 100 },
  growth: { name: 'Growth Pro', products: null, monthlyOrders: null, agents: 4, aiRequestsPerDay: 500 },
  enterprise: { name: 'Enterprise Scale', products: null, monthlyOrders: null, agents: null, aiRequestsPerDay: 2000 }
};

/**
 * The plan a business is on right now. A cancelled plan keeps working until the end of
 * the period already paid for; anything else that isn't active falls back to free.
 */
export function effectivePlan(subscription: any, now: number = Date.now()): PlanKey {
  const planId = subscription?.planId;
  if (!planId || !SUBSCRIPTION_PLANS.some(p => p.id === planId)) return 'free';
  const status = String(subscription?.status || '').toLowerCase();
  if (status === 'active') return planId as PlanKey;
  if (status === 'cancelled') {
    const until = Date.parse(subscription?.nextBillingDate || '');
    if (Number.isFinite(until) && until > now) return planId as PlanKey;
  }
  return 'free';
}

export function limitsFor(subscription: any): PlanLimits & { key: PlanKey } {
  const key = effectivePlan(subscription);
  return { key, ...PLAN_LIMITS[key] };
}

/** True when `used` has reached the limit (null = unlimited). */
export function atLimit(used: number, limit: number | null): boolean {
  return limit !== null && used >= limit;
}
