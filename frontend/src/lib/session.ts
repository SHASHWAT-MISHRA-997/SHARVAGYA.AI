/**
 * Single place that reads/writes the signed-in session.
 * Only the access token and the public profile are stored; passwords and
 * Google credentials are never persisted in the browser.
 */

export const TOKEN_KEY = 'sharvagya_token';
export const USER_KEY = 'sharvagya_user';

export type SessionPayload = {
  access_token: string;
  user: unknown;
  organization: unknown;
};

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return storage()?.getItem(TOKEN_KEY) ?? null;
}

export function hasSession(): boolean {
  return Boolean(getToken());
}

export function getStoredUser<T = { user?: any; organization?: any }>(): T | null {
  const raw = storage()?.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveSession(data: SessionPayload): void {
  const store = storage();
  if (!store) return;
  store.setItem(TOKEN_KEY, data.access_token);
  store.setItem(USER_KEY, JSON.stringify({ user: data.user, organization: data.organization }));
}

export function clearSession(): void {
  const store = storage();
  if (!store) return;
  store.removeItem(TOKEN_KEY);
  store.removeItem(USER_KEY);
}

/** Only allow redirects to our own pages (prevents open-redirect phishing). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return '/dashboard';
  }
  return next;
}

/** Turn an API error into a clear, user-facing sentence. */
export function describeAuthError(err: any, fallback: string): string {
  if (!err?.response) {
    return 'Cannot reach the SHARVAGYA.AI server. Check your internet connection and try again.';
  }
  const status = err.response.status;
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.';
  if (status === 401) return 'Incorrect email or password.';
  const detail = err.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg).replace(/^Value error, /, '');
  return fallback;
}
