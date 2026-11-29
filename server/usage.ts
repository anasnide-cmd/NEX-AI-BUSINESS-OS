import { FieldValue } from 'firebase-admin/firestore';
import { getServerDb } from './firebaseAdmin';
import { limitsFor, PlanKey, PLAN_LIMITS } from '../src/constants/planLimits';

/**
 * Daily AI request limits per account, based on the business's plan. Counts are kept in
 * ai_usage/{uid}_{YYYY-MM-DD} when the server can reach Firestore, otherwise in memory
 * (per server instance, still enough to stop runaway use).
 */
const memoryCounts = new Map<string, number>();

function todayKey(uid: string) {
  return `${uid}_${new Date().toISOString().slice(0, 10)}`;
}

// Without server access to Firestore the plan can't be looked up, so a middle limit applies
// and plan-only features aren't blocked. Set FIREBASE_SERVICE_ACCOUNT_KEY for exact limits.
const UNKNOWN_PLAN: PlanKey = 'starter';

export async function planForUser(uid: string): Promise<{ key: PlanKey; businessId: string | null; known: boolean }> {
  const db = getServerDb();
  if (!db) return { key: UNKNOWN_PLAN, businessId: null, known: false };
  const snap = await db.collection('businesses').where('userId', '==', uid).limit(1).get();
  if (snap.empty) return { key: 'free', businessId: null, known: true };
  return { key: limitsFor(snap.docs[0].data().subscription).key, businessId: snap.docs[0].id, known: true };
}

/**
 * Records `cost` AI requests for this user. Returns ok=false (and records nothing) when the
 * plan's daily limit would be passed.
 */
export async function useAiQuota(uid: string, cost = 1): Promise<{ ok: boolean; used: number; limit: number | null; plan: PlanKey }> {
  let plan: PlanKey = 'free';
  try {
    plan = (await planForUser(uid)).key;
  } catch (err) {
    console.warn('Could not look up plan for AI limits, using free limits:', err);
  }
  const limit = PLAN_LIMITS[plan].aiRequestsPerDay;
  const key = todayKey(uid);
  const db = getServerDb();

  if (!db) {
    const used = memoryCounts.get(key) || 0;
    if (limit !== null && used + cost > limit) return { ok: false, used, limit, plan };
    if (memoryCounts.size > 20000) memoryCounts.clear();
    memoryCounts.set(key, used + cost);
    return { ok: true, used: used + cost, limit, plan };
  }

  const ref = db.collection('ai_usage').doc(key);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = Number(snap.data()?.count || 0);
    if (limit !== null && used + cost > limit) return { ok: false, used, limit, plan };
    tx.set(ref, { uid, date: key.slice(-10), count: FieldValue.increment(cost), updatedAt: new Date().toISOString() }, { merge: true });
    return { ok: true, used: used + cost, limit, plan };
  });
}

function monthKey(businessId: string) {
  return `${businessId}_${new Date().toISOString().slice(0, 7)}`;
}

/** Paid online storefront orders this calendar month, from order_counters/{businessId}_{YYYY-MM}. */
export async function storefrontOrdersThisMonth(businessId: string): Promise<number> {
  const db = getServerDb();
  if (!db) return 0;
  const snap = await db.collection('order_counters').doc(monthKey(businessId)).get();
  return Number(snap.data()?.count || 0);
}

/** Called once per order when it is paid. */
export async function countStorefrontOrder(businessId: string): Promise<void> {
  const db = getServerDb();
  if (!db || !businessId) return;
  await db.collection('order_counters').doc(monthKey(businessId)).set({
    businessId,
    month: new Date().toISOString().slice(0, 7),
    count: FieldValue.increment(1),
    updatedAt: new Date().toISOString()
  }, { merge: true });
}
