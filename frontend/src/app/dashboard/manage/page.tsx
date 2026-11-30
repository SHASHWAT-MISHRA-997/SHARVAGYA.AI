'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calculator, Languages, Mail, RefreshCw, Send, ShieldAlert, SlidersHorizontal, Tags, Timer, Trash2 } from 'lucide-react';
import { alertsAPI, eventsAPI, intelAPI, organizationsAPI, riskAPI, telegramAPI } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import LanguagePicker from '@/components/LanguagePicker';
import { getLiveUiPreferences, saveLiveUiPreferences, type LiveUiPreferences } from '@/lib/live-ui-preferences';
import { FormMessage } from '@/components/auth/AuthFields';
import { formatDateTime } from '@/lib/event-utils';

const INTERESTS: { key: string; en: string; hi: string }[] = [
  { key: 'geopolitics', en: 'Geopolitics', hi: 'भू-राजनीति' },
  { key: 'cybersecurity', en: 'Cybersecurity', hi: 'साइबर सुरक्षा' },
  { key: 'climate', en: 'Disasters & climate', hi: 'आपदा और जलवायु' },
  { key: 'health', en: 'Health', hi: 'स्वास्थ्य' },
  { key: 'defense', en: 'Defense', hi: 'रक्षा' },
  { key: 'economy', en: 'Economy', hi: 'अर्थव्यवस्था' },
  { key: 'energy', en: 'Energy', hi: 'ऊर्जा' },
  { key: 'supply_chain', en: 'Supply chain', hi: 'आपूर्ति शृंखला' },
  { key: 'technology', en: 'Technology', hi: 'प्रौद्योगिकी' },
];

const INTERVALS = [10, 15, 30, 60];

type Feedback = { kind: 'success' | 'error'; text: string } | null;
type TelegramState = { available: boolean; linked: boolean; enabled: boolean; min_priority: string; bot_username?: string | null };

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      style={{
        width: 46,
        height: 26,
        borderRadius: 999,
        border: '1px solid var(--border-strong)',
        background: checked ? 'var(--gradient-primary)' : 'var(--bg-input)',
        position: 'relative',
        cursor: 'pointer',
        flex: 'none',
        transition: 'background 0.2s',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 2,
          left: checked ? 22 : 2,
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: '#fff',
          boxShadow: 'var(--shadow-sm)',
          transition: 'left 0.2s var(--ease-out)',
        }}
      />
    </button>
  );
}

