'use client';

import { FormEvent, KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, ExternalLink, MessageCircle, Send, ShieldAlert, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { assistantAPI } from '@/lib/api';
import { safeExternalUrl } from '@/lib/safe-url';
import { useI18n } from '@/lib/i18n';

type ChatRole = 'user' | 'assistant';

type Source = {
  title?: string;
  url?: string;
  host?: string;
  category?: string;
  verified?: boolean;
  reason?: string;
};

type ChatMessage = {
  role: ChatRole;
  content: string;
  sources?: Source[];
  pending?: boolean;
};

type Memory = { id: string; kind: string; content: string };

const WELCOME =
  'Namaste! I remember our conversation and anything you ask me to keep — try "my name is …", "reply in Hinglish" or "remember that …". ' +
  'Paste any link and I will tell you whether it is the genuine site or a look-alike.';

const SUGGESTIONS = ['What are the latest official alerts?', 'Is reuters-news.co a real site?', 'What do you remember about me?'];

const CATEGORY_LABEL: Record<string, string> = {
  official: 'Official',
  trusted_media: 'Trusted news',
  reference: 'Reference',
  search: 'Search tool',
  unverified: 'Unverified',
};

function SourceChip({ source }: { source: Source }) {
  const href = safeExternalUrl(source.url);
  if (!href) return null;
  const verified = source.verified === true;
  const label = CATEGORY_LABEL[source.category || ''] || (verified ? 'Verified' : 'Unverified');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      title={source.reason || href}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 9px',
        borderRadius: 10,
        border: `1px solid ${verified ? 'rgba(46,242,166,0.35)' : 'var(--border-primary)'}`,
        background: verified ? 'rgba(46,242,166,0.06)' : 'var(--bg-hover)',
        fontSize: 12,
        color: 'var(--text-primary)',
        minWidth: 0,
      }}
    >
      {verified ? <ShieldCheck size={14} color="var(--accent-emerald)" style={{ flex: 'none' }} /> : <ShieldAlert size={14} color="var(--accent-amber)" style={{ flex: 'none' }} />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
        {source.title || source.host || href}
      </span>
      <span style={{ flex: 'none', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: verified ? 'var(--accent-emerald)' : 'var(--accent-amber)' }}>
        {label}
      </span>
      <ExternalLink size={12} style={{ flex: 'none', color: 'var(--text-muted)' }} />
    </a>
  );
}

