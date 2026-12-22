'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    question: 'How does FLOWZORA Clips work?',
    answer:
      'Drop a long-form video or audio file (MP4, MOV, MP3, WAV). The pipeline transcribes speech with word-level timestamps using Cloudflare Whisper Turbo (with automatic Groq backup), snaps segments to natural sentence boundaries, scores candidates across four dimensions with Google Gemini and audio-signal evidence, and reframes the best 10 moments into vertical clips with animated subtitles.',
  },
  {
    question: 'What kind of videos are supported?',
    answer:
      'Podcasts, sit-down interviews, educational talks, webinars, tutorials, commentaries, tech discussions, and conversational video formats. Direct uploads support MP4, MOV, MP3, and WAV files.',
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
      'Basic tools slice recordings on a rigid timer (0:00–1:00, 1:00–2:00), chopping words and thoughts in half. FLOWZORA Clips snaps every clip to complete sentence boundaries and removes overlapping duplicates before ranking the top moments.',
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
      'Up to 10 top-ranked clips per video, each between 15 and 90 seconds. Shorter recordings with fewer strong moments return fewer clips rather than filler.',
  },
  {
    question: 'What happens when a free API quota runs out?',
    answer:
      'The pipeline fails over automatically: Cloudflare Whisper hands off to Groq Whisper for transcription, and Gemini scoring hands off to Groq LLM so ranking keeps working without interruption. You can inspect estimated headroom in the daily quota disclosure above.',
  },
];

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="relative border-t border-[#141416]/[0.06] dark:border-white/[0.07] bg-[#f4f4f3] dark:bg-[#0b0b10] py-20 sm:py-28 scroll-mt-16 transition-colors duration-200"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] text-[#141416] dark:text-white text-center">
          Questions
        </h2>

        <div className="mt-12 divide-y divide-[#141416]/[0.1] dark:divide-white/[0.1] border-y border-[#141416]/[0.1] dark:border-white/[0.1]">
          {FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={faq.question}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left text-[15px] sm:text-base font-medium text-[#141416] dark:text-[#f4f4f5] hover:text-[#4822a5] dark:hover:text-[#a78bfa] transition-colors cursor-pointer min-h-[56px]"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#6b6e75] dark:text-[#8b91a1] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#4822a5] dark:text-[#a78bfa]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-5 pr-8 text-sm leading-relaxed text-[#3c4659] dark:text-[#b4b9c7]">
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
