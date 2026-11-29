'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AtSign, Building2, Mail, Sparkles, User } from 'lucide-react';
import AuthShell from '@/components/auth/AuthShell';
import GoogleAuth from '@/components/auth/GoogleAuth';
import { Field, FormMessage, PasswordField, SubmitButton, TrustRow } from '@/components/auth/AuthFields';
import { authAPI } from '@/lib/api';
import { describeAuthError, saveSession } from '@/lib/session';

const EMPTY_FORM = { full_name: '', email: '', username: '', org_name: '', password: '' };

function validate(form: typeof EMPTY_FORM): string {
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(form.username.trim())) {
    return 'Username must be 3-40 characters: letters, numbers, dot, dash or underscore.';
  }
  if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
    return 'Password must be at least 8 characters and include a letter and a number.';
  }
  return '';
}

function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (field: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const problem = validate(form);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await authAPI.register({
        full_name: form.full_name.trim() || undefined,
        email: form.email.trim().toLowerCase(),
        username: form.username.trim(),
        org_name: form.org_name.trim(),
        password: form.password,
      });
      saveSession(res.data);
      router.replace('/dashboard');
    } catch (err) {
      setError(describeAuthError(err, 'Could not create the account. Please try again.'));
      setLoading(false);
    }
  };

  return (
    <>
      <GoogleAuth mode="signup" onError={setError} onBusyChange={setLoading} />

      <form onSubmit={handleSubmit}>
        <div className="grid-2" style={{ gap: 12 }}>
          <Field label="Full name" icon={User} autoComplete="name" placeholder="Your name" value={form.full_name} onChange={update('full_name')} maxLength={255} />
          <Field label="Username" icon={AtSign} autoComplete="username" placeholder="yourname" value={form.username} onChange={update('username')} required minLength={3} maxLength={40} />
        </div>
        <Field label="Work email" icon={Mail} type="email" autoComplete="email" inputMode="email" placeholder="you@company.com" value={form.email} onChange={update('email')} required maxLength={254} />
        <Field label="Organization" icon={Building2} autoComplete="organization" placeholder="Your company or team" value={form.org_name} onChange={update('org_name')} required maxLength={255} />
        <PasswordField label="Password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={update('password')} required minLength={8} showMeter />

        {error && <FormMessage kind="error">{error}</FormMessage>}

        <div style={{ marginTop: 18 }}>
          <SubmitButton loading={loading} loadingText="Creating your workspace…">
            <Sparkles size={18} aria-hidden="true" /> Create account
          </SubmitButton>
        </div>
      </form>

      <p style={{ marginTop: 22, fontSize: 13.5, textAlign: 'center' }}>
        Already have an account? <Link href="/login" className="auth-link">Sign in</Link>
      </p>
      <TrustRow />
      <div className="auth-footer-links">
        By continuing you agree to the <Link href="/privacy">Privacy policy</Link>.
      </div>
    </>
  );
}

export default function RegisterPage() {
  return (
    <AuthShell title="Create your workspace" subtitle="Start monitoring verified global risk signals in minutes.">
      <Suspense fallback={<div className="skeleton" style={{ height: 420 }} />}>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
