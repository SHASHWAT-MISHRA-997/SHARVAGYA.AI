'use client';

import { useId, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type FieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string;
  icon: LucideIcon;
  hint?: React.ReactNode;
};

export function Field({ label, icon: Icon, hint, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <div className="input-icon-wrap">
        <Icon size={16} aria-hidden="true" />
        <input id={id} className="input" {...input} />
      </div>
      {hint}
    </div>
  );
}

/** Score 0-4 used only for the visual meter (server enforces the real rules). */
function passwordScore(value: string): number {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Za-z]/.test(value) && /\d/.test(value)) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 14) score += 1;
  return score;
}

const METER_COLORS = ['#ff5c8a', '#ffc24b', '#67e8f9', '#2ef2a6'];
const METER_LABELS = ['Too weak', 'Fair', 'Good', 'Strong'];

type PasswordFieldProps = Omit<FieldProps, 'icon' | 'type'> & { showMeter?: boolean };

export function PasswordField({ label, showMeter = false, value, hint, ...input }: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const text = String(value ?? '');
  const score = passwordScore(text);

  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <div className="input-icon-wrap">
        <Lock size={16} aria-hidden="true" />
        <input
          id={id}
          className="input has-action"
          type={visible ? 'text' : 'password'}
          value={value}
          maxLength={128}
          {...input}
        />
        <button
          type="button"
          className="input-action"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {showMeter && text.length > 0 && (
        <>
          <div className="password-meter" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} style={{ background: i < score ? METER_COLORS[Math.max(0, score - 1)] : undefined }} />
            ))}
          </div>
          <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
            {METER_LABELS[Math.max(0, score - 1)]} · use 8+ characters with letters and a number
          </div>
        </>
      )}
      {hint}
    </div>
  );
}

export function FormMessage({ kind, children }: { kind: 'error' | 'success'; children: React.ReactNode }) {
  const Icon = kind === 'error' ? AlertCircle : CheckCircle2;
  return (
    <div className={kind === 'error' ? 'form-error' : 'form-success'} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={16} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function SubmitButton({ loading, loadingText, children }: { loading: boolean; loadingText: string; children: React.ReactNode }) {
  return (
    <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 8 }} disabled={loading} aria-busy={loading}>
      {loading ? (
        <>
          <span className="spinner" aria-hidden="true" /> {loadingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function TrustRow() {
  return (
    <div className="auth-trust">
      <span><ShieldCheck size={13} color="var(--accent-emerald)" aria-hidden="true" /> Brute-force protected</span>
      <span><Lock size={13} color="var(--accent-cyan)" aria-hidden="true" /> Password never stored in your browser</span>
    </div>
  );
}
