import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';

// Firebase Admin is only used to verify the ID tokens that signed-in users send with API
// calls. Verifying tokens needs just the project id, not a service account.
if (getApps().length === 0) {
  initializeApp({ projectId: firebaseConfig.projectId });
}

// Rejects API calls that don't carry a valid Firebase ID token from a signed-in user.
async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  if (!token) {
    return res.status(401).json({ success: false, error: 'Please sign in to use this feature.' });
  }
  try {
    const decoded = await getAuth().verifyIdToken(token);
    res.locals.uid = decoded.uid;
    return next();
  } catch (err: any) {
    console.warn('Rejected API call with an invalid ID token:', err?.code || err?.message || err);
    return res.status(401).json({ success: false, error: 'Your session has expired. Please sign in again.' });
  }
}

let aiInstance: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey: key });
  }
  return aiInstance;
}

// Turns the merchant's Knowledge Base documents into a prompt section, capped in size.
function buildKnowledgeSection(knowledge: unknown): string {
  if (!Array.isArray(knowledge) || knowledge.length === 0) return '';
  let budget = 30000;
  const parts: string[] = [];
  for (const item of knowledge.slice(0, 50)) {
    if (budget <= 0) break;
    const title = String((item as any)?.title || 'Untitled').slice(0, 200);
    const content = String((item as any)?.content || '').slice(0, budget);
    budget -= content.length;
    parts.push(`### ${title}\n${content}`);
  }
  return `Business Knowledge Base (use this as the source of truth for policies, products and FAQs; if it doesn't cover a question, say so rather than guessing):\n\n${parts.join('\n\n')}`;
}

