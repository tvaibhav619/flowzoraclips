'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Play } from 'lucide-react';

interface ShowcaseCategory {
  id: string;
  label: string;
  sourceTitle: string;
  sourceDuration: string;
  sourceMeta: string;
  clipsCount: string;
  sourceImage: string;
  sourceAlt: string;
  clips: Array<{
    rank: number;
    score: number;
    duration: string;
    caption: string;
    platform: string;
    image: string;
    alt: string;
    objectPos: string;
    ratioClass: string;
  }>;
}

const CATEGORIES: ShowcaseCategory[] = [
  {
    id: 'podcast',
    label: 'Podcast',
    sourceTitle: 'Creative Founders Episode',
    sourceDuration: '36:51',
    sourceMeta: '37 minutes · Hinglish & English',
    clipsCount: '10 ranked clips',
    sourceImage: '/images/showcase/podcast-wide.jpg',
    sourceAlt: 'Three podcast hosts laughing around studio microphones',
    clips: [
      {
        rank: 1,
        score: 94,
        duration: '0:44',
        caption: 'Why your first 1,000 fans matter more than viral views',
        platform: 'Reels · Shorts · TikTok',
        image: '/images/showcase/clip-vertical-1.jpg',
        alt: 'Vertical podcast clip of host speaking expressively',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 2,
        score: 91,
        duration: '0:52',
        caption: 'We almost shut down six months before product-market fit',
        platform: 'Reels · Shorts · TikTok',
        image: '/images/showcase/clip-vertical-2.jpg',
        alt: 'Vertical founder storytelling clip in sunlit loft',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 3,
        score: 88,
        duration: '0:38',
        caption: 'The hiring mistake every solo creator repeats',
        platform: 'LinkedIn · Instagram',
        image: '/images/showcase/interview-wide.jpg',
        alt: 'Reframed interview clip of two creative directors',
        objectPos: 'object-left',
        ratioClass: 'aspect-[9/16]',
      },
    ],
  },
  {
    id: 'interview',
    label: 'Interview',
    sourceTitle: 'Design Leadership Sit-Down',
    sourceDuration: '48:12',
    sourceMeta: '48 minutes · English',
    clipsCount: '10 ranked clips',
    sourceImage: '/images/showcase/interview-wide.jpg',
    sourceAlt: 'Two creative directors talking in a bright studio',
    clips: [
      {
        rank: 1,
        score: 93,
        duration: '0:49',
        caption: 'Good taste is just rejecting 90% of your own first drafts',
        platform: 'Reels · Shorts',
        image: '/images/showcase/interview-wide.jpg',
        alt: 'Reframed clip focusing on guest speaking',
        objectPos: 'object-[18%_35%]',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 2,
        score: 90,
        duration: '0:36',
        caption: 'How to know when a pivot is courage versus impatience',
        platform: 'LinkedIn · YouTube',
        image: '/images/showcase/clip-vertical-2.jpg',
        alt: 'Vertical clip of founder discussing pivots',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 3,
        score: 87,
        duration: '0:58',
        caption: 'Clients never buy features—they buy clarity',
        platform: 'Reels · TikTok',
        image: '/images/showcase/clip-vertical-1.jpg',
        alt: 'Vertical clip of speaker gesturing into microphone',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
    ],
  },
  {
    id: 'founder',
    label: 'Founder Talks',
    sourceTitle: 'Building From Zero Fireside',
    sourceDuration: '29:04',
    sourceMeta: '29 minutes · Hindi & English',
    clipsCount: '10 ranked clips',
    sourceImage: '/images/showcase/podcast-wide.jpg',
    sourceAlt: 'Founders discussing startups around studio table',
    clips: [
      {
        rank: 1,
        score: 95,
        duration: '0:41',
        caption: 'Bootstrapping teaches pricing faster than any VC memo',
        platform: 'Shorts · Reels',
        image: '/images/showcase/clip-vertical-2.jpg',
        alt: 'Startup founder talking in studio',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 2,
        score: 89,
        duration: '0:47',
        caption: 'Stop chasing vanity downloads—track weekly retention',
        platform: 'LinkedIn · X',
        image: '/images/showcase/interview-wide.jpg',
        alt: 'Founder interview close-up',
        objectPos: 'object-[82%_35%]',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 3,
        score: 86,
        duration: '0:33',
        caption: 'Two rules for calm team sprints under pressure',
        platform: 'Reels · TikTok',
        image: '/images/showcase/clip-vertical-1.jpg',
        alt: 'Host sharing advice into mic',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
    ],
  },
  {
    id: 'commentary',
    label: 'Commentary',
    sourceTitle: 'Creator Economy Breakdown',
    sourceDuration: '22:18',
    sourceMeta: '22 minutes · Auto-detect',
    clipsCount: '10 ranked clips',
    sourceImage: '/images/showcase/interview-wide.jpg',
    sourceAlt: 'Creator economy talk show wide shot',
    clips: [
      {
        rank: 1,
        score: 92,
        duration: '0:39',
        caption: 'Why short clips without context kill subscriber trust',
        platform: 'Shorts · TikTok',
        image: '/images/showcase/clip-vertical-1.jpg',
        alt: 'Speaker delivering commentary clip',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 2,
        score: 88,
        duration: '0:55',
        caption: 'Audiences reward complete thoughts, not jump-cut noise',
        platform: 'Reels · Shorts',
        image: '/images/showcase/podcast-wide.jpg',
        alt: 'Studio reaction shot reframed vertically',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
      {
        rank: 3,
        score: 85,
        duration: '0:42',
        caption: 'How weekly podcasts outperform daily Shorts long-term',
        platform: 'LinkedIn · Instagram',
        image: '/images/showcase/clip-vertical-2.jpg',
        alt: 'Vertical commentary clip',
        objectPos: 'object-center',
        ratioClass: 'aspect-[9/16]',
      },
    ],
  },
];

export default function ShowcaseGallery() {
  const [activeId, setActiveId] = useState<string>('podcast');
  const current = CATEGORIES.find((c) => c.id === activeId) || CATEGORIES[0];

  return (
    <section
      id="showcase"
      className="vizard-clipping-wash relative border-t border-[#141416]/[0.06] dark:border-white/[0.07] py-16 sm:py-20 scroll-mt-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-medium tracking-[0.06em] text-[#4822a5] dark:text-[#a78bfa] uppercase">
            Made with FLOWZORA Clips
          </p>
          <h2 className="mt-2.5 font-display text-3xl sm:text-5xl font-semibold tracking-[-0.025em] text-[#141416] dark:text-white text-balance">
            One episode in, ten ranked clips out
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed">
            Every cut snaps cleanly to sentence boundaries, reframes active speakers into 9:16, and arrives scored across four transparent dimensions.
          </p>
        </div>

        {/* Interactive Category Tabs */}
        <div
          role="tablist"
          aria-label="Example clip categories"
          className="mt-8 flex justify-center"
        >
          <div className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full bg-white/75 dark:bg-white/[0.05] p-1 border border-[#141416]/[0.08] dark:border-white/[0.09] backdrop-blur-sm">
            {CATEGORIES.map((cat) => {
              const selected = cat.id === activeId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveId(cat.id)}
                  className={`whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-[13px] font-medium transition-all duration-150 cursor-pointer min-h-[38px] ${
                    selected
                      ? 'bg-[#141416] text-[#f4f4f3] shadow-sm dark:bg-white dark:text-[#0b0b10]'
                      : 'text-[#3c4659] hover:text-[#141416] dark:text-[#b4b9c7] dark:hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Source Episode -> Ranked Clips Flow */}
        <div className="mt-9 flex flex-col items-center">
          {/* Source Wide Video */}
          <div className="grid w-full max-w-4xl grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-6">
            <div className="md:text-right order-2 md:order-1">
              <p className="text-sm font-semibold text-[#141416] dark:text-white">{current.sourceTitle}</p>
              <p className="mt-0.5 text-xs text-[#6b6e75] dark:text-[#8b91a1]">{current.sourceMeta}</p>
            </div>

            <div className="relative mx-auto w-full max-w-[300px] aspect-video overflow-hidden rounded-2xl bg-[#141416] shadow-[0_18px_40px_-14px_rgba(20,20,22,0.28)] dark:ring-1 dark:ring-white/[0.1] dark:shadow-[0_20px_48px_-14px_rgba(0,0,0,0.75)] order-1 md:order-2">
              <img
                src={current.sourceImage}
                alt={current.sourceAlt}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
              <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
                {current.sourceDuration}
              </span>
            </div>

            <div className="order-3 text-center md:text-left">
              <p className="text-sm font-semibold text-[#4822a5] dark:text-[#a78bfa]">{current.clipsCount}</p>
              <p className="mt-0.5 text-xs text-[#6b6e75] dark:text-[#8b91a1]">From this single recording</p>
            </div>
          </div>

          {/* Subtle Connector Line */}
          <div aria-hidden="true" className="my-4 h-8 w-px bg-[#4822a5]/30 dark:bg-[#a78bfa]/40" />

          {/* Vertical Output Clips Showcase */}
          <div className="w-full rounded-[28px] border border-[#4822a5]/[0.12] dark:border-white/[0.09] bg-white/70 dark:bg-[#13131a]/80 p-4 sm:p-6 backdrop-blur-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {current.clips.map((clip) => (
                <article
                  key={`${current.id}-${clip.rank}`}
                  className="group flex flex-col"
                >
                  <div
                    className={`relative w-full ${clip.ratioClass} max-h-[360px] overflow-hidden rounded-2xl bg-[#141416]`}
                  >
                    <img
                      src={clip.image}
                      alt={clip.alt}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover ${clip.objectPos} transition-transform duration-300 group-hover:scale-[1.03]`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/30" />

                    {/* Top Quiet Overlay */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-white/95">
                      <span className="tabular-nums font-medium">#{clip.rank} · {clip.score}/100</span>
                      <span className="tabular-nums text-white/85">{clip.duration}</span>
                    </div>

                    {/* Center Subtle Play Affordance on Hover */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[#141416] shadow-lg">
                        <Play className="h-4 w-4 fill-[#141416] ml-0.5" />
                      </span>
                    </div>

                    {/* Burned-in Caption Preview */}
                    <div className="absolute inset-x-3 bottom-4">
                      <p className="rounded-lg bg-black/75 px-3 py-2 text-center font-display text-[13px] sm:text-[14px] font-semibold leading-snug text-white backdrop-blur-sm">
                        {clip.caption}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2.5 text-center text-xs text-[#6b6e75] dark:text-[#8b91a1]">
                    {clip.platform}
                  </p>
                </article>
              ))}
            </div>
          </div>

          <div className="mt-8">
            <Link
              href="/#app"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4822a5] hover:text-[#3a1a87] dark:text-[#a78bfa] dark:hover:text-[#c4b5fd] transition-colors"
            >
              <span>Try with your own video</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
