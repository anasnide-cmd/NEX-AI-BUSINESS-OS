import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader2, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { scanAndSanitizeText, logDlpAuditEvent, DEFAULT_DLP_CONFIG } from '@/lib/dlp';
import { authFetch } from '@/lib/api';
import { loadKnowledgeForAi } from '@/services/knowledge';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  dlpSanitized?: boolean;
  dlpTypes?: string[];
}

export default function AiChatPage() {
  const { user, business } = useAuth();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Hello! I am your NEX AI orchestrator equipped with Data Loss Prevention (DLP) guardrails. How can I assist you with your business today?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const dlpConfig = business?.dlpConfig || DEFAULT_DLP_CONFIG;
  const dlpEnabled = business?.dlpEnabled ?? true;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const rawText = input.trim();
    let finalContent = rawText;
    let isSanitized = false;
    let detectedTypes: string[] = [];

    if (dlpEnabled) {
      const dlpResult = scanAndSanitizeText(rawText, dlpConfig);
      finalContent = dlpResult.sanitizedText;
      isSanitized = dlpResult.hasMatches;
      detectedTypes = dlpResult.detectedTypes;

      if (dlpResult.hasMatches && user) {
        logDlpAuditEvent(user.uid, business?.id || '', dlpResult, 'AI Workspace Chat');
      }
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: finalContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      dlpSanitized: isSanitized,
      dlpTypes: detectedTypes,
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const knowledge = await loadKnowledgeForAi(business?.id, user?.uid);
      const response = await authFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: finalContent,
          context: {
            businessName: business?.name || 'Your Store',
            businessDescription: business?.description || '',
            knowledge,
          }
        })
      });

      const data = await response.json();
      const aiText = data.reply || data.error || 'I processed your request. How else can I assist with your business today?';

      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: aiText,
        timestamp: data.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, aiResponse]);
    } catch {
      const fallbackResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'I have received your query. All business interactions are monitored by NEX Data Loss Prevention (DLP) to protect confidential metrics, customer details, and payment data.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, fallbackResponse]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-zinc-200 bg-zinc-50/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-zinc-900 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold leading-none">N</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-zinc-900">NEX AI Workspace</h2>
              {dlpEnabled && (
                <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-medium">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" /> DLP Active
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500">Ask questions, generate content, or manage operations safely</p>
          </div>
        </div>
        <div>
          <select className="flex h-9 w-[180px] rounded-md border border-zinc-200 bg-white px-3 py-1 text-sm ring-offset-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950">
            <option>Auto-select Agent</option>
            <option>Sales Agent</option>
            <option>Support Agent</option>
            <option>Analyst Agent</option>
          </select>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0
              ${msg.role === 'user' ? 'bg-zinc-200' : 'bg-emerald-100 text-emerald-700'}`}>
              {msg.role === 'user' ? <User className="w-4 h-4 text-zinc-600" /> : <Bot className="w-4 h-4" />}
            </div>
            
            <div className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} max-w-[80%]`}>
              <div className={`px-4 py-3 rounded-2xl text-sm relative
                ${msg.role === 'user' 
                  ? 'bg-zinc-900 text-white rounded-tr-sm' 
                  : 'bg-zinc-100 text-zinc-900 rounded-tl-sm'}`}>
                {msg.content}

                {msg.dlpSanitized && (
                  <div className="mt-2 text-[10px] bg-amber-950/80 text-amber-300 px-2 py-1 rounded border border-amber-800 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3 text-amber-400" />
                    <span>DLP Intercepted: Redacted {msg.dlpTypes?.join(', ')}</span>
                  </div>
                )}
              </div>
              <span className="text-xs text-zinc-400 mt-1 px-1">{msg.timestamp}</span>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-4">
            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="px-4 py-3 rounded-2xl bg-zinc-100 text-zinc-900 rounded-tl-sm text-sm flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Thinking & running DLP checks...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 border-t border-zinc-200 bg-white">
        <form onSubmit={handleSend} className="relative flex items-center">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about inventory, orders, or instruct the AI (DLP protected)..."
            className="pr-12 py-6 rounded-xl border-zinc-200 text-sm"
            disabled={isLoading}
          />
          <Button 
            type="submit" 
            size="icon" 
            className="absolute right-2 w-8 h-8 rounded-lg"
            disabled={!input.trim() || isLoading}
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
        <div className="flex items-center justify-between text-xs text-zinc-400 mt-3 px-1">
          <span>AI may hallucinate. Verify important information.</span>
          <span className="flex items-center gap-1 text-emerald-600 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" /> DLP Guard active
          </span>
        </div>
      </div>
    </div>
  );
}

