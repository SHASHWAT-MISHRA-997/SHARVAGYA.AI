'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Activity, AlertTriangle, ArrowRight, Flame, Globe2, Map as MapIcon, MapPin, Radio } from 'lucide-react';
import { dashboardAPI, eventsAPI } from '@/lib/api';
import { hasSession } from '@/lib/session';
import { useI18n, useTimeAgo } from '@/lib/i18n';
import { getLiveUiPreferences } from '@/lib/live-ui-preferences';
import BriefingCard from '@/components/BriefingCard';
import {
  formatDateTime,
  formatLocation,
  formatSourceLabel,
  getCountryDisplayName,
  getEventCoordinates,
  getEventSourceLabel,
  inferInterestCategories,
  isOfficialSource,
  sanitizeStoredText,
} from '@/lib/event-utils';

// Leaflet touches `window`, so the map renders on the client only.
const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: 420 }} />,
});

// three.js / globe.gl are only downloaded when the 3D globe is opened.
const GlobeView = dynamic(() => import('@/components/GlobeView'), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: 420 }} />,
});

const DAY_MS = 24 * 60 * 60 * 1000;
const VIEW_KEY = 'sharvagya_map_view';

function eventTime(event: any): number {
  const value = event.event_date || event.created_at;
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(time) ? 0 : time;
}

function severityTone(severity: number): string {
  if (severity >= 8) return 'var(--accent-rose)';
  if (severity >= 6) return 'var(--accent-amber)';
  if (severity >= 4) return 'var(--accent-indigo)';
  return 'var(--accent-emerald)';
}

