import type { CSSProperties } from 'react';

/** Shared, theme-aware Recharts tooltip styling (follows light/dark tokens). */
export const CHART_TOOLTIP_STYLE: CSSProperties = {
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border-strong)',
  borderRadius: 12,
  color: 'var(--text-primary)',
  boxShadow: 'var(--shadow-lg)',
  fontSize: 12.5,
};

export const CHART_TOOLTIP_LABEL_STYLE: CSSProperties = { color: 'var(--text-secondary)', fontWeight: 600 };
