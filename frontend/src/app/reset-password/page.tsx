'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, KeyRound } from 'lucide-react';
import AuthShell from '@/components/auth/AuthShell';
import { FormMessage, PasswordField, SubmitButton } from '@/components/auth/AuthFields';
import { authAPI } from '@/lib/api';
import { clearSession, describeAuthError } from '@/lib/session';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState('');
  const [checked, setChecked] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value = searchParams.get('token');
    // Keep the token once read: removing it from the address bar below makes
    // searchParams empty again, and that must not wipe the token we hold.
    if (value) {
      setToken(value);
      // Remove the single-use token from the address bar and browser history.
      window.history.replaceState(null, '', '/reset-password');
    }
    setChecked(true);
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await authAPI.resetPassword({ token, new_password: password });
      clearSession();
      router.replace('/login?reset=1');
    } catch (err) {
      setError(describeAuthError(err, 'Unable to reset the password. Please request a new link.'));
      setLoading(false);
    }
  };

  if (!checked) {
    return <div className="skeleton" style={{ height: 240 }} />;
  }

  if (!token) {
    return (
      <>
        <FormMessage kind="error">
          This page needs the reset link from your email. Links work once and expire after 30 minutes.
        </FormMessage>
        <p style={{ marginTop: 20, textAlign: 'center' }}>
          <Link href="/forgot-password" className="auth-link">Request a new reset link</Link>
        </p>
      </>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <PasswordField label="New password" autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} showMeter />
      <PasswordField label="Confirm new password" autoComplete="new-password" placeholder="Repeat the new password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />

      {error && <FormMessage kind="error">{error}</FormMessage>}

      <div style={{ marginTop: 18 }}>
        <SubmitButton loading={loading} loadingText="Updating…">
          <KeyRound size={17} aria-hidden="true" /> Update password
        </SubmitButton>
      </div>
      <p style={{ marginTop: 22, fontSize: 13.5, textAlign: 'center' }}>
        <Link href="/login" className="auth-link" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to sign in
        </Link>
      </p>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="Your reset link works once. After saving, sign in with the new password.">
      <Suspense fallback={<div className="skeleton" style={{ height: 240 }} />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
