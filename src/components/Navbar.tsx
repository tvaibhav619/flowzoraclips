'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { LogOut, Menu, X } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

const NAV_LINKS = [
  { href: '/#showcase', label: 'Showcase' },
  { href: '/#how-it-works', label: 'Workflow' },
  { href: '/#scoring', label: 'Scoring' },
  { href: '/about', label: 'About' },
  { href: '/#faq', label: 'FAQ' },
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [userEmail, setUserEmail] = useState('');

  const loadUser = () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('flowzora_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        setUserEmail(parsed?.email || '');
      } else {
        setUserEmail('');
      }
    } catch {
      setUserEmail('');
    }
  };

  useEffect(() => {
    loadUser();
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('flowzora_auth_changed', loadUser);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('flowzora_auth_changed', loadUser);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleSignOut = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('flowzora_user');
      setUserEmail('');
      window.dispatchEvent(new Event('flowzora_auth_changed'));
    }
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-200 ${
        scrolled
          ? 'border-b border-[var(--fz-border)] bg-[var(--fz-canvas)]/95 backdrop-blur-md'
          : 'border-b border-transparent bg-[var(--fz-canvas)]/80 backdrop-blur-sm'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 font-display text-[17px] font-extrabold tracking-[-0.03em] text-[var(--fz-ink)] rounded-md py-1"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 text-[var(--fz-accent)] shrink-0"
          >
            <rect x="2" y="3" width="6" height="18" rx="1.5" fill="currentColor" opacity="0.35" />
            <path d="M11 4.5L21 12L11 19.5V4.5Z" fill="currentColor" />
          </svg>
          <span>flowzoraclips</span>
        </Link>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[var(--fz-ink-body)]"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative whitespace-nowrap shrink-0 py-2 hover:text-[var(--fz-ink)] transition-colors duration-150 after:absolute after:bottom-1 after:left-0 after:h-[1.5px] after:w-0 after:bg-[var(--fz-accent)] after:transition-all after:duration-150 hover:after:w-full"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Theme toggle + single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          <Link
            href="/#app"
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[var(--fz-ink)] px-4 h-11 text-[13px] font-semibold text-[var(--fz-canvas)] hover:opacity-90 active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0"
          >
            Create clips
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--fz-border)] bg-[var(--fz-surface)] text-[var(--fz-ink)] hover:border-[var(--fz-border-strong)] active:scale-95 transition-all cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile"
          className="md:hidden border-t border-[var(--fz-border)] bg-[var(--fz-surface)] px-4 py-3 space-y-1"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center rounded-lg px-3 min-h-[44px] text-[15px] font-medium text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] transition-colors"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/contact"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center rounded-lg px-3 min-h-[44px] text-[15px] font-medium text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] transition-colors"
          >
            Contact
          </Link>
          <div className="pt-2">
            <Link
              href="/#app"
              onClick={() => setMobileMenuOpen(false)}
              className="flex w-full items-center justify-center rounded-lg bg-[var(--fz-accent)] px-4 min-h-[44px] text-sm font-semibold text-[var(--fz-accent-ink)] hover:bg-[var(--fz-accent-hover)] transition-colors"
            >
              Create clips
            </Link>
          </div>
          {userEmail && (
            <div className="mt-2 flex items-center justify-between border-t border-[var(--fz-border)] px-3 pt-3 text-xs text-[var(--fz-ink-muted)]">
              <span className="truncate max-w-[200px]">{userEmail}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs font-semibold text-[var(--fz-danger)] hover:underline cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
