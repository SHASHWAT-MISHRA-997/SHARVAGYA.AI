'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ExternalLink, Flame, Gauge, MapPin, Minus, Tent, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { intelAPI } from '@/lib/api';
import { useI18n, useTimeAgo } from '@/lib/i18n';
import { safeExternalUrl } from '@/lib/safe-url';
import { CHART_TOOLTIP_LABEL_STYLE, CHART_TOOLTIP_STYLE } from '@/lib/chart-theme';
import { buildCoordinateMapsUrl, formatDateTime, formatSourceLabel, sanitizeStoredText } from '@/lib/event-utils';

type TimelineEvent = {
  id: string; title: string; event_type: string; severity: number; event_date?: string; source_url?: string;
  location?: string | null; latitude?: number | null; longitude?: number | null;
};
type Profile = {
  country: string;
  generated_at: string;
  risk: null | { index: number; band: 'low' | 'elevated' | 'high' | 'severe'; trend: 'rising' | 'falling' | 'steady'; event_count: number; last_24h: number };
  rank: number | null;
  ranked_countries: number;
  days: { date: string; count: number; max_severity: number }[];
  types: Record<string, number>;
  timeline: TimelineEvent[];
  displacement: null | { year: number; refugees: number; asylum_seekers: number; idps: number; source: string; source_url: string; api_url: string };
  wildfires: null | { iso3: string; window_hours: number; detections: number; high_confidence: number; max_frp: number; latest: string | null; source: string; source_url: string };
  wildfires_available: boolean;
  method: string;
};

const BAND_COLOR = { severe: 'var(--accent-rose)', high: 'var(--accent-amber)', elevated: 'var(--accent-indigo)', low: 'var(--accent-emerald)' } as const;
const TREND_ICON = { rising: TrendingUp, falling: TrendingDown, steady: Minus };

function severityColor(severity: number): string {
  if (severity >= 8) return '#ff5c8a';
  if (severity >= 6) return '#ffc24b';
  if (severity >= 4) return '#6d7cff';
  return '#2ef2a6';
}

