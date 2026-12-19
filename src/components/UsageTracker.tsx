'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, ChevronDown } from 'lucide-react';

interface ProviderUsage {
  provider: string;
  label: string;
  unit: string;
  used: number;
  limit: number | null;
  remaining: number | null;
  pctUsed: number | null;
}

interface UsageSummary {
  success: boolean;
  day: string;
  resetsInSec: number;
  providers: ProviderUsage[];
}

function formatCountdown(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return `${h}h ${m}m`;
}

function formatNum(n: number, unit: string): string {
  const rounded = unit === 'tokens' ? Math.round(n).toLocaleString('en-IN') : String(n);
  return `${rounded} ${unit}`;
}

export default function UsageTracker() {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/usage', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) setSummary(data);
    } catch {
      // Quietly omit when API is unavailable
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  if (!summary) return null;

  return (
    <section className="relative bg-[#f4f4f3] dark:bg-[#0b0b10] py-8 sm:py-10 transition-colors duration-200">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#141416]/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#13131a] px-5 py-4 text-left transition-colors hover:border-[#141416]/[0.18] dark:hover:border-white/[0.18] cursor-pointer"
        >
          <span className="flex items-center gap-2.5 text-sm font-medium text-[#141416] dark:text-white">
            <Activity className="h-4 w-4 text-[#4822a5] dark:text-[#a78bfa]" />
            <span>Daily API quota estimate</span>
          </span>
          <span className="flex items-center gap-3 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
            <span className="font-mono tabular-nums">
              Resets in {formatCountdown(summary.resetsInSec)}
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180 text-[#4822a5] dark:text-[#a78bfa]' : ''}`}
            />
          </span>
        </button>

        {open && (
          <div className="mt-3 rounded-2xl border border-[#141416]/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#13131a] p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {summary.providers
                .filter((p) => p.limit !== null)
                .map((p) => {
                  const pct = Math.min(100, p.pctUsed ?? 0);
                  const tone =
                    pct >= 90
                      ? { text: 'text-[#b91c1c] dark:text-[#f87171]', bar: 'bg-[#b91c1c] dark:bg-[#ef4444]' }
                      : pct >= 70
                        ? { text: 'text-[#b45309] dark:text-[#fbbf24]', bar: 'bg-[#b45309] dark:bg-[#f59e0b]' }
                        : { text: 'text-[#4822a5] dark:text-[#a78bfa]', bar: 'bg-[#4822a5] dark:bg-[#7c5cfa]' };

                  return (
                    <div
                      key={p.provider}
                      className="rounded-xl border border-[#141416]/[0.08] dark:border-white/[0.08] bg-[#fbfbfa] dark:bg-[#181822] p-3.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-[#141416] dark:text-white">{p.label}</span>
                        <span className={`font-mono text-[11px] font-semibold tabular-nums ${tone.text}`}>
                          {p.remaining} left
                        </span>
                      </div>
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#141416]/[0.08] dark:bg-white/[0.1]">
                        <div
                          className={`h-full rounded-full transition-all ${tone.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-2 font-mono text-[11px] text-[#6b6e75] dark:text-[#8b91a1] tabular-nums">
                        {formatNum(p.used, p.unit)} / {formatNum(p.limit ?? 0, p.unit)} cap
                      </p>
                    </div>
                  );
                })}
            </div>

            <p className="mt-4 text-xs text-[#6b6e75] dark:text-[#8b91a1]">
              Estimated from metered usage since midnight PT — shared across this deployment.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
