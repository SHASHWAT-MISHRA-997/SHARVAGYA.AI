'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import BrandMark from '@/components/BrandMark';
import { hasSession } from '@/lib/session';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    router.replace(hasSession() ? '/dashboard' : '/login');
  }, [router]);

  return (
    <main className="auth-container auth-simple" aria-busy="true">
      <div className="auth-aurora" aria-hidden="true" />
      <div style={{ display: 'grid', placeItems: 'center', gap: 16 }}>
        <BrandMark size={56} />
        <span className="brand-wordmark" style={{ fontSize: 24 }}>SHARVAGYA.AI</span>
        <span className="spinner" style={{ color: 'var(--accent-cyan)' }} role="status" aria-label="Loading" />
      </div>
    </main>
  );
}
