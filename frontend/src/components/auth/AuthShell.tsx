'use client';

import { motion } from 'framer-motion';
import { Radar, ShieldCheck, Sparkles } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import BrandMark from '@/components/BrandMark';
import OrbitalGlobe from '@/components/auth/OrbitalGlobe';

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  /** Compact single-column layout (e.g. redirect screens). */
  simple?: boolean;
};

const FEATURES = [
  { icon: ShieldCheck, title: 'Verified only', text: 'Every source is checked against its real official domain.' },
  { icon: Radar, title: 'Live signals', text: 'Official feeds monitored continuously in the background.' },
  { icon: Sparkles, title: 'Honest AI', text: 'Answers cite sources and never guess links.' },
];

export default function AuthShell({ title, subtitle, children, simple = false }: AuthShellProps) {
  return (
    <main className={`auth-container${simple ? ' auth-simple' : ''}`}>
      <div className="auth-aurora" aria-hidden="true" />

      <div style={{ position: 'absolute', top: 18, right: 18, zIndex: 5 }}>
        <ThemeToggle />
      </div>

      {!simple && (
        <section className="auth-showcase" aria-label="About SHARVAGYA.AI">
          <div>
            <div className="auth-showcase-head">
              <BrandMark size={42} />
              <span className="brand-wordmark" style={{ fontSize: 20 }}>SHARVAGYA.AI</span>
            </div>
            <motion.h2
              className="auth-showcase-title"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            >
              Intelligence you can <span className="grad">verify.</span>
            </motion.h2>
            <p className="auth-showcase-lead">
              Real-time global risk monitoring built on official sources, with phishing and look-alike
              sites filtered out before they ever reach you.
            </p>
          </div>

          <OrbitalGlobe />

          <div className="auth-features">
            {FEATURES.map(({ icon: Icon, title: featureTitle, text }, index) => (
              <motion.div
                key={featureTitle}
                className="auth-feature"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 + index * 0.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                <strong>
                  <Icon size={15} color="var(--accent-cyan)" aria-hidden="true" />
                  {featureTitle}
                </strong>
                <span>{text}</span>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      <section className="auth-panel">
        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
            <BrandMark size={36} />
            <span className="brand-wordmark" style={{ fontSize: 16 }}>SHARVAGYA.AI</span>
          </div>
          <h1>{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
        </motion.div>
      </section>
    </main>
  );
}
