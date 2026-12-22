'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    question: 'How does FLOWZORA Clips work?',
    answer:
      'Drop a long-form video or audio file (MP4, MOV, MP3, WAV). The pipeline transcribes speech with word-level timestamps using Cloudflare Whisper Turbo (with automatic Groq backup), snaps segments to natural sentence boundaries, scores candidates across four dimensions with Google Gemini and audio-signal evidence, and reframes every qualifying moment into vertical clips with animated subtitles.',
  },
  {
    question: 'What kind of videos are supported?',
    answer:
      'Podcasts, sit-down interviews, educational talks, webinars, tutorials, commentaries, tech discussions, and conversational video formats. Direct uploads support MP4, MOV, WebM, MKV, MP3, WAV, and M4A up to 500 MB and 3 hours.',
  },
  {
    question: 'What languages are supported?',
    answer:
      'English, Hindi, Hinglish, and automatic language detection. Word-level timing keeps captions accurate and properly shaped in both Latin and Devanagari scripts.',
  },
  {
    question: 'Is FLOWZORA Clips free?',
    answer:
      'Yes. FLOWZORA Clips is currently free during public beta—every qualifying clip ranked best-first with no fixed clip cap, credit card, or forced recurring subscription required.',
  },
  {
    question: 'How is FLOWZORA Clips different from fixed-interval clippers?',
    answer:
      'Basic tools slice recordings on a rigid timer (0:00–1:00, 1:00–2:00), chopping words and thoughts in half. FLOWZORA Clips snaps every clip to complete sentence boundaries and removes overlapping duplicates before ranking the best moments.',
  },
  {
    question: 'Can it reframe slides, screen shares, and b-roll?',
    answer:
      'Yes. Instead of jittering or snapping to an empty chair when no face is visible, scene-aware reframing falls back smoothly to center-crop or the last good frame.',
  },
  {
    question: 'Why show four scoring dimensions instead of one score?',
    answer:
      'An opaque “87% Viral” badge gives you nothing to act on. Breaking every clip into Hook Strength, Standalone Coherence, Emotional Payoff, and Topic-Trend Alignment—plus a one-line reasoning note—makes it obvious which clips deserve posting first.',
  },
  {
    question: 'How many clips do I get and how long are they?',
    answer:
      'There is no fixed clip-count cap. You receive every qualifying, deduplicated moment ranked best-first, each lasting up to 90 seconds and snapped cleanly to sentence boundaries.',
  },
  {
    question: 'What happens when a free API quota runs out?',
    answer:
      'The pipeline fails over automatically: Cloudflare Whisper hands off to Groq Whisper (splitting long audio into smaller overlapping sub-chunks), and Gemini scoring hands off to Groq LLM so ranking keeps working without interruption.',
  },
];

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="border-t border-[var(--fz-border)] bg-[var(--fz-canvas)] py-20 sm:py-24 scroll-mt-16 transition-colors duration-200"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--fz-ink)] text-center">
          Frequently asked questions
        </h2>

        <div className="mt-10 divide-y divide-[var(--fz-border)] border-y border-[var(--fz-border)]">
          {FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            return (
              <div key={faq.question}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left text-[15px] sm:text-base font-semibold text-[var(--fz-ink)] hover:text-[var(--fz-accent)] transition-colors cursor-pointer min-h-[56px]"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-[var(--fz-ink-muted)] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[var(--fz-accent)]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p
                    id={panelId}
                    className="pb-5 pr-8 text-sm sm:text-[15px] leading-relaxed text-[var(--fz-ink-body)]"
                  >
                    {faq.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
