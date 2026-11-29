'use client';

import { useEffect, useRef, useState } from 'react';

type GoogleButtonText = 'signin_with' | 'signup_with' | 'continue_with' | 'signin';

type GoogleSignInButtonProps = {
  text?: GoogleButtonText;
  onCredential: (credential: string) => void | Promise<void>;
  onError?: (message: string) => void;
};

const SCRIPT_ID = 'google-identity-script';
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let scriptPromise: Promise<void> | null = null;
let initializedClientId: string | null = null;
// Google Identity Services keeps ONE callback per page; route it to whichever
// button is currently mounted instead of re-initialising on every render.
let activeCallback: ((response: { credential?: string }) => void) | null = null;

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener(
      'error',
      () => {
        scriptPromise = null;
        script.remove();
        reject(new Error('Google script failed to load'));
      },
      { once: true },
    );
    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return scriptPromise;
}

export default function GoogleSignInButton({
  text = 'continue_with',
  onCredential,
  onError,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handlersRef = useRef({ onCredential, onError });
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [message, setMessage] = useState('');

  handlersRef.current = { onCredential, onError };

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setStatus('unavailable');
      setMessage('Google sign-in is not configured on this server.');
      return;
    }

    let cancelled = false;
    let lastWidth = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;

    const callback = (response: { credential?: string }) => {
      if (response.credential) {
        void handlersRef.current.onCredential(response.credential);
      } else {
        handlersRef.current.onError?.('Google sign-in was cancelled or failed. Please try again.');
      }
    };

    const render = () => {
      const node = containerRef.current;
      if (cancelled || !node || !window.google?.accounts?.id) return;
      const width = Math.max(220, Math.min(400, Math.floor(node.parentElement?.clientWidth ?? 360)));
      if (width === lastWidth && node.childElementCount > 0) return;
      lastWidth = width;
      node.innerHTML = '';
      window.google.accounts.id.renderButton(node, {
        type: 'standard',
        theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'outline' : 'filled_black',
        size: 'large',
        shape: 'pill',
        text,
        logo_alignment: 'left',
        width,
      });
    };

    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(render, 150);
    };

    loadGoogleScript()
      .then(() => {
        if (cancelled) return;
        activeCallback = callback;
        if (initializedClientId !== clientId) {
          window.google!.accounts.id.initialize({
            client_id: clientId,
            callback: (response: { credential?: string }) => activeCallback?.(response),
            ux_mode: 'popup',
            auto_select: false,
            cancel_on_tap_outside: true,
            itp_support: true,
          });
          initializedClientId = clientId;
        }
        render();
        setStatus('ready');
        window.addEventListener('resize', onResize);
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('unavailable');
        setMessage('Google sign-in could not load. Check your connection or use email below.');
      });

    return () => {
      cancelled = true;
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      if (activeCallback === callback) activeCallback = null;
    };
  }, [text]);

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <div className="google-slot" style={{ width: '100%' }}>
        {status === 'loading' && <div className="skeleton" style={{ width: '100%', maxWidth: 400, height: 44, borderRadius: 999 }} />}
        <div
          ref={containerRef}
          aria-label="Sign in with Google"
          style={{ display: status === 'ready' ? 'flex' : 'none', justifyContent: 'center', width: '100%', colorScheme: 'light' }}
        />
      </div>
      {status === 'unavailable' && (
        <div role="status" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
          {message}
        </div>
      )}
    </div>
  );
}
