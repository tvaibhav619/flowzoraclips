import React from 'react';

const DIMENSIONS = [
  {
    index: '01',
    title: 'Hook Strength',
    range: '0–10',
    description:
      'Evaluates the opening 3–5 seconds. Does the speaker lead with a surprising claim, bold number, contrarian angle, or open curiosity loop that earns attention?',
  },
  {
    index: '02',
    title: 'Standalone Coherence',
    range: '0–10',
    description:
      'Checks whether a stranger can understand the clip with zero prior context. Segments with dangling pronouns or unintroduced names are downranked or re-snapped.',
  },
  {
    index: '03',
    title: 'Emotional Payoff',
    range: '0–10',
    description:
      'Scores the ending of the moment. Does it pay off the hook with a concrete lesson, memorable punchline, or genuine turning point?',
  },
  {
    index: '04',
    title: 'Topic-Trend Alignment',
    range: '0–10',
    description:
      'Measures resonance with creator, startup, career, finance, tech, and culture conversations that perform well on Shorts, Reels, and LinkedIn.',
  },
];

export default function ScoringExplainer() {
  return (
    <section
      id="scoring"
      className="border-t border-[var(--fz-border)] bg-[var(--fz-surface)]/45 py-20 sm:py-24 scroll-mt-16 transition-colors duration-200"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--fz-ink)] text-balance">
            Clear reasoning, not a black-box virality number
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[var(--fz-ink-body)] leading-relaxed">
            Instead of showing an unexplained “89% Viral” label, every candidate is evaluated across four dimensions via Google Gemini (with automatic Groq LLM backup), then boosted by zero-cost audio cues.
          </p>
        </div>

        {/* Hairline 2x2 Rubric Matrix */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 border-t border-[var(--fz-border)]">
          {DIMENSIONS.map((item, idx) => (
            <div
              key={item.index}
              className={`py-7 md:py-8 border-b border-[var(--fz-border)] ${
                idx % 2 === 0 ? 'md:pr-10 md:border-r md:border-[var(--fz-border)]' : 'md:pl-10'
              }`}
            >
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--fz-ink)]">
                  <span className="font-mono text-sm font-semibold text-[var(--fz-accent)] mr-2 tabular-nums">
                    {item.index}.
                  </span>
                  {item.title}
                </h3>
                <span className="font-mono text-xs font-semibold text-[var(--fz-ink-muted)] tabular-nums whitespace-nowrap shrink-0">
                  {item.range}
                </span>
              </div>
              <p className="mt-2.5 text-sm text-[var(--fz-ink-body)] leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* Supporting Details Row */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="font-display text-lg font-bold tracking-[-0.015em] text-[var(--fz-ink)]">
              Audio-signal fusion
            </h3>
            <p className="mt-1.5 text-sm text-[var(--fz-ink-body)] leading-relaxed">
              Every candidate earns up to +8 points locally from laughter peaks, energetic pacing, clean entry pauses, and resolved endings—never penalized, with zero extra API cost.
            </p>
          </div>
          <div>
            <h3 className="font-display text-lg font-bold tracking-[-0.015em] text-[var(--fz-ink)]">
              Every qualifying clip, no fixed cap
            </h3>
            <p className="mt-1.5 text-sm text-[var(--fz-ink-body)] leading-relaxed">
              Overlapping candidates are deduplicated and ranked best-first with no artificial quota. Windows span complete ideas up to 90 seconds, snapping to natural sentence boundaries.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
