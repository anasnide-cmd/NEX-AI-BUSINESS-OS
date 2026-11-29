/**
 * Small PayPal REST helper. Real calls are made only when PAYPAL_CLIENT_ID and
 * PAYPAL_CLIENT_SECRET are set; otherwise the app runs in demo mode.
 */
export function paypalSettings() {
  const clientId = process.env.PAYPAL_CLIENT_ID || '';
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET || '';
  const mode = process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox';
  const configured = Boolean(clientId && clientSecret && clientId !== 'sb');
  // PAYPAL_API_BASE is only for pointing tests at a mock server.
  const baseUrl = process.env.PAYPAL_API_BASE || (mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
  return { clientId, clientSecret, mode, configured, baseUrl, webhookId: process.env.PAYPAL_WEBHOOK_ID || '' };
}

let cachedToken: { token: string; expiresAt: number; key: string } | null = null;

export async function getPayPalAccessToken(): Promise<{ token: string; baseUrl: string }> {
  const { clientId, clientSecret, baseUrl } = paypalSettings();
  const key = `${baseUrl}|${clientId}`;
  if (cachedToken && cachedToken.key === key && cachedToken.expiresAt > Date.now() + 60_000) {
    return { token: cachedToken.token, baseUrl };
  }
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  });
  if (!response.ok) {
    throw new Error(`PayPal authentication failed: ${response.status} ${response.statusText}`);
  }
  const data: any = await response.json();
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 300) * 1000, key };
  return { token: data.access_token, baseUrl };
}

export async function paypalRequest(method: string, path: string, body?: unknown, rawBody?: string): Promise<{ ok: boolean; status: number; data: any }> {
  const { token, baseUrl } = await getPayPalAccessToken();
  const resp = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
  });
  const text = await resp.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { ok: resp.ok, status: resp.status, data };
}

/** The real PayPal plan id for one of our plans, from PAYPAL_PLAN_<PLAN>_<CYCLE>. */
export function payPalPlanIdFor(planId: string, billingCycle: string): string {
  const key = `PAYPAL_PLAN_${planId.toUpperCase()}_${billingCycle === 'yearly' ? 'YEARLY' : 'MONTHLY'}`;
  return process.env[key] || '';
}

export function payPalPlanIdMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const plan of ['starter', 'growth', 'enterprise']) {
    for (const cycle of ['monthly', 'yearly']) {
      const id = payPalPlanIdFor(plan, cycle);
      if (id) map[`${plan}_${cycle}`] = id;
    }
  }
  return map;
}
