'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ArrowRight } from 'lucide-react';

interface Step {
  id: string;
  number: string;
  shortLabel: string;
  title: string;
  description: string;
  details: string[];
  stack: string;
  engine: string;
  format: string;
}

const STEPS: Step[] = [
  {
    id: 'ingest',
    number: '01',
    shortLabel: 'Upload',
    title: '01. Ingestion & Audio Extraction',
    description:
      'Drop your long-form podcast or video file (MP4, MOV, MP3, WAV). The pipeline probes the true duration, extracts clean mono audio, and streams large recordings directly to Cloudflare R2 without serverless size bottlenecks.',
    details: [
      'Accepts podcast recordings, Zoom interviews, and multi-track studio exports',
      'Supports auto-detect, English, Hindi, and Hinglish speech vocabularies',
      'Automatically chunks large recordings into overlapping segments',
    ],
    stack: 'Cloudflare R2 · Presigned S3 · FFmpeg',
    engine: 'Direct streaming',
    format: 'Up to 500 MB · 3 hours',
  },
  {
    id: 'transcribe',
    number: '02',
    shortLabel: 'Transcribe',
    title: '02. Word-Level Transcription & Fillers',
    description:
      'Speech is transcribed with word timestamps using Cloudflare Workers AI Whisper Large v3 Turbo first. If it hits its daily allowance or errors, Groq Whisper automatically takes over as backup with smaller sub-chunks.',
    details: [
      'Sub-word timing keeps animated captions locked tightly to speech',
      'Strict failover order: Cloudflare primary, Groq backup on limit or error',
      'Flags English and Hindi/Hinglish fillers (“um”, “मतलब”, “यार”) for optional trimming',
    ],
    stack: 'Whisper Large v3 Turbo · Groq Backup',
    engine: 'Word-level sync',
    format: 'Auto · EN · HI · Hinglish',
  },
  {
    id: 'score',
    number: '03',
    shortLabel: 'Rank & Score',
    title: '03. Semantic Windowing & 4D Scoring',
    description:
      'Candidate windows (15–90 seconds) snap strictly to natural sentence boundaries. Google Gemini evaluates every segment across four transparent dimensions, boosted by zero-cost audio signals like laughter and energy peaks.',
    details: [
      'Hook Strength (0–10): Does the opening 3–5 seconds earn attention?',
      'Standalone Coherence (0–10): Complete context without the full episode',
      'Emotional Payoff & Trend Alignment (0–10): Clear takeaway and resonance',
      'Audio-signal boost (up to +8): Energy peaks, laughter, and clean endings',
    ],
    stack: 'Gemini API · Groq LLM Backup · Signal Fusion',
    engine: '4-dimension rubric',
    format: 'No fixed clip cap',
  },
  {
    id: 'reframe',
    number: '04',
    shortLabel: 'Export',
    title: '04. Scene-Aware Reframe & Export',
    description:
      'Active speakers stay centered in vertical 9:16 video. When the footage switches to slides, screen shares, or b-roll, framing gracefully falls back to center-crop instead of jittering.',
    details: [
      'Eliminates the empty-chair glitch common in face-only reframers',
      'Live preview studio with word-by-word animated subtitles',
      'Interactive -1s / +1s start and end nudging before download',
      'One-click export for Reels, Shorts, TikTok, 1:1, or 16:9',
    ],
    stack: 'Browser MP4 Export · FFmpeg Worker',
    engine: 'Scene-aware crop',
    format: '9:16 · 1:1 · 16:9 MP4',
  },
];

export default function HowItWorks() {
  const [activeStepId, setActiveStepId] = useState<string>('ingest');
  const activeStep = STEPS.find((s) => s.id === activeStepId) || STEPS[0];

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveStepId(STEPS[(idx + 1) % STEPS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveStepId(STEPS[(idx - 1 + STEPS.length) % STEPS.length].id);
    }
  };

  return (
    <section
      id="how-it-works"
      className="border-t border-[var(--fz-border)] bg-[var(--fz-canvas)] py-20 sm:py-24 scroll-mt-16 transition-colors duration-200"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--fz-ink)] text-balance">
            From raw recording to ready-to-post clips
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[var(--fz-ink-body)] leading-relaxed">
            Four automated stages engineered for real spoken podcasts—no manual scrubbing or rigid 60-second timer slices.
          </p>
        </div>

        {/* Underline Step Tabs */}
        <div
          role="tablist"
          aria-label="Pipeline stages"
          className="mt-10 flex flex-wrap gap-2 border-b border-[var(--fz-border)]"
        >
          {STEPS.map((step, idx) => {
            const isActive = step.id === activeStepId;
            return (
              <button
                key={step.id}
                id={`step-tab-${step.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`step-panel-${step.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveStepId(step.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className={`relative inline-flex items-center gap-2 px-4 min-h-[48px] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[var(--fz-ink)] after:absolute after:bottom-0 after:inset-x-0 after:h-[2px] after:bg-[var(--fz-accent)]'
                    : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)]'
                }`}
              >
                <span className="font-mono text-xs tabular-nums text-[var(--fz-accent)]">
                  {step.number}
                </span>
                <span>{step.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active Step Content (Open layout on canvas, zero box-in-box) */}
        <div
          id={`step-panel-${activeStep.id}`}
          role="tabpanel"
          aria-labelledby={`step-tab-${activeStep.id}`}
          className="mt-8 grid grid-cols-1 lg:grid-cols-[1.5fr_0.8fr] gap-10 items-start"
        >
          <div>
            <p className="text-xs font-medium text-[var(--fz-ink-muted)]">
              {activeStep.stack}
            </p>
            <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--fz-ink)]">
              {activeStep.title}
            </h3>
            <p className="mt-3 text-[15px] text-[var(--fz-ink-body)] leading-relaxed max-w-2xl">
              {activeStep.description}
            </p>

            <ul className="mt-6 space-y-3">
              {activeStep.details.map((detail, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-[var(--fz-ink)] leading-relaxed"
                >
                  <CheckCircle2 className="h-4 w-4 text-[var(--fz-accent)] shrink-0 mt-1" aria-hidden="true" />
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t lg:border-t-0 lg:border-l border-[var(--fz-border)] pt-6 lg:pt-0 lg:pl-8 space-y-6">
            <dl className="space-y-5 text-sm">
              <div>
                <dt className="text-xs text-[var(--fz-ink-muted)]">Stage focus</dt>
                <dd className="mt-1 font-semibold text-[var(--fz-ink)]">{activeStep.engine}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--fz-ink-muted)]">Limits &amp; output</dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-[var(--fz-ink)] tabular-nums">
                  {activeStep.format}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--fz-ink-muted)]">Execution mode</dt>
                <dd className="mt-1 font-semibold text-[var(--fz-ink)]">Fully automated</dd>
              </div>
            </dl>

            <Link
              href="/#app"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[var(--fz-ink)] px-5 min-h-[44px] text-sm font-semibold text-[var(--fz-canvas)] hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <span>Upload a video</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