export default function ManagePage() {
  const { t, language } = useI18n();
  const [preferences, setPreferences] = useState<LiveUiPreferences | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);

  const [briefingEmail, setBriefingEmail] = useState<{ enabled: boolean; email_available: boolean } | null>(null);
  const [telegram, setTelegram] = useState<TelegramState | null>(null);
  const [telegramWaiting, setTelegramWaiting] = useState(false);
  const [telegramCommand, setTelegramCommand] = useState<{ command: string; botUrl: string } | null>(null);
  const [telegramCopied, setTelegramCopied] = useState(false);

  const copyTelegramCommand = async () => {
    if (!telegramCommand) return;
    try {
      await navigator.clipboard.writeText(telegramCommand.command);
      setTelegramCopied(true);
      window.setTimeout(() => setTelegramCopied(false), 2500);
    } catch {
      setTelegramCopied(false);
    }
  };

  const loadTelegram = () =>
    telegramAPI
      .state()
      .then((res) => {
        setTelegram(res.data);
        if (res.data?.linked) setTelegramWaiting(false);
      })
      .catch(() => setTelegram(null));

  useEffect(() => {
    void loadTelegram();
  }, []);

  // While the user is in Telegram, check every few seconds until linked (max 10 min).
  useEffect(() => {
    if (!telegramWaiting) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started > 600000) {
        setTelegramWaiting(false);
        return;
      }
      void loadTelegram();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [telegramWaiting]);

  const connectTelegram = async () => {
    // Open the tab synchronously (popup blockers), then cut its link back to this page.
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    try {
      const res = await telegramAPI.start();
      const url = String(res.data?.url || '');
      if (!url.startsWith('https://t.me/')) throw new Error('bad link');
      if (popup) popup.location.href = url;
      else window.location.href = url;
      const command = String(res.data?.command || '');
      const botUrl = String(res.data?.bot_url || '');
      setTelegramCommand(command.startsWith('/start ') && botUrl.startsWith('https://t.me/') ? { command, botUrl } : null);
      setTelegramWaiting(true);
    } catch (err: any) {
      popup?.close();
      const detail = err?.response?.data?.detail;
      setFeedback({ kind: 'error', text: typeof detail === 'string' ? detail : 'Could not start the Telegram connection. Please try again.' });
    }
  };

  const saveTelegram = async (enabled: boolean, minPriority: string) => {
    const previous = telegram;
    setTelegram((current) => (current ? { ...current, enabled, min_priority: minPriority } : current));
    try {
      setTelegram((await telegramAPI.update(enabled, minPriority)).data);
    } catch {
      setTelegram(previous);
      setFeedback({ kind: 'error', text: 'Could not save the Telegram setting. Please try again.' });
    }
  };

  const disconnectTelegram = async () => {
    try {
      setTelegram((await telegramAPI.disconnect()).data);
    } catch {
      setFeedback({ kind: 'error', text: 'Could not disconnect Telegram. Please try again.' });
    }
  };

  useEffect(() => {
    setPreferences(getLiveUiPreferences());
    intelAPI
      .briefingSubscription()
      .then((res) => setBriefingEmail(res.data))
      .catch(() => setBriefingEmail(null));
  }, []);

  const toggleBriefingEmail = async (enabled: boolean) => {
    const previous = briefingEmail;
    setBriefingEmail((current) => (current ? { ...current, enabled } : current));
    try {
      const res = await intelAPI.setBriefingSubscription(enabled, language);
      setBriefingEmail(res.data);
    } catch {
      setBriefingEmail(previous);
      setFeedback({ kind: 'error', text: 'Could not save the email setting. Please try again.' });
    }
  };

  const update = (patch: Partial<LiveUiPreferences>) => {
    setPreferences(saveLiveUiPreferences(patch));
  };

  const run = async (name: string, action: () => Promise<string>) => {
    setBusy(name);
    setFeedback(null);
    try {
      setFeedback({ kind: 'success', text: await action() });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setFeedback({ kind: 'error', text: typeof detail === 'string' ? detail : 'The action failed. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const syncNow = () =>
    run('sync', async () => {
      const res = await eventsAPI.liveSync({ force: true });
      setLastSync(res.data?.synced_at || new Date().toISOString());
      return res.data?.message || 'Official feeds synced.';
    });

  const recompute = () =>
    run('risk', async () => (await riskAPI.compute({})).data?.message || 'Risk scores recomputed.');

  const clearAlerts = () => {
    if (!window.confirm('Delete every alert in this workspace? This cannot be undone.')) return;
    void run('alerts', async () => {
      await alertsAPI.clearAll();
      return 'All alerts were deleted.';
    });
  };

  const clearWorkspace = () => {
    if (!window.confirm('Permanently delete ALL workspace data (events, risk scores, alerts, watchlists)? This cannot be undone.')) return;
    void run('workspace', async () => {
      const deleted = (await organizationsAPI.clearAllData()).data?.deleted || {};
      return `Deleted ${deleted.events || 0} events, ${deleted.risk_scores || 0} risk scores, ${deleted.alerts || 0} alerts and ${deleted.watchlists || 0} watchlists. The crawler will refill verified events automatically.`;
    });
  };

  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 0', borderBottom: '1px solid var(--border-primary)' } as const;
  const hint = { fontSize: 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.5 } as const;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('manage.title')}</h1>
          <p className="page-subtitle">{t('manage.subtitle')}</p>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <motion.section className="glass-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} aria-label={t('manage.preferences')}>
          <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <SlidersHorizontal size={17} color="var(--accent-cyan)" aria-hidden="true" /> {t('manage.preferences')}
          </h2>

          <div style={row}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Languages size={15} aria-hidden="true" /> {t('manage.language')}
              </div>
              <div style={hint}>{t('manage.languageHint')}</div>
              <div style={{ marginTop: 12 }}>
                <LanguagePicker />
              </div>
            </div>
          </div>

          {preferences && (
            <>
              {briefingEmail && briefingEmail.email_available && (
                <div style={row} id="briefing-email">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Mail size={15} aria-hidden="true" /> {t('brief.email')}
                    </div>
                    <div style={hint}>{t('brief.emailHint')}</div>
                  </div>
                  <Toggle checked={briefingEmail.enabled} onChange={(value) => void toggleBriefingEmail(value)} label={t('brief.email')} />
                </div>
              )}

              {telegram && telegram.available && (
                <div style={{ ...row, flexWrap: 'wrap' }} id="telegram-alerts">
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Send size={15} aria-hidden="true" /> {t('tg.title')}
                      {telegram.linked && <span className="badge badge-low" style={{ fontSize: 10.5 }}>{t('tg.connected')}</span>}
                    </div>
                    <div style={hint}>{telegramWaiting && !telegram.linked ? t('tg.waiting') : t('tg.hint')}</div>
                    {telegramWaiting && !telegram.linked && telegramCommand && (
                      <div className="tg-fallback">
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{t('tg.fallback')}</div>
                        <code className="tg-command">{telegramCommand.command}</code>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button type="button" className="btn btn-primary" style={{ fontSize: 12.5, padding: '6px 12px' }} onClick={() => void copyTelegramCommand()}>
                            {telegramCopied ? t('tg.copied') : t('tg.copy')}
                          </button>
                          <a className="btn btn-ghost" style={{ fontSize: 12.5, padding: '6px 12px' }} href={telegramCommand.botUrl} target="_blank" rel="noopener noreferrer">
                            {t('tg.openBot')}
                          </a>
                        </div>
                      </div>
                    )}
                    {telegram.linked && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                        <label htmlFor="tg-priority" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{t('tg.minPriority')}</label>
                        <select
                          id="tg-priority"
                          className="input"
                          style={{ width: 'auto', padding: '6px 10px', fontSize: 13 }}
                          value={telegram.min_priority}
                          onChange={(e) => void saveTelegram(telegram.enabled, e.target.value)}
                        >
                          <option value="critical">{t('tg.critical')}</option>
                          <option value="high">{t('tg.high')}</option>
                          <option value="medium">{t('tg.medium')}</option>
                        </select>
                        <button type="button" className="btn btn-ghost" style={{ fontSize: 12.5, padding: '6px 10px' }} onClick={() => void disconnectTelegram()}>
                          {t('tg.disconnect')}
                        </button>
                      </div>
                    )}
                  </div>
                  {telegram.linked ? (
                    <Toggle checked={telegram.enabled} onChange={(value) => void saveTelegram(value, telegram.min_priority)} label={t('tg.title')} />
                  ) : (
                    <button type="button" className="btn btn-primary" style={{ fontSize: 13 }} onClick={() => void connectTelegram()}>
                      <Send size={14} aria-hidden="true" /> {t('tg.connect')}
                    </button>
                  )}
                </div>
              )}

              <div style={row}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RefreshCw size={15} aria-hidden="true" /> {t('manage.autoRefresh')}
                  </div>
                  <div style={hint}>{t('manage.autoRefreshHint')}</div>
                </div>
                <Toggle checked={preferences.autoRefresh} onChange={(value) => update({ autoRefresh: value })} label={t('manage.autoRefresh')} />
              </div>

              <div style={row}>
                <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Timer size={15} aria-hidden="true" /> {t('manage.interval')}
                </div>
                <select
                  className="input"
                  style={{ width: 150, flex: 'none' }}
                  value={preferences.refreshSeconds}
                  onChange={(e) => update({ refreshSeconds: Number(e.target.value) })}
                  disabled={!preferences.autoRefresh}
                  aria-label={t('manage.interval')}
                >
                  {INTERVALS.map((seconds) => (
                    <option key={seconds} value={seconds}>{t('manage.seconds', { n: seconds })}</option>
                  ))}
                </select>
              </div>

              <div style={{ paddingTop: 14 }}>
                <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Tags size={15} aria-hidden="true" /> {t('manage.interests')}
                </div>
                <div style={hint}>{t('manage.interestsHint')}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  {INTERESTS.map((interest) => {
                    const active = preferences.selectedCategories.includes(interest.key);
                    return (
                      <button
                        key={interest.key}
                        type="button"
                        aria-pressed={active}
                        className={active ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                        onClick={() =>
                          update({
                            selectedCategories: active
                              ? preferences.selectedCategories.filter((key) => key !== interest.key)
                              : [...preferences.selectedCategories, interest.key],
                          })
                        }
                      >
                        {language === 'hi' ? interest.hi : interest.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </motion.section>

        <motion.section className="glass-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} aria-label={t('manage.actions')}>
          <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <ShieldAlert size={17} color="var(--accent-amber)" aria-hidden="true" /> {t('manage.actions')}
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" className="btn btn-primary btn-lg" onClick={syncNow} disabled={busy !== null}>
              {busy === 'sync' ? <span className="spinner" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
              {busy === 'sync' ? t('manage.syncing') : t('manage.syncNow')}
            </button>
            <p style={{ ...hint, marginTop: -2 }}>{t('dash.autoSync')}{lastSync ? ` · ${t('manage.lastSync')}: ${formatDateTime(lastSync)}` : ''}</p>
            <button type="button" className="btn btn-ghost" onClick={recompute} disabled={busy !== null}>
              {busy === 'risk' ? <span className="spinner" aria-hidden="true" /> : <Calculator size={16} aria-hidden="true" />} {t('manage.recompute')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={clearAlerts} disabled={busy !== null} style={{ color: 'var(--accent-amber)', borderColor: 'rgba(255,194,75,0.35)' }}>
              {busy === 'alerts' ? <span className="spinner" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} {t('manage.clearAlerts')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={clearWorkspace} disabled={busy !== null} style={{ color: 'var(--accent-rose)', borderColor: 'rgba(255,92,138,0.35)' }}>
              {busy === 'workspace' ? <span className="spinner" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} {t('manage.clearData')}
            </button>
          </div>
          {feedback && <FormMessage kind={feedback.kind}>{feedback.text}</FormMessage>}
        </motion.section>
      </div>
    </div>
  );
}
