'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Globe2, Info, Layers, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { intelAPI } from '@/lib/api';
import { useI18n, useTimeAgo } from '@/lib/i18n';
import { formatSourceLabel, sanitizeStoredText } from '@/lib/event-utils';

type CountryEvent = { id: string; title: string; event_type: string; severity: number; event_date?: string };
type CountryRisk = {
  country: string;
  index: number;
  band: 'low' | 'elevated' | 'high' | 'severe';
  event_count: number;
  last_24h: number;
  trend: 'rising' | 'falling' | 'steady';
  top_types: string[];
  top_events: CountryEvent[];
};
type Convergence = { country: string; event_types: string[]; event_count: number; max_severity: number; events: CountryEvent[] };

const BAND_COLOR: Record<CountryRisk['band'], string> = {
  severe: 'var(--accent-rose)',
  high: 'var(--accent-amber)',
  elevated: 'var(--accent-indigo)',
  low: 'var(--accent-emerald)',
};

const TREND_ICON = { rising: TrendingUp, falling: TrendingDown, steady: Minus };

export default function CountryRiskPanel({ refreshSeconds = 60 }: { refreshSeconds?: number }) {
  const { t } = useI18n();
  const timeAgo = useTimeAgo();
  const [countries, setCountries] = useState<CountryRisk[]>([]);
  const [convergence, setConvergence] = useState<Convergence[]>([]);
  const [method, setMethod] = useState('');
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showMethod, setShowMethod] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await intelAPI.countries();
      setCountries(res.data?.countries || []);
      setConvergence(res.data?.convergence || []);
      setMethod(res.data?.method || '');
      setGeneratedAt(res.data?.generated_at || null);
    } catch {
      // keep the last good data on a transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => document.visibilityState === 'visible' && void load(), refreshSeconds * 1000);
    return () => window.clearInterval(id);
  }, [load, refreshSeconds]);

  return (
    <div className="grid-2" style={{ marginBottom: 24, alignItems: 'start' }}>
      <section className="glass-card" aria-label="Country Risk Index">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Globe2 size={17} color="var(--accent-cyan)" aria-hidden="true" /> Country Risk Index
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMethod((v) => !v)} aria-expanded={showMethod} aria-label="How the index is calculated" style={{ padding: 6 }}>
            <Info size={14} />
          </button>
        </div>
        {showMethod && (
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 12, padding: 10, borderRadius: 10, background: 'var(--bg-hover)' }}>
            {method} Bands: 0–24 low · 25–49 elevated · 50–74 high · 75–100 severe. Only countries named by the official source are scored.
          </p>
        )}

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 46 }} />)}
          </div>
        ) : countries.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: '16px 0' }}>No country has verified events in the last 7 days.</p>
        ) : (
          <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {countries.slice(0, 12).map((country) => {
              const Trend = TREND_ICON[country.trend];
              const color = BAND_COLOR[country.band];
              const open = expanded === country.country;
              return (
                <li key={country.country}>
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : country.country)}
                    aria-expanded={open}
                    style={{ width: '100%', display: 'grid', gridTemplateColumns: '44px 1fr auto', alignItems: 'center', gap: 12, padding: '8px 10px', borderRadius: 12, border: '1px solid var(--border-primary)', background: 'var(--bg-hover)', color: 'var(--text-primary)', font: 'inherit', cursor: 'pointer', textAlign: 'start' }}
                  >
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18, color }}>{country.index}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 600, fontSize: 13.5 }}>{country.country}</span>
                      <span style={{ display: 'block', height: 4, borderRadius: 4, marginTop: 6, background: 'var(--border-primary)', overflow: 'hidden' }}>
                        <span style={{ display: 'block', height: '100%', width: `${country.index}%`, background: color, borderRadius: 4 }} />
                      </span>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {country.event_count} {country.event_count === 1 ? 'event' : 'events'}
                      <Trend size={14} color={country.trend === 'rising' ? 'var(--accent-rose)' : country.trend === 'falling' ? 'var(--accent-emerald)' : 'var(--text-muted)'} aria-label={country.trend} />
                    </span>
                  </button>
                  {open && (
                    <ul style={{ listStyle: 'none', margin: '6px 0 4px 56px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {country.top_events.map((event) => (
                        <li key={event.id} style={{ fontSize: 12.5 }}>
                          <Link href={`/dashboard/events?event=${event.id}`} className="auth-link" style={{ fontWeight: 500 }}>
                            {sanitizeStoredText(event.title)}
                          </Link>
                          <span style={{ color: 'var(--text-muted)' }}> · {event.severity}/10 · {timeAgo(event.event_date)}</span>
                        </li>
                      ))}
                      <li style={{ marginTop: 4 }}>
                        <Link href={`/dashboard/country/${encodeURIComponent(country.country)}`} className="btn btn-ghost btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Globe2 size={13} aria-hidden="true" /> {t('country.open')}
                        </Link>
                      </li>
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {generatedAt && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>Computed {timeAgo(generatedAt)}</p>}
      </section>

      <section className="glass-card" aria-label="Convergence signals">
        <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <Layers size={17} color="var(--accent-amber)" aria-hidden="true" /> Convergence signals
        </h2>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: 12 }}>
          Raised when one country has two or more different kinds of verified events (for example conflict and disaster) within 48 hours.
        </p>
        {loading ? (
          <div className="skeleton" style={{ height: 90 }} />
        ) : convergence.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', padding: 12, borderRadius: 12, background: 'var(--bg-hover)', border: '1px solid var(--border-primary)' }}>
            No convergence right now — no country currently has multiple kinds of verified events in the last 48 hours.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {convergence.map((signal) => (
              <div key={signal.country} style={{ padding: 12, borderRadius: 12, border: '1px solid rgba(255,194,75,0.35)', background: 'rgba(255,194,75,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                  <Link href={`/dashboard/country/${encodeURIComponent(signal.country)}`} className="auth-link" style={{ fontSize: 14, fontWeight: 700 }}>{signal.country}</Link>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{signal.event_count} {signal.event_count === 1 ? 'event' : 'events'} · max {signal.max_severity}/10</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
                  {signal.event_types.map((type) => <span key={type} className="badge badge-high">{formatSourceLabel(type)}</span>)}
                </div>
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {signal.events.map((event) => (
                    <li key={event.id} style={{ fontSize: 12.5 }}>
                      <Link href={`/dashboard/events?event=${event.id}`} className="auth-link" style={{ fontWeight: 500 }}>{sanitizeStoredText(event.title)}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
