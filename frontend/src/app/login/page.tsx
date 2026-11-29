'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Mail } from 'lucide-react';
import AuthShell from '@/components/auth/AuthShell';
import GoogleAuth from '@/components/auth/GoogleAuth';
import { Field, FormMessage, PasswordField, SubmitButton, TrustRow } from '@/components/auth/AuthFields';
import { authAPI } from '@/lib/api';
import { describeAuthError, hasSession, safeNextPath, saveSession } from '@/lib/session';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const notice = searchParams.get('reset') === '1' ? 'Password updated. Sign in with your new password.' : '';

  useEffect(() => {
    if (hasSession()) router.replace(safeNextPath(searchParams.get('next')));
  }, [router, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await authAPI.login({ email: email.trim().toLowerCase(), password });
      saveSession(res.data);
      router.replace(safeNextPath(searchParams.get('next')));
    } catch (err) {
      setError(describeAuthError(err, 'Sign-in failed. Please try again.'));
      setLoading(false);
    }
  };

  return (
    <>
      <GoogleAuth mode="signin" onError={setError} onBusyChange={setLoading} />

      <form onSubmit={handleSubmit} noValidate={false}>
        <Field
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          maxLength={254}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          hint={
            <div style={{ marginTop: 8, textAlign: 'right' }}>
              <Link href="/forgot-password" className="auth-link" style={{ fontSize: 12.5 }}>
                Forgot password?
              </Link>
            </div>
          }
        />

        {notice && !error && <FormMessage kind="success">{notice}</FormMessage>}
        {error && <FormMessage kind="error">{error}</FormMessage>}

        <div style={{ marginTop: 18 }}>
          <SubmitButton loading={loading} loadingText="Signing in…">
            Sign in <ArrowRight size={18} aria-hidden="true" />
          </SubmitButton>
        </div>
      </form>

      <p style={{ marginTop: 22, fontSize: 13.5, textAlign: 'center' }}>
        New to SHARVAGYA.AI?{' '}
        <Link href="/register" className="auth-link">Create an account</Link>
      </p>
      <TrustRow />
      <div className="auth-footer-links">
        <Link href="/privacy">Privacy</Link>{' · '}<Link href="/support">Support</Link>
      </div>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your intelligence workspace.">
      <Suspense fallback={<div className="skeleton" style={{ height: 320 }} />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
