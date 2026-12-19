import React from 'react';
import Link from 'next/link';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[#141416]/[0.08] dark:border-white/[0.08] bg-[#f4f4f3] dark:bg-[#0b0b10] pt-14 pb-10 text-sm text-[#3c4659] dark:text-[#b4b9c7] transition-colors duration-200">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-10 pb-12 border-b border-[#141416]/[0.08] dark:border-white/[0.08]">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3">
            <Link href="/" className="inline-flex items-center gap-2 text-[#141416] dark:text-white">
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
              <span className="font-display text-base font-bold tracking-[-0.03em]">
                flowzoraclips
              </span>
            </Link>

            <p className="text-xs leading-relaxed text-[#6b6e75] dark:text-[#8b91a1] max-w-sm">
              Turn long podcasts and interviews into ranked, ready-to-post 9:16 vertical short clips with transparent 4-dimension scoring and bilingual subtitles.
            </p>
            <p className="text-xs text-[#8a8d94] dark:text-[#6f7687]">
              Operated by FLOWZORA · Applied AI consulting &amp; engineering.
            </p>
          </div>

          {/* Product */}
          <div className="md:col-span-2 space-y-2.5">
            <h4 className="text-xs font-semibold text-[#141416] dark:text-white">Product</h4>
            <ul className="space-y-2 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
              <li><Link href="/#app" className="hover:text-[#141416] dark:hover:text-white transition-colors">Clip Uploader</Link></li>
              <li><Link href="/#showcase" className="hover:text-[#141416] dark:hover:text-white transition-colors">Showcase</Link></li>
              <li><Link href="/#how-it-works" className="hover:text-[#141416] dark:hover:text-white transition-colors">How It Works</Link></li>
              <li><Link href="/#scoring" className="hover:text-[#141416] dark:hover:text-white transition-colors">Scoring Rubric</Link></li>
              <li><Link href="/#faq" className="hover:text-[#141416] dark:hover:text-white transition-colors">FAQ</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div className="md:col-span-3 space-y-2.5">
            <h4 className="text-xs font-semibold text-[#141416] dark:text-white">Legal</h4>
            <ul className="space-y-2 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
              <li><Link href="/privacy" className="hover:text-[#141416] dark:hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-[#141416] dark:hover:text-white transition-colors">Terms of Service</Link></li>
              <li><Link href="/cookies" className="hover:text-[#141416] dark:hover:text-white transition-colors">Cookie Policy</Link></li>
              <li><Link href="/terms#dmca" className="hover:text-[#141416] dark:hover:text-white transition-colors">DMCA &amp; Copyright</Link></li>
              <li>
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#4822a5] dark:hover:text-[#a78bfa] transition-colors"
                >
                  Ad Choices (Google)
                </a>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div className="md:col-span-2 space-y-2.5">
            <h4 className="text-xs font-semibold text-[#141416] dark:text-white">Company</h4>
            <ul className="space-y-2 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
              <li><Link href="/about" className="hover:text-[#141416] dark:hover:text-white transition-colors">About Us</Link></li>
              <li><Link href="/contact" className="hover:text-[#141416] dark:hover:text-white transition-colors">Contact Us</Link></li>
              <li><a href="mailto:api@flowzora.com" className="hover:text-[#141416] dark:hover:text-white transition-colors">Developer API</a></li>
              <li><a href="mailto:support@flowzora.com" className="hover:text-[#141416] dark:hover:text-white transition-colors">Support</a></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
          <div>&copy; {currentYear} FLOWZORA (flowzoraclips.com). All rights reserved.</div>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="hover:text-[#141416] dark:hover:text-white transition-colors">Privacy</Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms" className="hover:text-[#141416] dark:hover:text-white transition-colors">Terms</Link>
            <span aria-hidden="true">·</span>
            <Link href="/cookies" className="hover:text-[#141416] dark:hover:text-white transition-colors">Cookies</Link>
            <span aria-hidden="true">·</span>
            <Link href="/contact" className="hover:text-[#141416] dark:hover:text-white transition-colors">Contact</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