export default function DashboardPage() {
  const { t } = useI18n();
  const timeAgo = useTimeAgo();
  const [stats, setStats] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshSeconds, setRefreshSeconds] = useState(15);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [interests, setInterests] = useState<string[]>([]);
  const [view, setView] = useState<'map' | 'globe'>('map');

  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === 'globe') setView('globe');
    } catch {
      // storage unavailable: keep the flat map
    }
  }, []);

  const chooseView = (next: 'map' | 'globe') => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // ignore
    }
  };

  const load = useCallback(async () => {
    if (!hasSession()) return;
    const [statsRes, eventsRes] = await Promise.allSettled([
      dashboardAPI.getStats(),
      eventsAPI.list({ page_size: 200 }),
    ]);
    if (statsRes.status === 'fulfilled') setStats(statsRes.value.data);
    if (eventsRes.status === 'fulfilled') setEvents(eventsRes.value.data.events || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    const preferences = getLiveUiPreferences();
    setAutoRefresh(preferences.autoRefresh);
    setRefreshSeconds(preferences.refreshSeconds);
    setInterests(preferences.selectedCategories);
  }, []);

  useEffect(() => {
    void load();
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, refreshSeconds * 1000);
    return () => window.clearInterval(id);
  }, [load, autoRefresh, refreshSeconds]);

  const verified = useMemo(
    () =>
      events
        .filter((event) => isOfficialSource(event))
        // Interest categories chosen in Manage narrow what the overview shows.
        .filter((event) => interests.length === 0 || inferInterestCategories(event).some((category) => interests.includes(category)))
        .sort((a, b) => eventTime(b) - eventTime(a)),
    [events, interests],
  );

  const kpis = useMemo(() => {
    const now = Date.now();
    const last24h = verified.filter((event) => now - eventTime(event) <= DAY_MS).length;
    const countries = new Set(verified.map((event) => (event.country || '').trim().toLowerCase()).filter(Boolean)).size;
    const maxSeverity = verified.reduce((max, event) => Math.max(max, Number(event.severity) || 0), 0);
    return [
      { label: t('dash.kpi.events24h'), value: last24h, icon: Activity, color: 'var(--accent-cyan)', href: '/dashboard/events' },
      { label: t('dash.kpi.countries'), value: countries, icon: Globe2, color: 'var(--accent-indigo)', href: '/dashboard/events' },
      { label: t('dash.kpi.alerts'), value: stats?.active_alerts ?? 0, icon: AlertTriangle, color: 'var(--accent-rose)', href: '/dashboard/alerts' },
      { label: t('dash.kpi.maxSeverity'), value: maxSeverity ? `${maxSeverity}/10` : '—', icon: Flame, color: 'var(--accent-amber)', href: '/dashboard/analytics' },
    ];
  }, [verified, stats, t]);

  const mapEvents = useMemo(
    () =>
      verified
        .map((event) => {
          const { latitude, longitude } = getEventCoordinates(event);
          if (latitude == null || longitude == null) return null;
          return {
            id: event.id,
            lat: latitude,
            lng: longitude,
            title: sanitizeStoredText(event.title) || 'Event',
            severity: Number(event.severity) || 1,
            type: event.event_type,
            country: event.country,
            region: event.region,
            city: event.city,
            source: getEventSourceLabel(event),
            sourceUrl: event.source_url,
            sourceStatus: event.source_status,
            detailHref: `/dashboard/events?event=${event.id}`,
            detailAvailable: true,
            publishedAt: event.raw_data?.published_at,
            eventDate: event.event_date,
            createdAt: event.created_at,
            ingestedAt: event.ingested_at,
            updatedAt: event.updated_at,
          };
        })
        .filter(Boolean) as any[],
    [verified],
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('dash.title')}</h1>
          <p className="page-subtitle">{t('dash.subtitle')}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
          <span className="live-dot" aria-hidden="true" />
          <span>
            <strong style={{ color: 'var(--accent-emerald)' }}>{t('common.live')}</strong> · {t('dash.autoSync')}
            {stats?.generated_at && <> · {t('common.updated')} {timeAgo(stats.generated_at)}</>}
          </span>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 20 }}>
        {kpis.map((kpi, index) => (
          <motion.div key={kpi.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06, duration: 0.4 }}>
            <Link href={kpi.href} className="metric-card" style={{ display: 'flex', height: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="metric-label">{kpi.label}</span>
                <kpi.icon size={18} color={kpi.color} aria-hidden="true" />
              </div>
              {loading ? <span className="skeleton" style={{ height: 34, width: 70 }} /> : <span className="metric-value" style={{ color: kpi.color }}>{kpi.value}</span>}
            </Link>
          </motion.div>
        ))}
      </div>

      <BriefingCard />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.65fr) minmax(0, 1fr)', gap: 16 }} className="dash-grid">
        <section className="glass-card" style={{ padding: 18 }} aria-label={t('dash.map')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <MapPin size={17} color="var(--accent-cyan)" aria-hidden="true" /> {t('dash.map')}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{t('dash.mapHint')}</span>
              <div className="view-toggle" role="tablist" aria-label={t('dash.map')}>
                <button type="button" role="tab" aria-selected={view === 'map'} className={view === 'map' ? 'active' : ''} onClick={() => chooseView('map')}>
                  <MapIcon size={13} aria-hidden="true" /> {t('map.flat')}
                </button>
                <button type="button" role="tab" aria-selected={view === 'globe'} className={view === 'globe' ? 'active' : ''} onClick={() => chooseView('globe')}>
                  <Globe2 size={13} aria-hidden="true" /> {t('map.globe')}
                </button>
              </div>
            </div>
          </div>
          <div style={{ height: 420, borderRadius: 14, overflow: 'hidden', background: view === 'globe' ? 'radial-gradient(circle at 50% 45%, rgba(34,211,238,0.10), transparent 62%)' : undefined }}>
            {view === 'globe' ? <GlobeView events={mapEvents} /> : <MapView events={mapEvents} />}
          </div>
        </section>

        <section className="glass-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', minHeight: 0 }} aria-label={t('dash.latest')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Radio size={17} color="var(--accent-emerald)" aria-hidden="true" /> {t('dash.latest')}
            </h2>
            <Link href="/dashboard/events" className="auth-link" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {t('common.viewAll')} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 58 }} />)}
            </div>
          ) : verified.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13.5, lineHeight: 1.6, padding: '24px 4px' }}>{t('dash.empty')}</p>
          ) : (
            <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', maxHeight: 420, paddingRight: 4 }}>
              {verified.slice(0, 8).map((event) => {
                const severity = Number(event.severity) || 0;
                const place = formatLocation(event);
                return (
                  <li key={event.id}>
                    <Link
                      href={`/dashboard/events?event=${event.id}`}
                      style={{ display: 'flex', gap: 12, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border-primary)', background: 'var(--bg-hover)' }}
                    >
                      <span style={{ flex: 'none', width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, color: severityTone(severity), border: `1px solid ${severityTone(severity)}` }} title={`${t('common.severity')} ${severity}/10`}>
                        {severity}
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {sanitizeStoredText(event.title)}
                        </span>
                        <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                          {[place !== 'Location not available' ? place : getCountryDisplayName(event.country), formatSourceLabel(event.event_type), timeAgo(event.event_date || event.created_at)]
                            .filter((part) => part && part !== 'Not available')
                            .join(' · ')}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
          {stats?.generated_at && (
            <p style={{ marginTop: 'auto', paddingTop: 12, fontSize: 11, color: 'var(--text-muted)' }}>
              {t('common.updated')}: {formatDateTime(stats.generated_at)}
            </p>
          )}
        </section>
      </div>
      <style>{`@media (max-width: 1100px) { .dash-grid { grid-template-columns: minmax(0, 1fr) !important; } }`}</style>
    </div>
  );
}
