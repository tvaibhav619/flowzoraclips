'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { LogOut, Menu, X } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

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
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('flowzora_auth_changed', loadUser);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('flowzora_auth_changed', loadUser);
    };
  }, []);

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
          ? 'border-b border-[#141416]/[0.08] bg-[#f4f4f3]/88 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0b0b10]/85'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 text-[#141416] dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4822a5]/40 dark:focus-visible:ring-[#a78bfa]/50 rounded-md"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4822a5] dark:bg-[#6d4aff] text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
              <path
                d="M5 6.5L11.5 12L5 17.5V6.5Z"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
              <path
                d="M12.5 6.5L19 12L12.5 17.5V6.5Z"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="font-display text-[17px] font-bold tracking-[-0.03em] text-[#141416] dark:text-white">
            flowzoraclips
          </span>
        </Link>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#3c4659] dark:text-[#b4b9c7]"
        >
          <Link
            href="/#showcase"
            className="whitespace-nowrap shrink-0 hover:text-[#141416] dark:hover:text-white transition-colors"
          >
            Showcase
          </Link>
          <Link
            href="/#how-it-works"
            className="whitespace-nowrap shrink-0 hover:text-[#141416] dark:hover:text-white transition-colors"
          >
            How It Works
          </Link>
          <Link
            href="/#scoring"
            className="whitespace-nowrap shrink-0 hover:text-[#141416] dark:hover:text-white transition-colors"
          >
            Scoring
          </Link>
          <Link
            href="/about"
            className="whitespace-nowrap shrink-0 hover:text-[#141416] dark:hover:text-white transition-colors"
          >
            About
          </Link>
          <Link
            href="/#faq"
            className="whitespace-nowrap shrink-0 hover:text-[#141416] dark:hover:text-white transition-colors"
          >
            FAQ
          </Link>
        </nav>

        {/* Zone 3: Theme toggle + primary action (+ mobile menu toggle) */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          <Link
            href="/#app"
            className="inline-flex items-center justify-center rounded-full bg-[#141416] px-4 sm:px-5 py-2 text-[13px] font-medium text-[#f4f4f3] hover:bg-[#2a2a2f] dark:bg-white dark:text-[#0b0b10] dark:hover:bg-[#e4e4e7] transition-colors whitespace-nowrap shrink-0 min-h-[38px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4822a5]/50 dark:focus-visible:ring-[#a78bfa]/60"
          >
            Create clips
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center rounded-full border border-[#141416]/12 bg-white/80 p-2 text-[#141416] hover:bg-white dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#f4f4f5] dark:hover:bg-white/[0.12] transition-colors min-h-[38px] min-w-[38px] cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#141416]/[0.08] bg-[#f4f4f3]/98 dark:border-white/[0.08] dark:bg-[#0b0b10]/96 backdrop-blur-md px-4 py-3 space-y-1">
          {[
            { href: '/#showcase', label: 'Showcase' },
            { href: '/#how-it-works', label: 'How It Works' },
            { href: '/#scoring', label: 'Scoring' },
            { href: '/about', label: 'About' },
            { href: '/contact', label: 'Contact' },
            { href: '/#faq', label: 'FAQ' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center rounded-xl px-3 py-2.5 text-sm font-medium text-[#141416] hover:bg-[#141416]/[0.05] dark:text-[#f4f4f5] dark:hover:bg-white/[0.06] transition-colors min-h-[44px]"
            >
              {item.label}
            </Link>
          ))}
          {userEmail && (
            <div className="mt-2 flex items-center justify-between border-t border-[#141416]/[0.08] dark:border-white/[0.08] px-3 pt-3 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
              <span className="truncate max-w-[200px]">{userEmail}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
