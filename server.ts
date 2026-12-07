// Load .env for local runs (hosted environments set real environment variables).
import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import Anthropic from '@anthropic-ai/sdk';
import { adminAuth, getServerDb } from './server/firebaseAdmin';
import { BUSINESS_TOOLS, runBusinessTool } from './server/aiTools';
import { registerSubscriptionRoutes } from './server/subscriptionRoutes';
import { registerCheckoutRoutes } from './server/checkoutRoutes';
import { registerSeoRoutes } from './server/seo';
import { useAiQuota, planForUser } from './server/usage';
import { PLAN_LIMITS } from './src/constants/planLimits';

const clip = (v: unknown, max: number) => String(v ?? '').slice(0, max);

// Checks and records the user's daily AI allowance. Sends a 429 and returns false when it's used up.
async function takeAiQuota(res: express.Response, cost = 1): Promise<boolean> {
  try {
    const q = await useAiQuota(res.locals.uid, cost);
    if (!q.ok) {
      res.status(429).json({
        success: false,
        error: `You've used today's ${q.limit} AI requests on the ${q.plan === 'free' ? 'Free' : q.plan} plan. Upgrade your plan or try again tomorrow.`,
        limitReached: true
      });
      return false;
    }
    return true;
  } catch (err) {
    console.warn('AI quota check failed, allowing the request:', err);
    return true;
  }
}

// Rejects API calls that don't carry a valid Firebase ID token from a signed-in user.
async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  if (!token) {
    return res.status(401).json({ success: false, error: 'Please sign in to use this feature.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    res.locals.uid = decoded.uid;
    return next();
  } catch (err: any) {
    console.warn('Rejected API call with an invalid ID token:', err?.code || err?.message || err);
    return res.status(401).json({ success: false, error: 'Your session has expired. Please sign in again.' });
  }
}

// Claude (Anthropic API). The key stays on the server: set ANTHROPIC_API_KEY in the server's environment.
// ANTHROPIC_MODEL is optional; it defaults to Claude Opus 5.5 (set it to claude-sonnet-5-5 for lower cost).
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
// Models that accept server-side refusal fallbacks ("default" routes to a fitting fallback model).
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-1', 'claude-fable-5-2']);

let claudeClient: Anthropic | null = null;
function getClaude(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!claudeClient) {
    claudeClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return claudeClient;
}

// Most tool rounds one chat message may use before Claude must answer.
const MAX_TOOL_ROUNDS = 6;

// Sends one prompt to Claude and returns its text, or '' if Claude is unavailable or declines.
// Callers fall back to template text when this returns ''.
// With `ownerUid`, Claude may call the read-only business tools (server/aiTools.ts) for that owner only.
async function askClaude(system: string, prompt: string, maxTokens = 4000, ownerUid?: string): Promise<string> {
  const client = getClaude();
  if (!client) return '';
  const useFallbacks = FALLBACK_MODELS.has(CLAUDE_MODEL);
  const useTools = Boolean(ownerUid && getServerDb());
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: prompt }];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const response = await client.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      system,
      messages,
      // Business chat and briefings don't need deep reasoning; low effort keeps replies fast and cheap.
      output_config: { effort: 'low' },
      // On the last round tools are withheld so Claude has to answer with what it has.
      ...(useTools && round < MAX_TOOL_ROUNDS ? { tools: BUSINESS_TOOLS } : {}),
      ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    });
    if (response.stop_reason === 'refusal') {
      console.warn('Claude declined the request:', response.stop_details?.category ?? 'unknown');
      return '';
    }
    const toolCalls = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || toolCalls.length === 0) {
      return response.content
        .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('')
        .trim();
    }
    // Keep Claude's whole turn (including thinking blocks) unchanged, then answer every tool call in one message.
    messages.push({ role: 'assistant', content: response.content });
    const results = await Promise.all(toolCalls.map(async (call): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
      try {
        const content = await runBusinessTool(call.name, call.input, ownerUid!);
        return { type: 'tool_result', tool_use_id: call.id, content };
      } catch (err: any) {
        console.warn(`Business tool ${call.name} failed:`, err?.message || err);
        return { type: 'tool_result', tool_use_id: call.id, content: `Error: ${err?.message || 'lookup failed'}`, is_error: true };
      }
    }));
    messages.push({ role: 'user', content: results });
  }
  return '';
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

