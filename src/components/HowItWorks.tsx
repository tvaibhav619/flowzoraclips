'use client';

import React, { useState } from 'react';
import { Upload, Cpu, Video, CheckCircle2, ArrowRight, AudioWaveform } from 'lucide-react';

interface Step {
  id: string;
  number: string;
  shortLabel: string;
  title: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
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
    summary: 'Direct Cloudflare R2 presigned streaming',
    icon: Upload,
    description:
      'Drop your long-form podcast or video file (MP4, MOV, MP3, WAV). The pipeline extracts clean audio and streams large recordings directly to Cloudflare R2 without serverless size bottlenecks.',
    details: [
      'Accepts podcast recordings, Zoom interviews, and multi-track studio exports',
      'Handles auto-detect, English, Hindi, and Hinglish speech vocabularies',
      'Probes exact duration from the file header before uploading',
    ],
    stack: 'Cloudflare R2 · Presigned S3 · FFmpeg',
    engine: 'Direct streaming',
    format: 'MP4, MOV, MP3, WAV',
  },
  {
    id: 'transcribe',
    number: '02',
    shortLabel: 'Transcribe',
    title: '02. Word-Level Transcription & Filler Detection',
    summary: 'Cloudflare Whisper Turbo first, Groq backup on limit',
    icon: AudioWaveform,
    description:
      'Speech is transcribed with millisecond word timestamps using Cloudflare Workers AI Whisper Large v3 Turbo first. If it hits its daily cap, Groq Whisper automatically takes over as backup.',
    details: [
      'Sub-word timing keeps animated captions locked tightly to speech',
      'Strict failover order: Cloudflare primary, Groq only on limit or error',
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
    summary: 'Sentence-snapped cuts with transparent AI reasoning',
    icon: Cpu,
    description:
      'Candidate windows (15–90 seconds) snap strictly to natural sentence boundaries. Google Gemini evaluates every segment across four transparent dimensions, boosted by zero-cost audio signals like laughter and energy peaks.',
    details: [
      'Hook Strength (0–10): Does the first 3–5 seconds stop the scroll?',
      'Standalone Coherence (0–10): Complete context without watching the full episode',
      'Emotional Payoff & Trend Alignment (0–10): Clear takeaway and audience resonance',
      'Audio-signal boost (up to +8): Energy bursts, laughter peaks, clean endings',
    ],
    stack: 'Gemini API · Groq LLM Backup · Signal Fusion',
    engine: '4-dimension rubric',
    format: 'Top 10 clips / video',
  },
  {
    id: 'reframe',
    number: '04',
    shortLabel: 'Reframe & Export',
    title: '04. Scene-Aware 9:16 Reframe & Export',
    summary: 'Active speaker framing with clean slide fallbacks',
    icon: Video,
    description:
      'Active speakers stay centered in vertical 9:16 video. When the footage switches to slides, screen shares, or b-roll, framing gracefully falls back to center-crop instead of jittering.',
    details: [
      'Eliminates the “empty chair” glitch common in face-only reframers',
      'Live preview studio with word-by-word animated subtitles',
      'Interactive -1s / +1s start and end nudging before download',
      'One-click export for Reels, Shorts, TikTok, 1:1, or 16:9',
    ],
    stack: 'FFmpeg Worker · Client MP4 Export · 9:16 / 1:1 / 16:9',
    engine: 'Scene-aware crop',
    format: '1080×1920 MP4',
  },
];

export default function HowItWorks() {
  const [activeStepId, setActiveStepId] = useState<string>('ingest');
  const activeStep = STEPS.find((s) => s.id === activeStepId) || STEPS[0];

  return (
    <section
      id="how-it-works"
      className="relative border-t border-[#141416]/[0.06] dark:border-white/[0.07] bg-[#f4f4f3] dark:bg-[#0b0b10] py-20 sm:py-28 scroll-mt-16 transition-colors duration-200"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-[0.06em] text-[#4822a5] dark:text-[#a78bfa] uppercase">
            How it works
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-5xl font-semibold tracking-[-0.025em] text-[#141416] dark:text-white text-balance">
            From raw recording to ready-to-post vertical clips
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed">
            Four automated stages engineered for real spoken podcasts—no manual scrubbing or rigid 60-second timer slices.
          </p>
        </div>

        {/* Step Navigation */}
        <div
          role="tablist"
          aria-label="Pipeline steps"
          className="mt-10 inline-flex flex-wrap gap-1.5 rounded-2xl sm:rounded-full bg-white dark:bg-[#13131a] p-1.5 border border-[#141416]/[0.08] dark:border-white/[0.09]"
        >
          {STEPS.map((step) => {
            const isActive = step.id === activeStepId;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveStepId(step.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                  isActive
                    ? 'bg-[#141416] text-[#f4f4f3] dark:bg-white dark:text-[#0b0b10]'
                    : 'text-[#3c4659] hover:text-[#141416] hover:bg-[#f4f4f3] dark:text-[#b4b9c7] dark:hover:text-white dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  {step.number}
                </span>
                <span>{step.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active Step Panel */}
        <div className="mt-6 rounded-[24px] border border-[#141416]/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#13131a] p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row items-stretch justify-between gap-10">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#6b6e75] dark:text-[#8b91a1]">
                {activeStep.stack}
              </p>
              <h3 className="mt-2 font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#141416] dark:text-white">
                {activeStep.title}
              </h3>
              <p className="mt-3 text-sm sm:text-[15px] text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed max-w-2xl">
                {activeStep.description}
              </p>

              <ul className="mt-6 space-y-3">
                {activeStep.details.map((detail, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-[#141416] dark:text-[#e4e6ed]"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#4822a5] dark:text-[#a78bfa] shrink-0 mt-0.5" />
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Quiet Spec Column */}
            <div className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-[#141416]/[0.08] dark:border-white/[0.09] pt-6 lg:pt-0 lg:pl-8 flex flex-col justify-between gap-6">
              <dl className="space-y-4 text-sm">
                <div>
                  <dt className="text-xs text-[#6b6e75] dark:text-[#8b91a1]">Stage focus</dt>
                  <dd className="mt-0.5 font-medium text-[#141416] dark:text-white">{activeStep.engine}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6b6e75] dark:text-[#8b91a1]">Output &amp; compatibility</dt>
                  <dd className="mt-0.5 font-mono text-[13px] font-medium text-[#141416] dark:text-white tabular-nums">
                    {activeStep.format}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6b6e75] dark:text-[#8b91a1]">Pipeline mode</dt>
                  <dd className="mt-0.5 font-medium text-[#141416] dark:text-white">Fully automated</dd>
                </div>
              </dl>

              <a
                href="#app"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4822a5] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#3a1a87] dark:bg-[#6d4aff] dark:hover:bg-[#7c5cfa] transition-colors whitespace-nowrap min-h-[42px]"
              >
                <span>Upload a video</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
