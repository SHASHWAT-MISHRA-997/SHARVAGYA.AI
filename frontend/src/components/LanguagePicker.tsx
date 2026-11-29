'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { LANGUAGES, useI18n, type Language, type LanguageGroup } from '@/lib/i18n';

const TABS: { group: LanguageGroup; title: string }[] = [
  { group: 'indian', title: 'भारतीय भाषाएँ · Indian' },
  { group: 'international', title: 'International' },
];

/** Full picker with an Indian / International tab, used on the Manage page. */
export default function LanguagePicker() {
  const { language, setLanguage } = useI18n();
  const current = LANGUAGES.find((option) => option.code === language);
  const [tab, setTab] = useState<LanguageGroup>(current?.group ?? 'indian');

  useEffect(() => {
    if (current) setTab(current.group);
  }, [current]);

  return (
    <div>
      <div role="tablist" aria-label="Language groups" style={{ display: 'flex', gap: 6, padding: 4, borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-primary)', marginBottom: 12 }}>
        {TABS.map(({ group, title }) => (
          <button
            key={group}
            type="button"
            role="tab"
            aria-selected={tab === group}
            onClick={() => setTab(group)}
            className={tab === group ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ flex: 1, border: tab === group ? undefined : 'none' }}
          >
            {title}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Language" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
        {LANGUAGES.filter((option) => option.group === tab).map((option) => {
          const active = option.code === language;
          return (
            <button
              key={option.code}
              type="button"
              role="radio"
              aria-checked={active}
              lang={option.code}
              onClick={() => setLanguage(option.code as Language)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 12,
                cursor: 'pointer',
                textAlign: 'start',
                font: 'inherit',
                color: 'var(--text-primary)',
                background: active ? 'linear-gradient(120deg, rgba(34,211,238,0.16), rgba(109,124,255,0.12))' : 'var(--bg-hover)',
                border: `1px solid ${active ? 'rgba(34,211,238,0.55)' : 'var(--border-primary)'}`,
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600, fontSize: 14 }}>{option.native}</span>
                <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)' }}>{option.label}</span>
              </span>
              {active && <Check size={16} color="var(--accent-cyan)" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Compact selector for the sidebar. */
export function LanguageSelect() {
  const { language, setLanguage } = useI18n();
  return (
    <select
      className="input"
      value={language}
      onChange={(e) => setLanguage(e.target.value as Language)}
      aria-label="Language"
      style={{ height: 40, padding: '0 10px', fontSize: 13, width: '100%' }}
    >
      {TABS.map(({ group, title }) => (
        <optgroup key={group} label={title}>
          {LANGUAGES.filter((option) => option.group === group).map((option) => (
            <option key={option.code} value={option.code}>
              {option.native} — {option.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
