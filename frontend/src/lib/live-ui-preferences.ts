/**
 * Per-browser screen preferences set on the Manage page and read by every
 * dashboard page. (Language lives in lib/i18n.tsx.)
 */

export type LiveUiPreferences = {
  autoRefresh: boolean;
  refreshSeconds: number;
  selectedCategories: string[];
};

const STORAGE_KEY = 'sharvagya_live_ui_preferences_v2';
const ALLOWED_REFRESH_SECONDS = new Set([10, 15, 30, 60]);
const ALLOWED_CATEGORIES = new Set([
  'geopolitics',
  'cybersecurity',
  'technology',
  'innovation',
  'economy',
  'health',
  'climate',
  'supply_chain',
  'defense',
  'energy',
  'other',
]);

const DEFAULT_PREFERENCES: LiveUiPreferences = {
  autoRefresh: true,
  refreshSeconds: 15,
  selectedCategories: [],
};

function sanitizePreferences(input: Partial<LiveUiPreferences> | null | undefined): LiveUiPreferences {
  const seconds = Number(input?.refreshSeconds);
  return {
    autoRefresh: typeof input?.autoRefresh === 'boolean' ? input.autoRefresh : DEFAULT_PREFERENCES.autoRefresh,
    refreshSeconds: ALLOWED_REFRESH_SECONDS.has(seconds) ? seconds : DEFAULT_PREFERENCES.refreshSeconds,
    selectedCategories: Array.isArray(input?.selectedCategories)
      ? Array.from(new Set(input.selectedCategories.filter((c): c is string => typeof c === 'string' && ALLOWED_CATEGORIES.has(c))))
      : DEFAULT_PREFERENCES.selectedCategories,
  };
}

export function getLiveUiPreferences(): LiveUiPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? sanitizePreferences(JSON.parse(stored)) : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveLiveUiPreferences(patch: Partial<LiveUiPreferences>): LiveUiPreferences {
  const next = sanitizePreferences({ ...getLiveUiPreferences(), ...patch });
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: preferences still apply for this visit
  }
  return next;
}
