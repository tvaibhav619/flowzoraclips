import React from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import HeroUploader from '@/components/HeroUploader';
import ShowcaseGallery from '@/components/ShowcaseGallery';
import UsageTracker from '@/components/UsageTracker';
import HowItWorks from '@/components/HowItWorks';
import ScoringExplainer from '@/components/ScoringExplainer';
import FaqSection from '@/components/FaqSection';
import Footer from '@/components/Footer';
import ParticleField from '@/components/ParticleField';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default function HomePage() {
  return (
    <>
      <Navbar />

      <main id="main-content" className="flex-1">
        {/* Hero Section: Broadcast Studio Workbench front-and-center above the fold */}
        <section className="relative pt-10 pb-16 sm:pt-14 sm:pb-24 px-4 sm:px-6 overflow-x-clip">
          <div
            aria-hidden="true"
            className="studio-hero-grid pointer-events-none absolute inset-x-0 top-0 h-[560px]"
          />
          <ParticleField />

          <div className="relative mx-auto max-w-5xl">
            <div className="max-w-3xl mx-auto text-center mb-8 sm:mb-10">
              <h1 className="font-display text-[2.25rem] sm:text-5xl lg:text-[3.75rem] font-bold tracking-[-0.03em] text-[var(--fz-ink)] leading-[1.08] text-balance">
                Turn long podcasts into{' '}
                <span className="text-[var(--fz-accent)]">ranked vertical clips.</span>
              </h1>
              <p className="mt-4 text-[15px] sm:text-[17px] text-[var(--fz-ink-body)] max-w-2xl mx-auto leading-relaxed text-balance">
                Free during public beta with no sign-in required. Sentence-snapped highlights, transparent 4-dimension scoring, and scene-aware 9:16 reframing for English, Hindi, and Hinglish.
              </p>
            </div>

            {/* Interactive Studio Uploader Workbench */}
            <HeroUploader />
          </div>
        </section>

        {/* Showcase Gallery: Source episode -> vertical clips */}
        <ShowcaseGallery />

        {/* Interactive Pipeline Workflow */}
        <HowItWorks />

        {/* Transparent 4-Dimension Scoring Rubric */}
        <ScoringExplainer />

        {/* Collapsible Daily API Quota Estimate */}
        <UsageTracker />

        {/* Hairline Accordion FAQ */}
        <FaqSection />

        {/* Bottom Editorial Call-to-Action Band */}
        <section className="border-t border-[var(--fz-border)] bg-[var(--fz-surface)] py-20 sm:py-24 px-4 sm:px-6 transition-colors duration-200">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--fz-ink)] text-balance">
              Ready to clip your next episode?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[var(--fz-ink-body)] max-w-xl mx-auto leading-relaxed text-balance">
              Upload a podcast, interview, or talk show and get every qualifying moment ranked best-first with animated subtitles and clean vertical framing.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/#app"
                className="inline-flex items-center justify-center rounded-lg bg-[var(--fz-accent)] px-6 min-h-[46px] text-sm font-semibold text-[var(--fz-accent-ink)] hover:bg-[var(--fz-accent-hover)] active:scale-[0.98] transition-all duration-150"
              >
                Upload a video
              </Link>
              <Link
                href="/#showcase"
                className="inline-flex items-center justify-center rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-6 min-h-[46px] text-sm font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-[0.98] transition-all duration-150"
              >
                Explore examples
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