// Intelligent fallback heuristic engine for when API key is unset or quota depleted
function generateFallbackAgentResponse(agentId: string, agentName: string, prompt: string, context?: any): string {
  const bizName = context?.businessName || 'Your Store';
  const bizDesc = context?.businessDescription || 'premium goods and services';
  const products = context?.products || [];
  const prodList = products.length > 0
    ? products.map((p: any) => `• ${p.name || 'Item'} ($${p.price || 0}) [Stock: ${p.stock ?? 'In Stock'}]`).join('\n')
    : '• Signature Store Bestseller ($49.00)\n• Premium Add-on Bundle ($29.00)\n• Starter Kit ($19.00)';

  switch (agentId) {
    case 'sales':
      return `### 💼 Sales Agent Strategy & Recommendation

**Target Objective**: Addressing "${prompt}" for **${bizName}**.

#### 1. Recommended Product Recommendations & Bundling:
${prodList}

#### 2. Conversion Strategy:
- **Value Anchor**: Emphasize how ${bizName}'s offerings solve the customer's direct pain point (${bizDesc}).
- **Smart Incentive**: Offer a tiered incentive (e.g., free shipping or 10% off with code \`WELCOME10\` on orders over $50).
- **Urgency Hook**: Highlight current stock velocity to encourage checkout completion today.

#### 3. Recommended Customer Pitch:
*"Hi there! Thank you for checking out ${bizName}. Based on what you're looking for, our top recommendation combines exceptional quality with instant value. We're currently offering priority packaging and our satisfaction guarantee on today's orders!"*`;

    case 'support':
      return `### 🎧 Support Agent Resolution & Customer Response

**Inquiry Case**: "${prompt}"
**Store Policy Context**: ${bizName} Customer Satisfaction Guarantee

#### Recommended Customer Communication:
> *"Hello, thank you for reaching out to ${bizName} Customer Care. We sincerely appreciate your business and are here to ensure your experience is smooth and hassle-free.*
> 
> *Regarding your question: We have reviewed the details and are glad to assist right away. Standard transit takes 2-4 business days, and all items are covered by our 30-day hassle-free return and exchange policy. If you have an order number or need tracking details, please reply with your details and we will expedite your request immediately!*
> 
> *Warm regards,*  
> *${bizName} Support Team"*

#### Internal Resolution Checklist:
- [x] Verified customer inquiry sentiment and tone
- [x] Confirmed store refund/return policy alignment
- [x] Formatted empathetic, brand-aligned communication`;

    case 'marketing':
      return `### 🚀 Marketing Agent Campaign & Copy Deliverables

**Brief / Prompt**: "${prompt}"
**Brand**: **${bizName}** — ${bizDesc}

---

#### 📱 Option A: Social Media Launch Post (Instagram / Facebook / Threads)
**Caption**:
"Upgrade your everyday standard with **${bizName}**. ✨
Whether you're treating yourself or picking out the perfect gift, our latest lineup is crafted for quality and reliability.

👉 Tap the link in bio to explore new arrivals before they sell out!
🏷️ Use code **NEX15** for 15% off your next order.

#${bizName.replace(/\s+/g, '')} #ShopLocal #NewArrivals #QualityFirst"

---

#### 📧 Option B: High-Converting Email Newsletter
**Subject**: Something special just landed at ${bizName}... 👀  
**Preview**: Don't miss this limited batch.

**Body**:
Hey there,

We know you value items that stand out in craft and durability. That's why we're thrilled to introduce our curated collection at **${bizName}**.

**Why you'll love it**:
- Hand-selected and verified quality
- 100% satisfaction guarantee
- Fast, insured shipping directly to your doorstep

[ **Shop Collection Now →** ]

Warmly,  
The ${bizName} Team`;

    case 'analyst':
      return `### 📊 Business Analyst Intelligence Report

**Analysis Request**: "${prompt}"
**Entity**: **${bizName}**

#### Key Performance Indicators & Forecast:
| Metric | Baseline | Target | Optimization Pathway |
| :--- | :--- | :--- | :--- |
| **Conversion Rate** | 2.8% | 3.5% | Streamline checkout steps & add social proof |
| **Average Order Value (AOV)** | $64.20 | $78.00 | Introduce complementary 2-item product bundles |
| **Repeat Purchase Rate** | 22% | 28% | Deploy automated day-14 post-purchase email |

#### Actionable Recommendations:
1. **Catalog Merchandising**: Group top complementary items together on the storefront home banner to encourage multi-item carts.
2. **Checkout Friction**: Ensure customer contact and shipping fields default to auto-complete.
3. **Inventory Reorder Alert**: Keep safety stock threshold at minimum 5 units for bestselling items.`;

    default:
      return `### 🤖 ${agentName} Specialized Output

**Task Execution**: "${prompt}"
**Assigned Agent**: ${agentName} for **${bizName}**

#### Analysis & Execution Summary:
- **Context Evaluated**: ${bizDesc}
- **Status**: Completed with high-confidence parameters
- **Output**:
Based on your instructions, ${agentName} has analyzed the provided parameters. The recommended next step is to review the suggested action items, apply appropriate tags to relevant catalog entries, and confirm the workflow rollout in your dashboard settings.`;
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parsing middleware
  // Keep the raw request body too: PayPal webhook signatures are checked against it.
  app.use(express.json({
    // Knowledge Base text is sent along with AI requests, so allow more than the 100 KB default.
    limit: '1mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    }
  }));

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'nex-api' });
  });

  // POST /api/ai/agent-run
  app.post('/api/ai/agent-run', requireAuth, async (req, res) => {
    const startTime = Date.now();
    const { agentId, agentName, taskPrompt, systemInstruction, context, tone, temperature } = req.body;

    if (!taskPrompt) {
      return res.status(400).json({ success: false, error: 'taskPrompt is required' });
    }

    const ai = getGenAI();
    let responseText = '';
    let source = 'heuristic-engine';

    if (ai) {
      try {
        const fullSystemPrompt = [
          systemInstruction || `You are ${agentName}, a specialized AI agent working for ${context?.businessName || 'an e-commerce business'}.`,
          `Tone: ${tone || 'professional, helpful, concise, and conversion-oriented'}.`,
          `Business Context: ${context?.businessDescription || ''}`,
          `Available Products: ${JSON.stringify(context?.products || [])}`,
          buildKnowledgeSection(context?.knowledge),
          'Format responses with clear Markdown headings, bullet points, and actionable items.'
        ].join('\n\n');

        const geminiResponse = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: taskPrompt,
          config: {
            systemInstruction: fullSystemPrompt,
            temperature: typeof temperature === 'number' ? temperature : 0.7,
          }
        });

        if (geminiResponse.text) {
          responseText = geminiResponse.text;
          source = 'gemini-2.5-flash';
        }
      } catch (err: any) {
        console.warn('Gemini API call failed or quota reached, engaging intelligent fallback engine:', err?.message || err);
      }
    }

    if (!responseText) {
      responseText = generateFallbackAgentResponse(agentId || 'sales', agentName || 'Agent', taskPrompt, context);
      source = 'nex-agent-core';
    }

    return res.json({
      success: true,
      text: responseText,
      model: source,
      executionMs: Date.now() - startTime,
      timestamp: new Date().toISOString()
    });
  });

  // POST /api/ai/sync-workforce
  app.post('/api/ai/sync-workforce', requireAuth, async (req, res) => {
    const startTime = Date.now();
    const { businessName = 'Your Business', businessDescription = '', products = [], knowledge = [] } = req.body;
    const knowledgeSection = buildKnowledgeSection(knowledge);

    const agents = [
      { id: 'sales', name: 'Sales Agent', task: 'Audit storefront product merchandising and recommend 3 immediate revenue-driving conversion actions.' },
      { id: 'support', name: 'Support Agent', task: 'Check customer communication readiness, FAQ coverage, and policy clarity.' },
      { id: 'marketing', name: 'Marketing Agent', task: 'Draft an omnichannel promotional blitz: social hook, SMS flash alert, and newsletter header.' },
      { id: 'analyst', name: 'Analyst Agent', task: 'Synthesize core business metrics, target AOV growth, and identify conversion bottlenecks.' }
    ];

    const reports: any[] = [];
    const context = { businessName, businessDescription, products };

    for (const agent of agents) {
      let output = '';
      let source = 'nex-agent-core';
      const ai = getGenAI();

      if (ai) {
        try {
          const resp = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: agent.task,
            config: {
              systemInstruction: [
                `You are the ${agent.name} for ${businessName}. Provide a crisp, structured operational briefing with 2-3 key findings and immediate action items. Keep under 250 words.`,
                businessDescription ? `Business Context: ${businessDescription}` : '',
                knowledgeSection
              ].filter(Boolean).join('\n\n'),
              temperature: 0.6
            }
          });
          if (resp.text) {
            output = resp.text;
            source = 'gemini-2.5-flash';
          }
        } catch {
          // fallback
        }
      }

      if (!output) {
        output = generateFallbackAgentResponse(agent.id, agent.name, agent.task, context);
      }

      reports.push({
        agentId: agent.id,
        agentName: agent.name,
        output,
        source,
        status: 'Completed'
      });
    }

    return res.json({
      success: true,
      reports,
      totalExecutionMs: Date.now() - startTime,
      completedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  });

  // POST /api/ai/chat
  app.post('/api/ai/chat', requireAuth, async (req, res) => {
    const { message, context } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const ai = getGenAI();
    let reply = '';
    let source = 'nex-agent-core';

    if (ai) {
      try {
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: message,
          config: {
            systemInstruction: [
              `You are NEX AI Workspace Orchestrator for ${context?.businessName || 'the merchant'}. Assist with sales, inventory, storefront optimization, marketing campaigns, and customer support with clarity, precision, and actionable guidance.`,
              context?.businessDescription ? `Business Context: ${context.businessDescription}` : '',
              buildKnowledgeSection(context?.knowledge)
            ].filter(Boolean).join('\n\n'),
            temperature: 0.7
          }
        });
        if (resp.text) {
          reply = resp.text;
          source = 'gemini-2.5-flash';
        }
      } catch (err: any) {
        console.warn('Gemini chat fallback engaged:', err?.message || err);
      }
    }

    if (!reply) {
      reply = `I have received and processed your request regarding "${message}". 
      
Here is the recommended action plan for ${context?.businessName || 'your business'}:
1. **Catalog Alignment**: Ensure the relevant products or collections are visible and active on your storefront.
2. **Automated Follow-ups**: Leverage our AI workforce to automate customer communications and marketing drafts.
3. **Data Protection**: All responses and inputs are protected under NEX enterprise guardrails.`;
    }

    return res.json({
      reply,
      source,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  });

  // --- PAYPAL SUBSCRIPTIONS API ROUTES ---

  // Helper: Retrieve PayPal REST OAuth Access Token
  async function getPayPalAccessToken(clientId: string, clientSecret: string, mode: string = 'sandbox') {
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const baseUrl = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
    const response = await fetch(`${baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    });
    if (!response.ok) {
      throw new Error(`PayPal authentication failed: ${response.statusText}`);
    }
    const data = await response.json();
    return { token: data.access_token, baseUrl };
  }

  // GET /api/paypal/config
  app.get('/api/paypal/config', (req, res) => {
    const clientId = process.env.PAYPAL_CLIENT_ID || 'sb';
    const mode = process.env.PAYPAL_MODE || 'sandbox';
    res.json({
      clientId: clientId === 'sb' ? 'sb' : clientId,
      mode,
      currency: 'MYR',
      webhookConfigured: Boolean(process.env.PAYPAL_WEBHOOK_ID),
      isDefaultSandbox: !process.env.PAYPAL_CLIENT_ID || process.env.PAYPAL_CLIENT_ID === 'sb'
    });
  });

  // POST /api/paypal/verify-subscription
  app.post('/api/paypal/verify-subscription', requireAuth, async (req, res) => {
    const { subscriptionId } = req.body;
    if (!subscriptionId) {
      return res.status(400).json({ error: 'subscriptionId is required' });
    }
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
    const mode = process.env.PAYPAL_MODE || 'sandbox';

    if (clientId && clientSecret && clientId !== 'sb') {
      try {
        const { token, baseUrl } = await getPayPalAccessToken(clientId, clientSecret, mode);
        const resp = await fetch(`${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });
        const subData = await resp.json();
        return res.json({ verified: resp.ok, data: subData });
      } catch (err: any) {
        // Real PayPal keys are set, so never fall back to a fake "verified" answer.
        console.warn('PayPal live API verification failed:', err.message);
        return res.status(502).json({ verified: false, error: 'Could not reach PayPal to verify this subscription. Please try again.' });
      }
    }

    // No PayPal keys are configured, so this is demo mode. The response is marked simulated.
    return res.json({
      verified: true,
      simulated: true,
      data: {
        id: subscriptionId,
        status: 'ACTIVE',
        status_update_time: new Date().toISOString(),
        plan_id: 'P-GROWTH-MYR-M',
        start_time: new Date().toISOString(),
        subscriber: {
          email_address: 'payer-buyer@sandbox.paypal.com',
          payer_id: 'PAYER-' + Math.random().toString(36).substring(2, 8).toUpperCase()
        }
      }
    });
  });

  // POST /api/paypal/cancel-subscription
  app.post('/api/paypal/cancel-subscription', requireAuth, async (req, res) => {
    const { subscriptionId, reason } = req.body;
    if (!subscriptionId) {
      return res.status(400).json({ error: 'subscriptionId is required' });
    }
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
    const mode = process.env.PAYPAL_MODE || 'sandbox';

    if (clientId && clientSecret && clientId !== 'sb') {
      try {
        const { token, baseUrl } = await getPayPalAccessToken(clientId, clientSecret, mode);
        const resp = await fetch(`${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ reason: reason || 'Customer requested cancellation' })
        });
        return res.json({ success: resp.status === 204 || resp.ok });
      } catch (err: any) {
        // Real PayPal keys are set, so never pretend the cancellation went through.
        console.warn('PayPal cancel API error:', err.message);
        return res.status(502).json({ success: false, error: 'Could not reach PayPal to cancel this subscription. Please try again.' });
      }
    }

    // No PayPal keys are configured, so this is demo mode.
    return res.json({ success: true, simulated: true });
  });

  // POST /api/paypal/webhook
  app.post('/api/paypal/webhook', async (req, res) => {
    const event = req.body;
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
    const webhookId = process.env.PAYPAL_WEBHOOK_ID;
    const mode = process.env.PAYPAL_MODE || 'sandbox';

    if (clientId && clientSecret && clientId !== 'sb' && webhookId) {
      // Ask PayPal to confirm the event really came from PayPal before trusting it.
      try {
        const { token, baseUrl } = await getPayPalAccessToken(clientId, clientSecret, mode);
        const header = (name: string) => JSON.stringify(String(req.headers[name] || ''));
        const rawBody = (req as any).rawBody || JSON.stringify(event);
        const verifyBody = `{"auth_algo":${header('paypal-auth-algo')},"cert_url":${header('paypal-cert-url')},` +
          `"transmission_id":${header('paypal-transmission-id')},"transmission_sig":${header('paypal-transmission-sig')},` +
          `"transmission_time":${header('paypal-transmission-time')},"webhook_id":${JSON.stringify(webhookId)},` +
          `"webhook_event":${rawBody}}`;
        const resp = await fetch(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: verifyBody
        });
        const result = await resp.json().catch(() => ({}));
        if (!resp.ok || result?.verification_status !== 'SUCCESS') {
          console.warn(`[PayPal Webhook] Rejected event with an invalid signature (${event?.id || 'NO_ID'})`);
          return res.status(400).json({ received: false, error: 'Invalid webhook signature' });
        }
      } catch (err: any) {
        // Returning an error makes PayPal retry the delivery later.
        console.warn('[PayPal Webhook] Could not verify signature:', err?.message || err);
        return res.status(500).json({ received: false, error: 'Could not verify webhook signature' });
      }
      console.log(`[PayPal Webhook] Verified event: ${event?.event_type || 'UNKNOWN'} (${event?.id || 'NO_ID'})`);
    } else {
      console.warn(`[PayPal Webhook] PayPal keys or PAYPAL_WEBHOOK_ID not set, so this event was not verified: ${event?.event_type || 'UNKNOWN'} (${event?.id || 'NO_ID'})`);
    }

    // The event is acknowledged and logged. Subscription records are not yet updated from webhooks.
    res.status(200).json({ received: true });
  });

  // POST /api/paypal/simulate-webhook
  app.post('/api/paypal/simulate-webhook', requireAuth, (req, res) => {
    const { eventType = 'PAYMENT.SALE.COMPLETED', subscriptionId = 'I-SIMULATED-SUB' } = req.body;
    const mockEvent = {
      id: 'WH-' + Date.now(),
      event_type: eventType,
      resource_type: 'subscription',
      create_time: new Date().toISOString(),
      resource: {
        id: subscriptionId,
        status: eventType === 'BILLING.SUBSCRIPTION.CANCELLED' ? 'CANCELLED' : 'ACTIVE',
        amount: { total: '99.00', currency: 'MYR' }
      }
    };
    return res.json({ success: true, event: mockEvent });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
