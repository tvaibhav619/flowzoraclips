import React from 'react';

const DIMENSIONS = [
  {
    index: '01',
    title: 'Hook Strength',
    range: '0 – 10',
    description:
      'Evaluates the opening 3–5 seconds. Does the speaker lead with a surprising claim, bold number, contrarian angle, or open curiosity loop that earns attention?',
  },
  {
    index: '02',
    title: 'Standalone Coherence',
    range: '0 – 10',
    description:
      'Checks whether a stranger can understand the clip with zero prior context. Segments with dangling pronouns or unintroduced names are downranked or re-snapped.',
  },
  {
    index: '03',
    title: 'Emotional Payoff',
    range: '0 – 10',
    description:
      'Scores the ending of the moment. Does it actually pay off the hook with a concrete lesson, memorable punchline, or genuine turning point?',
  },
  {
    index: '04',
    title: 'Topic-Trend Alignment',
    range: '0 – 10',
    description:
      'Measures resonance with creator, startup, career, finance, tech, and culture conversations that travel well on Shorts, Reels, and LinkedIn.',
  },
];

export default function ScoringExplainer() {
  return (
    <section
      id="scoring"
      className="vizard-blush-wash relative border-t border-[#141416]/[0.06] dark:border-white/[0.07] py-20 sm:py-28 scroll-mt-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-[0.06em] text-[#4822a5] dark:text-[#a78bfa] uppercase">
            Transparent scoring
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-5xl font-semibold tracking-[-0.025em] text-[#141416] dark:text-white text-balance">
            Clear reasoning, not a black-box virality number
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed">
            Instead of showing an unexplained “89% Viral” label, FLOWZORA Clips scores every candidate across four dimensions via Google Gemini (with automatic Groq LLM backup), then layers in zero-cost audio cues from the room.
          </p>
        </div>

        {/* 2x2 Dimension Grid */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {DIMENSIONS.map((item) => (
            <div
              key={item.index}
              className="rounded-2xl border border-[#141416]/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#13131a]/90 p-6 sm:p-7 transition-colors hover:border-[#4822a5]/25 dark:hover:border-[#a78bfa]/35"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[#141416] dark:text-white">
                  {item.index}. {item.title}
                </h3>
                <span className="font-mono text-xs font-medium text-[#4822a5] dark:text-[#a78bfa] tabular-nums whitespace-nowrap shrink-0">
                  {item.range}
                </span>
              </div>
              <p className="mt-2.5 text-sm text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* Bottom Supporting Strip (Hairline columns, no card soup) */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-[#141416]/[0.09] dark:border-white/[0.09] pt-10">
          <div>
            <p className="text-xs font-medium text-[#6b6e75] dark:text-[#8b91a1]">Audio-signal fusion</p>
            <h3 className="mt-1.5 font-display text-xl font-semibold tracking-[-0.02em] text-[#141416] dark:text-white">
              Words judged by AI, moments confirmed by sound
            </h3>
            <p className="mt-2 text-sm text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed">
              Every candidate earns up to +8 points locally from laughter peaks, excited pacing, clean pauses at entry, and resolved endings—never penalized, and zero extra API cost.
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#6b6e75] dark:text-[#8b91a1]">Context-complete cuts</p>
            <h3 className="mt-1.5 font-display text-xl font-semibold tracking-[-0.02em] text-[#141416] dark:text-white">
              Top 10 clips per video, never cut mid-sentence
            </h3>
            <p className="mt-2 text-sm text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed">
              Overlapping candidates are deduplicated and ranked best-first. Windows prefer tight 35-second cuts but extend to the next natural sentence boundary (up to 90 seconds) whenever the idea needs room.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
