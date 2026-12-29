'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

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
  }>;
}

const CATEGORIES: ShowcaseCategory[] = [
  {
    id: 'podcast',
    label: 'Podcast',
    sourceTitle: 'Creative Founders Episode',
    sourceDuration: '36:51',
    sourceMeta: '37 min · Hinglish & English',
    clipsCount: '8 ranked clips',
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
      },
    ],
  },
  {
    id: 'interview',
    label: 'Interview',
    sourceTitle: 'Design Leadership Sit-Down',
    sourceDuration: '48:12',
    sourceMeta: '48 min · English',
    clipsCount: '11 ranked clips',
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
      },
    ],
  },
  {
    id: 'founder',
    label: 'Founder Talks',
    sourceTitle: 'Building From Zero Fireside',
    sourceDuration: '29:04',
    sourceMeta: '29 min · Hindi & English',
    clipsCount: '9 ranked clips',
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
      },
    ],
  },
  {
    id: 'commentary',
    label: 'Commentary',
    sourceTitle: 'Creator Economy Breakdown',
    sourceDuration: '22:18',
    sourceMeta: '22 min · Auto-detect',
    clipsCount: '7 ranked clips',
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
      },
    ],
  },
];

export default function ShowcaseGallery() {
  const [activeId, setActiveId] = useState<string>('podcast');
  const activeIdx = Math.max(0, CATEGORIES.findIndex((c) => c.id === activeId));
  const current = CATEGORIES[activeIdx];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveId(CATEGORIES[(idx + 1) % CATEGORIES.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveId(CATEGORIES[(idx - 1 + CATEGORIES.length) % CATEGORIES.length].id);
    }
  };

  return (
    <section
      id="showcase"
      className="border-t border-[var(--fz-border)] bg-[var(--fz-surface)]/45 py-20 sm:py-24 scroll-mt-16 transition-colors duration-200"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[var(--fz-border)]">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--fz-ink)] text-balance">
              One episode in, every standout clip out
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--fz-ink-body)] leading-relaxed">
              Every cut snaps cleanly to sentence boundaries, reframes active speakers into 9:16, and arrives ranked across four transparent dimensions.
            </p>
          </div>

          {/* Interactive Category Tabs */}
          <div
            role="tablist"
            aria-label="Example clip categories"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[var(--fz-canvas)] p-1 border border-[var(--fz-border)] self-start lg:self-auto"
          >
            {CATEGORIES.map((cat, idx) => {
              const selected = cat.id === activeId;
              return (
                <button
                  key={cat.id}
                  id={`showcase-tab-${cat.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`showcase-panel-${cat.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveId(cat.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3.5 min-h-[40px] text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                    selected
                      ? 'bg-[var(--fz-surface)] text-[var(--fz-ink)] shadow-sm border border-[var(--fz-border)]'
                      : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] border border-transparent'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Panel */}
        <div
          id={`showcase-panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`showcase-tab-${current.id}`}
          className="mt-10"
        >
          {/* Source Episode Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-8">
            <div className="relative w-full sm:w-56 shrink-0 aspect-video overflow-hidden rounded-xl bg-[#111318] border border-[var(--fz-border)]">
              <img
                src={current.sourceImage}
                alt={current.sourceAlt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
              <span className="absolute bottom-2 right-2 font-mono text-[11px] font-semibold text-white tabular-nums">
                {current.sourceDuration}
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--fz-ink-muted)]">
                Source recording · {current.sourceMeta}
              </p>
              <h3 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--fz-ink)]">
                {current.sourceTitle}
              </h3>
              <p className="text-sm font-semibold text-[var(--fz-accent)] tabular-nums">
                {current.clipsCount} extracted (natural quality-gated count)
              </p>
            </div>
          </div>

          {/* Vertical Output Clips Grid (hairline editorial framing, zero nested card box) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {current.clips.map((clip) => (
              <article key={`${current.id}-${clip.rank}`} className="group flex flex-col">
                <div className="relative w-full aspect-[9/16] max-h-[420px] overflow-hidden rounded-xl bg-[#111318] border border-[var(--fz-border)]">
                  <img
                    src={clip.image}
                    alt={clip.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${clip.objectPos} transition-transform duration-300 group-hover:scale-[1.03]`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/70" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-xs font-mono text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                    <span className="tabular-nums font-semibold">
                      #{clip.rank} · {clip.score}/100
                    </span>
                    <span className="tabular-nums text-white/95">{clip.duration}</span>
                  </div>

                  <div className="absolute inset-x-3 bottom-4">
                    <p className="text-center font-display text-[15px] font-bold leading-snug text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
                      {clip.caption}
                    </p>
                  </div>
                </div>

                <p className="mt-2.5 text-xs text-[var(--fz-ink-muted)] text-center">
                  {clip.platform}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Link
              href="/#app"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 text-sm font-semibold text-[var(--fz-accent)] hover:text-[var(--fz-accent-hover)] transition-colors"
            >
              <span>Try with your own episode</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
