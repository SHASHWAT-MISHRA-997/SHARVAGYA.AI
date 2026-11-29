'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import AuthShell from '@/components/auth/AuthShell';
import { Field, FormMessage, SubmitButton } from '@/components/auth/AuthFields';
import { authAPI } from '@/lib/api';
import { describeAuthError } from '@/lib/session';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [inboxUrl, setInboxUrl] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setMessage('');
    setInboxUrl('');
    setLoading(true);
    try {
      const res = await authAPI.forgotPassword({ email: email.trim().toLowerCase() });
      setMessage(res.data?.message || 'If an account exists for that email, reset instructions have been sent.');
      // Only a local development test inbox (Mailpit) is ever returned here.
      const inbox = String(res.data?.inbox_url || '');
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(inbox)) setInboxUrl(inbox);
    } catch (err) {
      setError(describeAuthError(err, 'Unable to process the request right now.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we will send you a secure, single-use reset link.">
      <form onSubmit={handleSubmit}>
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

        {message && <FormMessage kind="success">{message}</FormMessage>}
        {inboxUrl && (
          <p style={{ marginTop: 10, fontSize: 13 }}>
            Local test mode:{' '}
            <a href={inboxUrl} target="_blank" rel="noopener noreferrer" className="auth-link">
              open the test inbox
            </a>
          </p>
        )}
        {error && <FormMessage kind="error">{error}</FormMessage>}

        <div style={{ marginTop: 18 }}>
          <SubmitButton loading={loading} loadingText="Sending…">
            <Send size={17} aria-hidden="true" /> Send reset link
          </SubmitButton>
        </div>
      </form>

      <p style={{ marginTop: 22, fontSize: 13.5, textAlign: 'center' }}>
        <Link href="/login" className="auth-link" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
