import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, Bot, BarChart3, MessageSquare, Zap, CheckCircle2, Heart, Sparkles } from 'lucide-react';
import nexLogo from '@/assets/nex-logo.png';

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
          <Button size="lg" variant="outline" className="w-full sm:w-auto">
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
                <MessageSquare className="w-6 h-6 text-emerald-600" />
              </div>
              <h3 className="text-xl font-bold mb-3">Omnichannel Support</h3>
              <p className="text-zinc-600">Connect with customers on your website, WhatsApp, and social media from one unified inbox.</p>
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