// Shown at the top of every template answer so nobody mistakes it for real analysis.
const FALLBACK_NOTICE = '> **The AI is unavailable right now**, so this is a general template, not an analysis of your business. Please try again in a few minutes for a tailored answer.\n\n';

// Template answers for when the Claude key is missing or the call fails.
function generateFallbackAgentResponse(agentId: string, agentName: string, prompt: string, context?: any): string {
  return FALLBACK_NOTICE + fallbackTemplate(agentId, agentName, prompt, context);
}

function fallbackTemplate(agentId: string, agentName: string, prompt: string, context?: any): string {
  const bizName = context?.businessName || 'Your Store';
  const bizDesc = context?.businessDescription || 'premium goods and services';
  const products = context?.products || [];
  const prodList = products.length > 0
    ? products.slice(0, 20).map((p: any) => `• ${p.name || 'Item'} (RM ${p.price || 0}) [Stock: ${p.stock ?? 'In Stock'}]`).join('\n')
    : '• (Add products to your catalog to get product-specific suggestions.)';

  switch (agentId) {
    case 'sales':
      return `### 💼 Sales Agent Strategy & Recommendation

**Target Objective**: Addressing "${prompt}" for **${bizName}**.

#### 1. Recommended Product Recommendations & Bundling:
${prodList}

#### 2. Conversion Strategy:
- **Value Anchor**: Emphasize how ${bizName}'s offerings solve the customer's direct pain point (${bizDesc}).
- **Smart Incentive**: Offer a tiered incentive (e.g., free shipping or 10% off with code \`WELCOME10\` on orders over RM 50).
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

#### Numbers to check in your Analytics page:
- **Conversion rate**: visitors who place an order
- **Average order value**: total sales divided by number of orders
- **Repeat purchase rate**: customers with more than one order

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
- **Suggested next step**: The recommended next step is to review the suggested action items, apply appropriate tags to relevant catalog entries, and confirm the workflow rollout in your dashboard settings.`;
  }
}

