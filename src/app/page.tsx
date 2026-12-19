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

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default function HomePage() {
  return (
    <>
      <Navbar />

      <main className="flex-1">
        {/* Hero Section: Atmospheric pastel wash + inline clipping composer */}
        <section className="vizard-hero-mesh relative pt-10 pb-20 sm:pt-16 sm:pb-24 px-4 sm:px-6 overflow-x-clip">
          <div className="mx-auto max-w-5xl">
            <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-11">
              <h1 className="font-display text-[2.35rem] sm:text-6xl lg:text-[4.4rem] font-bold tracking-[-0.03em] text-[#141416] dark:text-white leading-[1.06] text-balance">
                Turn long podcasts into{' '}
                <span className="vizard-gradient-text">ranked clips.</span>
              </h1>
              <p className="mt-4 sm:mt-5 text-[15px] sm:text-lg text-[#3c4659] dark:text-[#b4b9c7] max-w-2xl mx-auto leading-relaxed text-balance">
                Free during public beta, no sign-in required. Sentence-snapped highlights, transparent 4-dimension scoring, and scene-aware 9:16 vertical reframing for English, Hindi, and Hinglish.
              </p>
            </div>

            {/* Functional Tool Front-and-Center */}
            <HeroUploader />
          </div>
        </section>

        {/* Made with FLOWZORA Clips Showcase */}
        <ShowcaseGallery />

        {/* Interactive Step-by-Step Pipeline Explainer */}
        <HowItWorks />

        {/* Transparent 4D Scoring Matrix */}
        <ScoringExplainer />

        {/* Quiet Collapsible Daily API Quota Estimate */}
        <UsageTracker />

        {/* Hairline Accordion FAQ */}
        <FaqSection />

        {/* Bottom Editorial CTA Band */}
        <section className="vizard-cta-wash border-t border-[#141416]/[0.06] dark:border-white/[0.07] py-20 sm:py-28 px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.025em] text-[#141416] dark:text-white text-balance">
              What are we clipping today?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#3c4659] dark:text-[#b4b9c7] max-w-xl mx-auto text-balance">
              Drop a podcast, interview, or talk show and get up to 10 scored vertical clips ready to post.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/#app"
                className="inline-flex items-center justify-center rounded-full bg-[#4822a5] px-7 py-3 text-sm font-medium text-white hover:bg-[#3a1a87] dark:bg-[#6d4aff] dark:hover:bg-[#7c5cfa] transition-colors min-h-[46px]"
              >
                Clip a long video
              </Link>
              <Link
                href="/#showcase"
                className="inline-flex items-center justify-center rounded-full border border-[#141416]/16 bg-white/80 px-7 py-3 text-sm font-medium text-[#141416] hover:bg-white dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] transition-colors min-h-[46px]"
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
