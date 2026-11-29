// Plan definitions shared by the dashboard and the server, so prices can't be changed from the browser.

export interface SubscriptionPlan {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number; // 20% discount
  currency: string;
  popular?: boolean;
  features: string[];
  paypalPlanIdMonthly: string;
  paypalPlanIdYearly: string;
  limits: {
    agents: number | 'Unlimited';
    products: number | 'Unlimited';
    monthlyOrders: number | 'Unlimited';
    customDomain: boolean;
    priorityPayouts: boolean;
  };
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter Plan',
    tagline: 'Ideal for solo entrepreneurs and launching boutique storefronts.',
    monthlyPrice: 39,
    yearlyPrice: 375, // ~20% off
    currency: 'MYR',
    features: [
      '1 Autonomous Sales AI Agent',
      '1 Storefront with Standard Theme',
      'Up to 500 orders / month',
      'Standard Payout Processing',
      'Community & Docs Support',
      'NEX Core Guardrails & DLP'
    ],
    paypalPlanIdMonthly: 'P-STARTER-MYR-M',
    paypalPlanIdYearly: 'P-STARTER-MYR-Y',
    limits: {
      agents: 1,
      products: 50,
      monthlyOrders: 500,
      customDomain: false,
      priorityPayouts: false,
    }
  },
  {
    id: 'growth',
    name: 'Growth Pro',
    tagline: 'For expanding businesses requiring full workforce automation & high velocity.',
    monthlyPrice: 99,
    yearlyPrice: 950, // ~20% off
    currency: 'MYR',
    popular: true,
    features: [
      '4 Autonomous AI Agents (Sales, Support, Marketing, Analyst)',
      'Unlimited Products & Categories',
      'Unlimited Orders & Customer Profiles',
      'Custom Domain Support',
      'Automated Customer Subscriptions & Recurring Orders',
      'Priority PayPal & DuitNow Payout Acceleration',
      'Real-Time Security Auditing & PII Masking'
    ],
    paypalPlanIdMonthly: 'P-GROWTH-MYR-M',
    paypalPlanIdYearly: 'P-GROWTH-MYR-Y',
    limits: {
      agents: 4,
      products: 'Unlimited',
      monthlyOrders: 'Unlimited',
      customDomain: true,
      priorityPayouts: true,
    }
  },
  {
    id: 'enterprise',
    name: 'Enterprise Scale',
    tagline: 'Bespoke infrastructure, dedicated AI fine-tuning, and priority founder SLA.',
    monthlyPrice: 299,
    yearlyPrice: 2870, // ~20% off
    currency: 'MYR',
    features: [
      'Unlimited Autonomous Agents & Custom Prompts',
      'Multi-Storefront Management Under 1 Account',
      'Custom Fine-Tuned LLM Models',
      'Dedicated Founder & VIP Technical Support',
      '99.9% Ingress & Order Uptime SLA',
      'Automated Multi-Currency Accounting & Tax Summaries',
      'Custom Webhook Integrations & API Access'
    ],
    paypalPlanIdMonthly: 'P-ENTERPRISE-MYR-M',
    paypalPlanIdYearly: 'P-ENTERPRISE-MYR-Y',
    limits: {
      agents: 'Unlimited',
      products: 'Unlimited',
      monthlyOrders: 'Unlimited',
      customDomain: true,
      priorityPayouts: true,
    }
  }
];