async function startServer() {
  const app = express();
  // Cloud Run sits behind Google's proxy; trust X-Forwarded-For so req.ip is the visitor's IP.
  app.set('trust proxy', true);
  const PORT = 3000;

  app.use(compression());
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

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
    const { agentId, context } = req.body;
    // Everything from the browser is length-capped so the endpoint can't be used as a general AI proxy.
    const agentName = clip(req.body.agentName, 80);
    const taskPrompt = clip(req.body.taskPrompt, 4000);
    const systemInstruction = clip(req.body.systemInstruction, 2000);
    const tone = clip(req.body.tone, 200);

    if (!taskPrompt) {
      return res.status(400).json({ success: false, error: 'taskPrompt is required' });
    }
    if (!(await takeAiQuota(res))) return;

    let responseText = '';
    let source = 'heuristic-engine';

    if (getClaude()) {
      try {
        const businessName = clip(context?.businessName, 120) || 'an e-commerce business';
        const fullSystemPrompt = [
          `You are ${agentName || 'an AI agent'}, working only for ${businessName}, an online business using NEX. Only help with tasks for this business (sales, support, marketing, analysis, operations). Politely decline unrelated requests.`,
          systemInstruction ? `Merchant's instructions for this agent:\n${systemInstruction}` : '',
          `Tone: ${tone || 'professional, helpful, concise, and conversion-oriented'}.`,
          `Business Context: ${clip(context?.businessDescription, 2000)}`,
          `Available Products: ${clip(JSON.stringify(Array.isArray(context?.products) ? context.products.slice(0, 100) : []), 20000)}`,
          buildKnowledgeSection(context?.knowledge),
          'Format responses with clear Markdown headings, bullet points, and actionable items.'
        ].filter(Boolean).join('\n\n');

        responseText = await askClaude(fullSystemPrompt, taskPrompt);
        if (responseText) source = CLAUDE_MODEL;
      } catch (err: any) {
        console.warn('Claude API call failed or quota reached, engaging fallback engine:', err?.message || err);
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
    const businessName = clip(req.body.businessName, 120) || 'Your Business';
    const businessDescription = clip(req.body.businessDescription, 2000);
    const products = Array.isArray(req.body.products) ? req.body.products.slice(0, 100) : [];
    const knowledge = req.body.knowledge || [];
    const knowledgeSection = buildKnowledgeSection(knowledge);

    const agents = [
      { id: 'sales', name: 'Sales Agent', task: 'Audit storefront product merchandising and recommend 3 immediate revenue-driving conversion actions.' },
      { id: 'support', name: 'Support Agent', task: 'Check customer communication readiness, FAQ coverage, and policy clarity.' },
      { id: 'marketing', name: 'Marketing Agent', task: 'Draft an omnichannel promotional blitz: social hook, SMS flash alert, and newsletter header.' },
      { id: 'analyst', name: 'Analyst Agent', task: 'Synthesize core business metrics, target AOV growth, and identify conversion bottlenecks.' }
    ];

    const context = { businessName, businessDescription, products };
    try {
      const plan = await planForUser(res.locals.uid);
      const allowed = PLAN_LIMITS[plan.key].agents;
      if (plan.known && allowed !== null && allowed < agents.length) {
        return res.status(403).json({ success: false, error: `Workforce sync runs all ${agents.length} agents, which needs the Growth Pro plan or higher.` });
      }
    } catch (err) {
      console.warn('Could not check plan for workforce sync:', err);
    }
    if (!(await takeAiQuota(res, agents.length))) return;

    // The four agents are independent, so ask them at the same time.
    const reports = await Promise.all(agents.map(async (agent) => {
      let output = '';
      let source = 'nex-agent-core';
      if (getClaude()) {
        try {
          output = await askClaude([
            `You are the ${agent.name} for ${businessName}. Provide a crisp, structured operational briefing with 2-3 key findings and immediate action items. Keep under 250 words.`,
            businessDescription ? `Business Context: ${businessDescription}` : '',
            knowledgeSection
          ].filter(Boolean).join('\n\n'), agent.task, 2000);
          if (output) source = CLAUDE_MODEL;
        } catch (err: any) {
          console.warn(`Claude call for ${agent.name} failed:`, err?.message || err);
        }
      }

      if (!output) {
        output = generateFallbackAgentResponse(agent.id, agent.name, agent.task, context);
      }

      return {
        agentId: agent.id,
        agentName: agent.name,
        output,
        source,
        status: 'Completed'
      };
    }));

    return res.json({
      success: true,
      reports,
      totalExecutionMs: Date.now() - startTime,
      completedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  });

  // POST /api/ai/chat
  app.post('/api/ai/chat', requireAuth, async (req, res) => {
    const { context } = req.body;
    const message = clip(req.body.message, 4000);
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }
    if (!(await takeAiQuota(res))) return;

    let reply = '';
    let source = 'nex-agent-core';

    if (getClaude()) {
      try {
        reply = await askClaude([
          `You are NEX AI Workspace Orchestrator for ${clip(context?.businessName, 120) || 'the merchant'}. Assist with sales, inventory, storefront optimization, marketing campaigns, and customer support with clarity, precision, and actionable guidance.`,
          context?.businessDescription ? `Business Context: ${clip(context.businessDescription, 2000)}` : '',
          buildKnowledgeSection(context?.knowledge),
          'Reply in the language the merchant writes in (for example Bahasa Melayu or English).',
          'You can look up this owner\'s real sales, orders, debtors, products and customers with your tools. Use them whenever a question depends on the business\'s actual data, and base numbers only on what the tools return. Amounts are in MYR.'
        ].filter(Boolean).join('\n\n'), message, 4000, res.locals.uid);
        if (reply) source = CLAUDE_MODEL;
      } catch (err: any) {
        console.warn('Claude chat fallback engaged:', err?.message || err);
      }
    }

    if (!reply) {
      reply = `The AI assistant isn't available right now, so I can't give a tailored answer. Please try again in a few minutes.`;
    }

    return res.json({
      reply,
      source,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  });

  // PayPal plans, subscriptions and webhooks (server/subscriptionRoutes.ts)
  registerSubscriptionRoutes(app, requireAuth);

  // Storefront checkout (server/checkoutRoutes.ts)
  registerCheckoutRoutes(app);

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Store links get their own title and preview image (server/seo.ts).
    registerSeoRoutes(app, distPath);
    // Built files have a content hash in their names, so browsers can keep them for a year.
    app.use('/assets', express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