export default function AssistantWidget() {
  const { language } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [memories, setMemories] = useState<Memory[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Restore the saved conversation the first time the panel opens.
  useEffect(() => {
    if (!isOpen || historyLoaded) return;
    let cancelled = false;
    assistantAPI
      .history()
      .then((res) => {
        if (!cancelled && Array.isArray(res.data)) {
          setMessages(res.data.map((m: ChatMessage) => ({ role: m.role, content: m.content })));
        }
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setHistoryLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [isOpen, historyLoaded]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
  }, [messages, isOpen, showMemory]);

  // Grow the message box with its text (one line up to ~5 lines), then scroll.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const max = 132;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
  }, [input, isOpen]);

  const loadMemories = useCallback(async () => {
    try {
      const res = await assistantAPI.memory();
      setMemories(Array.isArray(res.data) ? res.data : []);
    } catch {
      setMemories([]);
    }
  }, []);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    setInput('');
    setIsSending(true);
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }, { role: 'assistant', content: '', pending: true }]);

    try {
      const response = await assistantAPI.chat({
        message: trimmed,
        client_now_iso: new Date().toISOString(),
        client_tz_offset_minutes: new Date().getTimezoneOffset(),
        language,
      });
      const reply = String(response.data?.response || '').trim() || 'I could not generate a response right now.';
      const sources: Source[] = Array.isArray(response.data?.sources) ? response.data.sources : [];
      setMessages((prev) => [...prev.slice(0, -1), { role: 'assistant', content: reply, sources }]);
      if (response.data?.provider === 'memory' && showMemory) void loadMemories();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const status = err?.response?.status;
      const message =
        status === 429
          ? 'You are sending messages very quickly. Please wait a few seconds.'
          : typeof detail === 'string' && detail
            ? detail
            : 'The assistant is temporarily unavailable. Please try again.';
      setMessages((prev) => [...prev.slice(0, -1), { role: 'assistant', content: message }]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send(input);
    }
  };

  const clearConversation = async () => {
    try {
      await assistantAPI.clearHistory();
      setMessages([]);
    } catch {
      // keep the conversation visible if the server could not clear it
    }
  };

  const toggleMemory = () => {
    setShowMemory((open) => {
      if (!open) void loadMemories();
      return !open;
    });
  };

  const forget = async (id: string) => {
    try {
      await assistantAPI.deleteMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch {
      void loadMemories();
    }
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label="SHARVAGYA.AI assistant"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="assistant-panel"
            style={{
              position: 'fixed',
              background: 'var(--bg-glass)',
              backdropFilter: 'blur(22px) saturate(140%)',
              WebkitBackdropFilter: 'blur(22px) saturate(140%)',
              border: '1px solid var(--border-strong)',
              borderRadius: 20,
              boxShadow: 'var(--shadow-lg)',
              zIndex: 80,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <header
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderBottom: '1px solid var(--border-primary)',
                background: 'linear-gradient(110deg, rgba(109,124,255,0.16), rgba(34,211,238,0.12))',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="brand-mark" style={{ width: 30, height: 30, borderRadius: 9 }} aria-hidden="true">
                  <Sparkles size={15} color="#04101c" />
                </span>
                <div>
                  <strong style={{ fontSize: 14, display: 'block' }}>SHARVAGYA Assistant</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="live-dot" aria-hidden="true" style={{ width: 6, height: 6 }} /> Verified sources · remembers you
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" onClick={toggleMemory} className="btn btn-ghost btn-sm" aria-pressed={showMemory} title="What I remember" aria-label="What I remember" style={{ padding: 7 }}>
                  <Brain size={15} />
                </button>
                <button type="button" onClick={clearConversation} className="btn btn-ghost btn-sm" title="Clear conversation" aria-label="Clear conversation" style={{ padding: 7 }} disabled={!messages.length}>
                  <Trash2 size={15} />
                </button>
                <button type="button" onClick={() => setIsOpen(false)} className="btn btn-ghost btn-sm" aria-label="Close assistant" style={{ padding: 7 }}>
                  <X size={15} />
                </button>
              </div>
            </header>

            {showMemory && (
              <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-primary)', maxHeight: 180, overflowY: 'auto', background: 'var(--bg-hover)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                  Long-term memory
                </div>
                {memories.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Nothing saved yet. Say &quot;remember that …&quot;.</p>
                ) : (
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {memories.map((memory) => (
                      <li key={memory.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                        <span style={{ flex: 1 }}>{memory.content}</span>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => forget(memory.id)} aria-label={`Forget: ${memory.content}`} style={{ padding: 5 }}>
                          <X size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div ref={scrollRef} aria-live="polite" style={{ padding: 14, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {messages.length === 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-secondary)', padding: 12, borderRadius: 14, background: 'var(--bg-hover)', border: '1px solid var(--border-primary)' }}>
                    {WELCOME}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {SUGGESTIONS.map((suggestion) => (
                      <button key={suggestion} type="button" className="btn btn-ghost btn-sm" onClick={() => void send(suggestion)} disabled={isSending}>
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((item, index) => {
                const isUser = item.role === 'user';
                return (
                  <div key={`${item.role}-${index}`} style={{ alignSelf: isUser ? 'flex-end' : 'flex-start', maxWidth: '90%', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div
                      style={{
                        borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                        padding: '10px 13px',
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                        fontSize: 13.2,
                        lineHeight: 1.55,
                        background: isUser ? 'var(--gradient-primary)' : 'var(--bg-elevated)',
                        color: isUser ? '#04101c' : 'var(--text-primary)',
                        fontWeight: isUser ? 500 : 400,
                        border: isUser ? 'none' : '1px solid var(--border-primary)',
                      }}
                    >
                      {item.pending ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}>
                          <span className="spinner" style={{ width: 13, height: 13 }} aria-hidden="true" /> Checking verified sources…
                        </span>
                      ) : (
                        item.content
                      )}
                    </div>
                    {!isUser && item.sources && item.sources.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {item.sources.slice(0, 5).map((source, sourceIndex) => (
                          <SourceChip key={`${source.url}-${sourceIndex}`} source={source} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="assistant-composer">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask, or paste a link to check…"
                className="input assistant-input"
                rows={1}
                maxLength={4000}
                aria-label="Message the assistant"
              />
              <button type="submit" className="btn btn-primary assistant-send" disabled={!input.trim() || isSending} aria-label="Send message">
                {isSending ? <span className="spinner" aria-hidden="true" /> : <Send size={16} />}
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="btn btn-primary"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.95 }}
        style={{
          position: 'fixed',
          right: 20,
          bottom: 20,
          zIndex: 81,
          borderRadius: 999,
          width: 56,
          height: 56,
          display: 'grid',
          placeItems: 'center',
          padding: 0,
          boxShadow: '0 14px 34px -10px rgba(34,211,238,0.8)',
        }}
        aria-label={isOpen ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={20} /> : <MessageCircle size={21} />}
      </motion.button>
    </>
  );
}
