import React from 'react';
import Link from 'next/link';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--fz-border)] bg-[var(--fz-canvas)]/55 backdrop-blur-[2px] pt-14 pb-10 text-sm text-[var(--fz-ink-body)] transition-colors duration-200">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-10 pb-12 border-b border-[var(--fz-border)]">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-display text-base font-extrabold tracking-[-0.03em] text-[var(--fz-ink)]"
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

            <p className="text-sm leading-relaxed text-[var(--fz-ink-body)] max-w-sm">
              Turn long podcasts and interviews into ranked vertical short clips with transparent 4-dimension scoring and bilingual subtitles.
            </p>
            <p className="text-xs text-[var(--fz-ink-muted)]">
              Operated by FLOWZORA · Applied AI consulting &amp; engineering.
            </p>
          </div>

          {/* Product */}
          <div className="md:col-span-2 space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--fz-ink)]">Product</h4>
            <ul className="space-y-2 text-xs text-[var(--fz-ink-muted)]">
              <li><Link href="/#app" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Clip Uploader</Link></li>
              <li><Link href="/#showcase" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Showcase</Link></li>
              <li><Link href="/#how-it-works" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Workflow</Link></li>
              <li><Link href="/#scoring" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Scoring Rubric</Link></li>
              <li><Link href="/#faq" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">FAQ</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div className="md:col-span-3 space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--fz-ink)]">Legal</h4>
            <ul className="space-y-2 text-xs text-[var(--fz-ink-muted)]">
              <li><Link href="/privacy" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Terms of Service</Link></li>
              <li><Link href="/cookies" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Cookie Policy</Link></li>
              <li><Link href="/terms#dmca" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">DMCA &amp; Copyright</Link></li>
              <li>
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block py-1 hover:text-[var(--fz-accent)] transition-colors"
                >
                  Ad Choices (Google)
                </a>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div className="md:col-span-2 space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--fz-ink)]">Company</h4>
            <ul className="space-y-2 text-xs text-[var(--fz-ink-muted)]">
              <li><Link href="/about" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">About Us</Link></li>
              <li><Link href="/contact" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Contact Us</Link></li>
              <li><a href="mailto:api@flowzora.com" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Developer API</a></li>
              <li><a href="mailto:support@flowzora.com" className="inline-block py-1 hover:text-[var(--fz-ink)] transition-colors">Support</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--fz-ink-muted)]">
          <div>&copy; {currentYear} FLOWZORA (flowzoraclips.com). All rights reserved.</div>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="py-1 hover:text-[var(--fz-ink)] transition-colors">Privacy</Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms" className="py-1 hover:text-[var(--fz-ink)] transition-colors">Terms</Link>
            <span aria-hidden="true">·</span>
            <Link href="/cookies" className="py-1 hover:text-[var(--fz-ink)] transition-colors">Cookies</Link>
            <span aria-hidden="true">·</span>
            <Link href="/contact" className="py-1 hover:text-[var(--fz-ink)] transition-colors">Contact</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
