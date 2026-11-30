'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, BarChart3, Info, LayoutDashboard, LogOut, MapPinned, Menu, SearchCheck, SlidersHorizontal, X } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import AssistantWidget from '@/components/AssistantWidget';
import BrandMark from '@/components/BrandMark';
import { useI18n } from '@/lib/i18n';
import { LanguageSelect } from '@/components/LanguagePicker';
import { clearSession, getStoredUser, hasSession } from '@/lib/session';

const navItems = [
  { href: '/dashboard', key: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/dashboard/events', key: 'nav.events', icon: MapPinned },
  { href: '/dashboard/alerts', key: 'nav.alerts', icon: AlertTriangle },
  { href: '/dashboard/analytics', key: 'nav.analytics', icon: BarChart3 },
  { href: '/dashboard/verify', key: 'nav.verify', icon: SearchCheck },
  { href: '/dashboard/manage', key: 'nav.manage', icon: SlidersHorizontal },
  { href: '/dashboard/about', key: 'nav.about', icon: Info },
] as const;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [orgName, setOrgName] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  useEffect(() => {
    // Gate the whole dashboard: nothing renders (and no API call fires)
    // until a session is confirmed, so signed-out users never see a flash.
    if (!hasSession()) {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/dashboard')}`);
      return;
    }
    const stored = getStoredUser();
    setOrgName(stored?.organization?.name || 'SHARVAGYA.AI');
    setAuthorized(true);
  }, [router, pathname]);

  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsMobileNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileNavOpen]);

  const handleLogout = () => {
    clearSession();
    router.replace('/login');
  };

  const renderNav = () => (
    <>
      <nav className="sidebar-nav">
        {navItems.map(({ href, key, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`nav-item${pathname === href ? ' active' : ''}`}
            aria-current={pathname === href ? 'page' : undefined}
          >
            <Icon size={18} />
            {t(key)}
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <LanguageSelect />
        <div className="sidebar-org-row">
          <span className="sidebar-org-name">{orgName}</span>
          <ThemeToggle />
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="nav-item"
          style={{ width: '100%', background: 'transparent', font: 'inherit' }}
        >
          <LogOut size={18} />
          {t('nav.signOut')}
        </button>
        <div className="sidebar-credit">
          {t('nav.madeBy')}{' '}
          <a
            href="https://www.linkedin.com/in/sm980/"
            target="_blank"
            rel="noopener noreferrer"
          >
            SHASHWAT MISHRA
          </a>
        </div>
      </div>
    </>
  );

  if (!authorized) {
    return (
      <div className="auth-container auth-simple" aria-busy="true">
        <span className="spinner" style={{ color: 'var(--accent-cyan)', width: 28, height: 28 }} role="status" aria-label="Loading workspace" />
      </div>
    );
  }

  return (
    <div>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-logo">
          <BrandMark size={38} />
          <h1 className="brand-wordmark">SHARVAGYA.AI</h1>
        </div>
        {renderNav()}
      </aside>

      <header className="mobile-header">
        <div className="mobile-header-brand">
          <BrandMark size={34} />
          <div>
            <strong className="brand-wordmark">SHARVAGYA.AI</strong>
            <span>{orgName}</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ThemeToggle />
          <button
            className="mobile-menu-button"
            onClick={() => setIsMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {isMobileNavOpen && (
          <motion.div
            className="mobile-nav-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileNavOpen(false)}
          >
            <motion.aside
              className="mobile-nav-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              initial={{ x: -320 }}
              animate={{ x: 0 }}
              exit={{ x: -320 }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mobile-nav-header">
                <div className="sidebar-logo" style={{ marginBottom: 0, padding: 0 }}>
                  <BrandMark size={34} />
                  <h1 className="brand-wordmark" style={{ fontSize: 18 }}>SHARVAGYA.AI</h1>
                </div>
                <button
                  className="mobile-menu-button"
                  onClick={() => setIsMobileNavOpen(false)}
                  aria-label="Close navigation"
                >
                  <X size={20} />
                </button>
              </div>
              {renderNav()}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="main-content">
        {children}
      </main>
      <AssistantWidget />
    </div>
  );
}
