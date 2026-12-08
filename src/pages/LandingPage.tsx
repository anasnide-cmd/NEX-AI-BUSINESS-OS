import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, Bot, BarChart3, Store, Zap, CheckCircle2, Heart } from 'lucide-react';
import nexLogo from '@/assets/nex-logo.png';
import { SUBSCRIPTION_PLANS } from '@/constants/plans';
import { PLAN_LIMITS, PlanKey } from '@/constants/planLimits';

const countLabel = (n: number | null, one: string, many: string) =>
  n === null ? `Unlimited ${many}` : `${n.toLocaleString('en-MY')} ${n === 1 ? one : many}`;

// Prices come from the same plan list the Subscriptions page and the server use, and limits from
// planLimits.ts, so this section can't drift from what merchants actually get.
const PRICING: Array<{ key: PlanKey; name: string; price: number; tagline: string; popular?: boolean }> = [
  { key: 'free', name: PLAN_LIMITS.free.name, price: 0, tagline: 'Try NEX with a small catalogue. No card needed.' },
  ...SUBSCRIPTION_PLANS.map(p => ({ key: p.id as PlanKey, name: p.name, price: p.monthlyPrice, tagline: p.tagline, popular: p.popular }))
];

const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Navigation */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <img src={nexLogo} alt="NEX Logo" className="h-8 sm:h-10 w-auto object-contain" />
        </div>
        <div className="flex items-center gap-4">
          <Link 
            to="/fund" 
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors"
          >
            <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500 animate-pulse" />
            <span>Support Founder</span>
          </Link>
          <a href="#pricing" onClick={(e) => { e.preventDefault(); scrollToId('pricing'); }} className="hidden sm:inline text-sm font-medium text-zinc-600 hover:text-zinc-900">
            Pricing
          </a>
          <Link to="/login" className="text-sm font-medium text-zinc-600 hover:text-zinc-900">
            Log in
          </Link>
          <Link to="/register">
            <Button size="sm">Get Started</Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-24 px-6 text-center max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 text-sm font-medium mb-8">
          <Zap className="w-4 h-4 text-zinc-600" />
          <span>Introducing NEX AI Agents</span>
        </div>
        <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-zinc-900 mb-6">
          Your Business Deserves an AI Workforce.
        </h1>
        <p className="text-xl text-zinc-600 mb-10 max-w-2xl mx-auto">
          NEX gives your business intelligent AI agents that sell, support customers, create marketing, analyze your business, and automate everyday operations — all from one platform.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link to="/register">
            <Button size="lg" className="w-full sm:w-auto gap-2">
              Create Your Business <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
          <Button size="lg" variant="outline" className="w-full sm:w-auto" onClick={() => scrollToId('how-it-works')}>
            See How NEX Works
          </Button>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24 px-6 bg-zinc-50 border-t border-zinc-100">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold tracking-tight mb-4">A complete operating system for modern business</h2>
            <p className="text-lg text-zinc-600">Everything you need to run your business with AI, built into one seamless platform.</p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-white p-8 rounded-2xl border border-zinc-100 shadow-sm">
              <div className="w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center mb-6">
                <Bot className="w-6 h-6 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">AI Agents</h3>
              <p className="text-zinc-600">Deploy specialized agents for sales, support, and marketing that know your business inside out.</p>
            </div>
            
            <div className="bg-white p-8 rounded-2xl border border-zinc-100 shadow-sm">
              <div className="w-12 h-12 bg-emerald-50 rounded-lg flex items-center justify-center mb-6">
                <Store className="w-6 h-6 text-emerald-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">Your Own Online Store</h3>
              <p className="text-zinc-600">Publish a storefront in minutes. Customers order through checkout or WhatsApp, and every order lands in your dashboard.</p>
            </div>
            
            <div className="bg-white p-8 rounded-2xl border border-zinc-100 shadow-sm">
              <div className="w-12 h-12 bg-purple-50 rounded-lg flex items-center justify-center mb-6">
                <BarChart3 className="w-6 h-6 text-purple-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">Smart Analytics</h3>
              <p className="text-zinc-600">Ask your AI analyst questions about revenue, customer behavior, and product performance.</p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-24 px-6 border-t border-zinc-100 scroll-mt-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold tracking-tight mb-4">How NEX works</h2>
            <p className="text-lg text-zinc-600">From sign-up to your first order in three steps.</p>
          </div>
          <ol className="grid md:grid-cols-3 gap-8">
            {[
              { title: 'Set up your business', body: 'Pick your niche, add your products and prices, and set your delivery charges.' },
              { title: 'Open your store', body: 'Share your store link on WhatsApp, Instagram or TikTok. Orders and payments are tracked for you.' },
              { title: 'Let AI help', body: 'Ask the AI chat about your sales, draft marketing posts, and see daily and monthly reports.' }
            ].map((step, i) => (
              <li key={step.title} className="p-8 rounded-2xl border border-zinc-100">
                <div className="w-10 h-10 rounded-full bg-zinc-900 text-white flex items-center justify-center font-bold mb-5">{i + 1}</div>
                <h3 className="text-lg font-bold mb-2">{step.title}</h3>
                <p className="text-zinc-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-24 px-6 bg-zinc-50 border-t border-zinc-100 scroll-mt-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold tracking-tight mb-4">Simple pricing in Ringgit</h2>
            <p className="text-lg text-zinc-600">Start free. Upgrade when your store grows. Yearly plans save about 20%.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {PRICING.map(plan => {
              const l = PLAN_LIMITS[plan.key];
              return (
                <div key={plan.key} className={`relative bg-white p-6 rounded-2xl border shadow-sm flex flex-col ${plan.popular ? 'border-zinc-900 ring-1 ring-zinc-900' : 'border-zinc-100'}`}>
                  {plan.popular && (
                    <span className="absolute -top-3 left-6 px-2.5 py-0.5 rounded-full bg-zinc-900 text-white text-xs font-semibold">Most popular</span>
                  )}
                  <h3 className="text-lg font-bold">{plan.name}</h3>
                  <p className="mt-3">
                    <span className="text-3xl font-bold">RM {plan.price}</span>
                    <span className="text-zinc-500 text-sm"> / month</span>
                  </p>
                  <p className="text-sm text-zinc-600 mt-2 mb-5">{plan.tagline}</p>
                  <ul className="space-y-2 text-sm text-zinc-700 mb-6 flex-1">
                    {[
                      countLabel(l.products, 'product', 'products'),
                      `${l.monthlyOrders === null ? 'Unlimited orders' : `${l.monthlyOrders.toLocaleString('en-MY')} orders`} / month`,
                      countLabel(l.agents, 'AI agent', 'AI agents'),
                      `${l.aiRequestsPerDay === null ? 'Unlimited' : l.aiRequestsPerDay.toLocaleString('en-MY')} AI requests / day`
                    ].map(f => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Link to="/register">
                    <Button className="w-full" variant={plan.popular ? 'default' : 'outline'}>
                      {plan.price === 0 ? 'Start free' : 'Get started'}
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Support the Founder Section */}
      <section className="py-20 px-6 bg-gradient-to-b from-zinc-50 to-white border-t border-zinc-100">
        <div className="max-w-4xl mx-auto text-center bg-gradient-to-br from-indigo-950 via-zinc-900 to-purple-950 text-white rounded-3xl p-8 sm:p-12 shadow-xl border border-indigo-800/40 relative overflow-hidden">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-rose-300 border border-white/10 mb-6">
            <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
            <span>Community Supported & Independently Built</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-4">
            Support Anas & The Open Vision of NEX
          </h2>
          <p className="text-zinc-300 text-base sm:text-lg max-w-2xl mx-auto mb-8 leading-relaxed">
            NEX is independently developed to provide modern merchants with an autonomous AI workforce. Everyone can support our community compute fund to sponsor GPU inferences, server infrastructure, and new agent tools.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/fund">
              <Button size="lg" className="bg-gradient-to-r from-rose-500 via-purple-600 to-indigo-600 hover:from-rose-600 hover:to-indigo-700 text-white border-none shadow-lg gap-2">
                <Heart className="w-4 h-4 fill-white text-white" />
                Support or Donate to Founder
              </Button>
            </Link>
            <Link to="/fund">
              <Button size="lg" variant="outline" className="text-white border-white/20 hover:bg-white/10">
                View Backer Wall & Goals
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-zinc-100">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <img src={nexLogo} alt="NEX Logo" className="h-10 w-auto object-contain" />
          </div>
          <div className="flex items-center gap-6 text-sm text-zinc-500">
            <Link to="/fund" className="text-rose-600 hover:text-rose-700 font-medium flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
              Support the Founder
            </Link>
            <Link to="/login" className="hover:text-zinc-900">Sign in</Link>
            <Link to="/register" className="hover:text-zinc-900">Get Started</Link>
          </div>
          <p className="text-sm text-zinc-500">© 2026 NEX AI Business Operating System. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