export default function CountryProfilePage() {
  const params = useParams<{ name: string }>();
  const name = decodeURIComponent(String(params?.name || ''));
  const { t, locale } = useI18n();
  const timeAgo = useTimeAgo();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setProfile(null);
    setError(false);
    intelAPI
      .country(name)
      .then((res) => !cancelled && setProfile(res.data))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [name]);

  const number = useMemo(() => new Intl.NumberFormat(locale || 'en'), [locale]);
  const chartDays = useMemo(() => (profile?.days || []).map((d) => ({ ...d, label: d.date.slice(5) })), [profile]);

  if (error) {
    return (
      <div className="glass-card" style={{ padding: 24 }}>
        <p style={{ color: 'var(--text-secondary)' }}>{t('common.noData')}</p>
        <Link href="/dashboard/analytics" className="auth-link">← {t('nav.analytics')}</Link>
      </div>
    );
  }

  if (!profile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="skeleton" style={{ height: 60 }} />
        <div className="grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 110 }} />)}</div>
        <div className="skeleton" style={{ height: 260 }} />
      </div>
    );
  }

  const risk = profile.risk;
  const Trend = risk ? TREND_ICON[risk.trend] : Minus;
  const disp = profile.displacement;
  const fires = profile.wildfires;

  return (
    <div>
      <div className="page-header">
        <div>
          <Link href="/dashboard/analytics" className="auth-link" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <ArrowLeft size={14} aria-hidden="true" /> {t('nav.analytics')}
          </Link>
          <h1 className="page-title">{profile.country}</h1>
          <p className="page-subtitle">{t('country.profile')} · {t('common.updated')} {timeAgo(profile.generated_at)}</p>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="metric-card">
          <span className="metric-label">Country Risk Index</span>
          {risk ? (
            <span className="metric-value" style={{ color: BAND_COLOR[risk.band] }}>{risk.index}<span style={{ fontSize: 16, color: 'var(--text-muted)' }}>/100</span></span>
          ) : (
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t('country.noIndex')}</span>
          )}
          {risk && <span style={{ fontSize: 12, color: BAND_COLOR[risk.band], textTransform: 'capitalize', display: 'inline-flex', alignItems: 'center', gap: 5 }}><Trend size={14} aria-hidden="true" /> {risk.band} · {risk.trend}</span>}
        </div>
        <div className="metric-card">
          <span className="metric-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Gauge size={14} aria-hidden="true" /> Rank</span>
          <span className="metric-value">{profile.rank ? `#${profile.rank}` : '—'}</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>of {profile.ranked_countries}</span>
        </div>
        <div className="metric-card">
          <span className="metric-label">{t('dash.kpi.events24h')}</span>
          <span className="metric-value" style={{ color: 'var(--accent-cyan)' }}>{risk ? risk.last_24h : 0}</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>7 d: {risk ? risk.event_count : 0}</span>
        </div>
        <div className="metric-card">
          <span className="metric-label">{t('country.timeline')}</span>
          <span className="metric-value" style={{ color: 'var(--accent-indigo)' }}>{profile.timeline.length}</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{Object.keys(profile.types).map(formatSourceLabel).join(' · ') || '—'}</span>
        </div>
      </div>

      <div className="country-grid">
        <section className="glass-card" style={{ padding: 18 }} aria-label={t('country.timeline')}>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>{t('country.timeline')}</h2>
          <div style={{ height: 180 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartDays} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} interval={4} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={CHART_TOOLTIP_LABEL_STYLE} cursor={{ fill: 'rgba(120,140,255,0.08)' }}
                  formatter={(value: any, _n: any, item: any) => [`${value} · max ${item?.payload?.max_severity}/10`, t('dash.kpi.events24h').split('·')[0].trim()]} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {chartDays.map((d) => <Cell key={d.date} fill={severityColor(d.max_severity)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {profile.timeline.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 14 }}>{t('dash.empty')}</p>
          ) : (
            <ol className="country-timeline">
              {profile.timeline.map((event) => {
                const source = safeExternalUrl(event.source_url);
                const maps = event.latitude != null && event.longitude != null ? buildCoordinateMapsUrl(event.latitude, event.longitude) : null;
                return (
                  <li key={event.id}>
                    <span className="country-timeline-dot" style={{ borderColor: severityColor(event.severity), color: severityColor(event.severity) }}>{event.severity}</span>
                    <div style={{ minWidth: 0 }}>
                      <Link href={`/dashboard/events?event=${event.id}`} style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.4 }}>{sanitizeStoredText(event.title)}</Link>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        {[formatDateTime(event.event_date), event.location, formatSourceLabel(event.event_type)].filter(Boolean).join(' · ')}
                      </div>
                      <div style={{ display: 'flex', gap: 12, marginTop: 5, flexWrap: 'wrap' }}>
                        {source && <a href={source} target="_blank" rel="noopener noreferrer nofollow" className="auth-link" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}><ExternalLink size={12} aria-hidden="true" /> {t('common.openSource')}</a>}
                        {maps && <a href={maps} target="_blank" rel="noopener noreferrer nofollow" className="auth-link" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={12} aria-hidden="true" /> {t('common.openMaps')}</a>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="glass-card" style={{ padding: 18 }} aria-label={t('country.displacement')}>
            <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Tent size={16} color="var(--accent-amber)" aria-hidden="true" /> {t('country.displacement')}
            </h2>
            {disp ? (
              <>
                <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 12 }}>{disp.year} · {disp.source}</p>
                {[
                  { label: t('country.refugees'), value: disp.refugees, icon: Users },
                  { label: t('country.idps'), value: disp.idps, icon: Tent },
                  { label: t('country.asylum'), value: disp.asylum_seekers, icon: Users },
                ].map((row) => (
                  <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--border-primary)' }}>
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 7 }}><row.icon size={14} aria-hidden="true" /> {row.label}</span>
                    <strong style={{ fontFamily: 'var(--font-display)', fontSize: 17 }}>{number.format(row.value)}</strong>
                  </div>
                ))}
                <a href={safeExternalUrl(disp.source_url) || '#'} target="_blank" rel="noopener noreferrer nofollow" className="auth-link" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 10 }}>
                  <ExternalLink size={12} aria-hidden="true" /> unhcr.org
                </a>
              </>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 8 }}>{t('common.noData')}</p>
            )}
          </section>

          {profile.wildfires_available && (
            <section className="glass-card" style={{ padding: 18 }} aria-label={t('country.fires')}>
              <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Flame size={16} color="var(--accent-rose)" aria-hidden="true" /> {t('country.fires')}
              </h2>
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 12 }}>{t('country.firesHint')}</p>
              {fires ? (
                <>
                  {[
                    { label: t('country.fires'), value: number.format(fires.detections) },
                    { label: t('country.firesHigh'), value: number.format(fires.high_confidence) },
                    { label: 'Max FRP (MW)', value: number.format(fires.max_frp) },
                  ].map((row) => (
                    <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--border-primary)' }}>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{row.label}</span>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 17 }}>{row.value}</strong>
                    </div>
                  ))}
                  {fires.latest && <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>{t('common.updated')} {formatDateTime(fires.latest)}</p>}
                  <a href={safeExternalUrl(fires.source_url) || '#'} target="_blank" rel="noopener noreferrer nofollow" className="auth-link" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 10 }}>
                    <ExternalLink size={12} aria-hidden="true" /> {fires.source}
                  </a>
                </>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t('common.noData')}</p>
              )}
            </section>
          )}

          <section className="glass-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: 'var(--text-secondary)' }}>Method</h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>{profile.method}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
