import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { ArrowLeft } from 'lucide-react';

export const metadata: Metadata = {
  title: 'About Us — FLOWZORA Clips',
  description:
    'Learn about FLOWZORA Clips, our mission to equip bilingual Hindi, Hinglish, and English creators with genuine transcription accuracy and transparent highlight ranking.',
  alternates: {
    canonical: 'https://flowzoraclips.com/about',
  },
};

const PILLARS = [
  {
    index: '01',
    title: 'Semantic Boundary Snapping',
    body: 'We never cut audio on a rigid clock timer. Candidate windows up to 90 seconds snap dynamically to conversational pauses and complete grammatical sentences so thoughts are never clipped mid-word.',
  },
  {
    index: '02',
    title: 'Transparent 4D Scoring',
    body: 'Rather than an opaque “89% Viral” label, Google Gemini (with automatic Groq LLM backup) evaluates every segment across Hook Strength, Standalone Coherence, Emotional Payoff, and Topic-Trend Alignment with plain reasoning.',
  },
  {
    index: '03',
    title: 'Bilingual Phonetic Accuracy',
    body: 'Built for real Hindi and code-switched Hinglish conversations alongside English, with dual-script subtitle support in both native Devanagari (देवनागरी) and Romanized Latin script.',
  },
  {
    index: '04',
    title: 'Scene-Aware 9:16 Reframe',
    body: 'Active speakers stay centered in vertical video. When presentations, screen shares, or b-roll cutaways appear, framing falls back gracefully to center-crop instead of jittering.',
  },
];

export default function AboutPage() {
  return (
    <>
      <Navbar />

      <main id="main-content" className="flex-1 py-12 sm:py-20 px-4 sm:px-6 bg-[var(--fz-canvas)]">
        <div className="mx-auto max-w-4xl">
          <div className="mb-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[var(--fz-ink-body)] hover:text-[var(--fz-accent)] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Clips Tool</span>
            </Link>
          </div>

          <header className="border-b border-[var(--fz-border)] pb-8">
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-[var(--fz-ink)] text-balance">
              About FLOWZORA Clips
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[var(--fz-ink-body)] max-w-2xl leading-relaxed">
              Intelligent media tools built to turn long-form podcasts and talk shows into ranked, ready-to-post vertical clips without manual scrubbing.
            </p>
          </header>

          <div className="mt-10 space-y-14 text-[15px] text-[var(--fz-ink-body)] leading-relaxed">
            <section className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]">
                Our mission &amp; origin
              </h2>
              <p>
                <strong className="text-[var(--fz-ink)]">FLOWZORA Clips</strong> is built by{' '}
                <strong className="text-[var(--fz-ink)]">FLOWZORA</strong>, an applied AI consulting and systems engineering practice based in India.
              </p>
              <p>
                As podcasting grew across India and global bilingual communities, solo creators and talk-show producers ran into the same bottleneck: automated clipping tools were designed mainly for monolingual English recordings and rigid timer cuts.
              </p>
              <ul className="space-y-2.5 pl-5 list-disc marker:text-[var(--fz-accent)]">
                <li>
                  <strong className="text-[var(--fz-ink)]">Code-switching breakdowns:</strong> high word-error rates on everyday Hindi and Hinglish speech.
                </li>
                <li>
                  <strong className="text-[var(--fz-ink)]">Fixed-interval slicing:</strong> chopping recordings on rigid 60-second marks instead of complete thoughts.
                </li>
                <li>
                  <strong className="text-[var(--fz-ink)]">Face-only reframing glitches:</strong> jumping violently when a clip cuts to slides or b-roll.
                </li>
                <li>
                  <strong className="text-[var(--fz-ink)]">Broken Devanagari captions:</strong> poor font shaping for conjunct ligatures (संयुक्ताक्षर).
                </li>
              </ul>
            </section>

            <section className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]">
                Four engineering pillars
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 border-t border-[var(--fz-border)]">
                {PILLARS.map((pillar, idx) => (
                  <div
                    key={pillar.index}
                    className={`py-6 border-b border-[var(--fz-border)] ${
                      idx % 2 === 0 ? 'md:pr-8 md:border-r md:border-[var(--fz-border)]' : 'md:pl-8'
                    }`}
                  >
                    <h3 className="font-display text-lg font-bold text-[var(--fz-ink)]">
                      <span className="font-mono text-sm font-semibold text-[var(--fz-accent)] mr-2 tabular-nums">
                        {pillar.index}.
                      </span>
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--fz-ink-body)] leading-relaxed">
                      {pillar.body}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3 border-t border-[var(--fz-border)] pt-8">
              <h2 className="font-display text-2xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]">
                Quality over artificial quotas
              </h2>
              <p>
                A 45-minute episode does not have the same number of strong moments every week. Instead of forcing an arbitrary quota or padding results with weak snippets, FLOWZORA Clips applies overlap deduplication and returns every qualifying clip ranked best-first.
              </p>
            </section>

            <section className="space-y-4 border-t border-[var(--fz-border)] pt-8">
              <h2 className="font-display text-2xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]">
                Company information
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[var(--fz-ink-muted)]">Product</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--fz-ink)]">FLOWZORA Clips (flowzoraclips.com)</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--fz-ink-muted)]">Parent practice</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--fz-ink)]">FLOWZORA (AI consulting &amp; engineering)</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--fz-ink-muted)]">General support</dt>
                  <dd className="mt-0.5 font-mono text-xs text-[var(--fz-ink)]">support@flowzora.com</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--fz-ink-muted)]">Partnerships &amp; API</dt>
                  <dd className="mt-0.5 font-mono text-xs text-[var(--fz-ink)]">api@flowzora.com</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--fz-ink-muted)]">Legal &amp; DMCA</dt>
                  <dd className="mt-0.5 font-mono text-xs text-[var(--fz-ink)]">legal@flowzora.com</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--fz-ink-muted)]">Location</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--fz-ink)]">India · Serving creators globally</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
