'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Mail, Newspaper, ShieldCheck } from 'lucide-react';
import { intelAPI } from '@/lib/api';
import { useI18n, useTimeAgo } from '@/lib/i18n';
import { safeExternalUrl } from '@/lib/safe-url';
import { sanitizeStoredText } from '@/lib/event-utils';

type Source = { title: string; url: string; event_id: string };
type Point = { text: string; sources: Source[] };
type Briefing = { generated_at: string; event_count: number; points: Point[] };

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Today's briefing: a few cited points from the last 24 hours of verified events. */
export default function BriefingCard() {
  const { t, language } = useI18n();
  const timeAgo = useTimeAgo();
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await intelAPI.briefing(language);
      setBriefing(res.data);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="glass-card" style={{ padding: 18, marginBottom: 20 }} aria-label={t('brief.title')}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Newspaper size={17} color="var(--accent-violet, var(--accent-indigo))" aria-hidden="true" /> {t('brief.title')}
          </h2>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
            {t('brief.subtitle')}
            {briefing?.generated_at && <> · {t('common.updated')} {timeAgo(briefing.generated_at)}</>}
          </p>
        </div>
        <Link href="/dashboard/manage#briefing-email" className="btn btn-ghost btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Mail size={14} aria-hidden="true" /> {t('brief.email')}
        </Link>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 22 }} />)}
        </div>
      ) : failed || !briefing ? (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {t('common.noData')}{' '}
          <button type="button" className="auth-link" onClick={() => void load()} style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' }}>
            {t('common.refresh')}
          </button>
        </p>
      ) : briefing.points.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t('brief.empty')}</p>
      ) : (
        <ol className="briefing-points">
          {briefing.points.map((point, index) => (
            <li key={index}>
              <p style={{ fontSize: 13.5, lineHeight: 1.6 }}>{sanitizeStoredText(point.text)}</p>
              {point.sources.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {point.sources.slice(0, 3).map((source) => {
                    const href = safeExternalUrl(source.url);
                    if (!href) return null;
                    return (
                      <a key={source.event_id} href={href} target="_blank" rel="noopener noreferrer nofollow" className="briefing-source" title={sanitizeStoredText(source.title)}>
                        <ShieldCheck size={12} color="var(--accent-emerald)" aria-hidden="true" />
                        <span>{hostOf(href)}</span>
                        <span className="briefing-source-tag">{t('common.official')}</span>
                        <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
