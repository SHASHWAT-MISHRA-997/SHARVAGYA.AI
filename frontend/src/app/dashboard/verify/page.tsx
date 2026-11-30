'use client';

import { FormEvent, useState } from 'react';
import { ExternalLink, Info, SearchCheck, ShieldCheck } from 'lucide-react';
import { intelAPI } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { safeExternalUrl } from '@/lib/safe-url';
import { formatDateTime } from '@/lib/event-utils';

type Review = { publisher: string; site: string; url: string; title: string; rating: string; date: string; domain_category: string };
type Claim = { text: string; claimant: string; date: string; reviews: Review[] };
type Result = { query: string; configured: boolean; claims: Claim[]; error?: string | null };

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Short ratings ("False") show as a badge; long explanations are cut at a word, never mid-word. */
function shortRating(rating: string): { badge: string; full: string | null } {
  const text = (rating || '').trim();
  if (text.length <= 60) return { badge: text || '—', full: null };
  const cut = text.slice(0, 60);
  const atWord = cut.slice(0, Math.max(cut.lastIndexOf(' '), 30)).replace(/[\s,.;:–-]+$/, '');
  return { badge: `${atWord}…`, full: text };
}

/** Published fact-checks about a claim. SHARVAGYA shows the publishers' ratings only. */
export default function VerifyPage() {
  const { t, language } = useI18n();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (q.length < 3 || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const res = await intelAPI.factCheck(q);
      setResult(res.data);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('verify.title')}</h1>
          <p className="page-subtitle">{t('verify.subtitle')}</p>
        </div>
      </div>

      <form onSubmit={search} className="glass-card verify-form" role="search">
        <SearchCheck size={18} color="var(--accent-cyan)" aria-hidden="true" />
        <input
          className="input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('verify.placeholder')}
          aria-label={t('verify.title')}
          maxLength={300}
          lang={language}
        />
        <button type="submit" className="btn btn-primary" disabled={loading || query.trim().length < 3}>
          {loading ? <span className="spinner" aria-hidden="true" /> : t('verify.search')}
        </button>
      </form>

      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '10px 4px 18px', display: 'flex', gap: 6, alignItems: 'center' }}>
        <Info size={13} aria-hidden="true" /> {t('verify.note')}
      </p>

      {failed && <p style={{ color: 'var(--accent-rose)', fontSize: 13 }}>{t('common.noData')}</p>}
      {result && !result.configured && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('common.noData')}</p>}
      {result?.error && <p style={{ color: 'var(--accent-amber)', fontSize: 13 }}>{result.error}</p>}
      {result && result.configured && !result.error && result.claims.length === 0 && (
        <div className="glass-card" style={{ padding: 18, fontSize: 13.5, color: 'var(--text-secondary)' }}>{t('verify.none')}</div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {result?.claims.map((claim, index) => (
          <article key={index} className="glass-card" style={{ padding: 18 }}>
            <p style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.5 }}>“{claim.text}”</p>
            {(claim.claimant || claim.date) && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                {claim.claimant && <>{t('verify.claimant')}: {claim.claimant}</>}
                {claim.claimant && claim.date && ' · '}
                {claim.date && formatDateTime(claim.date)}
              </p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {claim.reviews.map((review) => {
                const href = safeExternalUrl(review.url);
                const trusted = review.domain_category === 'official' || review.domain_category === 'trusted_media';
                const rating = shortRating(review.rating);
                return (
                  <div key={review.url} className="verify-review">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <ShieldCheck size={15} color={trusted ? 'var(--accent-emerald)' : 'var(--text-muted)'} aria-hidden="true" />
                      <strong style={{ fontSize: 13 }}>{review.publisher || hostOf(review.url)}</strong>
                      <span className="verify-rating">{t('verify.rating')}: {rating.badge}</span>
                      {review.date && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{formatDateTime(review.date)}</span>}
                    </div>
                    {rating.full && <p className="verify-rating-full">{rating.full}</p>}
                    {review.title && <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>{review.title}</p>}
                    {href && (
                      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="auth-link" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 6 }}>
                        <ExternalLink size={12} aria-hidden="true" /> {hostOf(href)}
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
