'use client';

import { useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import { authAPI } from '@/lib/api';
import { describeAuthError, safeNextPath, saveSession } from '@/lib/session';

type GoogleAuthProps = {
  mode: 'signin' | 'signup';
  onError: (message: string) => void;
  onBusyChange?: (busy: boolean) => void;
};

/** Google button + the shared credential exchange used by login and register. */
export default function GoogleAuth({ mode, onError, onBusyChange }: GoogleAuthProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [busy, setBusy] = useState(false);

  const handleCredential = useCallback(
    async (credential: string) => {
      setBusy(true);
      onBusyChange?.(true);
      onError('');
      try {
        const res = await authAPI.loginWithGoogle({ credential });
        saveSession(res.data);
        router.replace(safeNextPath(searchParams.get('next')));
      } catch (err) {
        onError(describeAuthError(err, 'Google sign-in failed. Please try again.'));
        setBusy(false);
        onBusyChange?.(false);
      }
    },
    [onBusyChange, onError, router, searchParams],
  );

  return (
    <div aria-busy={busy} style={{ opacity: busy ? 0.6 : 1, pointerEvents: busy ? 'none' : undefined }}>
      <GoogleSignInButton
        text={mode === 'signup' ? 'signup_with' : 'continue_with'}
        onCredential={handleCredential}
        onError={onError}
      />
      <div className="auth-divider">or use email</div>
    </div>
  );
}
