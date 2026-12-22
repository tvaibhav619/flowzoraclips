'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';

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
    <section className="border-t border-[var(--fz-border)] bg-[var(--fz-canvas)] py-8 transition-colors duration-200">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="quota-panel"
          className="flex w-full items-center justify-between gap-4 py-3 text-left min-h-[48px] transition-colors hover:text-[var(--fz-accent)] cursor-pointer"
        >
          <span className="text-sm font-semibold text-[var(--fz-ink)]">
            Daily API quota estimate
          </span>
          <span className="flex items-center gap-3 text-xs text-[var(--fz-ink-muted)]">
            <span className="font-mono tabular-nums">
              Resets in {formatCountdown(summary.resetsInSec)}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180 text-[var(--fz-accent)]' : ''}`}
            />
          </span>
        </button>

        {open && (
          <div id="quota-panel" className="mt-2 pt-4 border-t border-[var(--fz-border)]">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {summary.providers
                .filter((p) => p.limit !== null)
                .map((p) => {
                  const pct = Math.min(100, p.pctUsed ?? 0);
                  const stateLabel = pct >= 90 ? 'Near limit' : pct >= 70 ? 'Moderate' : 'Available';
                  const barClass =
                    pct >= 90
                      ? 'bg-[var(--fz-danger)]'
                      : pct >= 70
                        ? 'bg-[var(--fz-warning)]'
                        : 'bg-[var(--fz-accent)]';

                  return (
                    <div key={p.provider} className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--fz-ink)]">{p.label}</span>
                        <span className="font-mono text-[11px] font-semibold text-[var(--fz-ink-muted)] tabular-nums">
                          {p.remaining} left
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--fz-border)]">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="font-mono text-[11px] text-[var(--fz-ink-muted)] tabular-nums">
                        {formatNum(p.used, p.unit)} / {formatNum(p.limit ?? 0, p.unit)} ·{' '}
                        <span className="font-sans">{stateLabel}</span>
                      </p>
                    </div>
                  );
                })}
            </div>

            <p className="mt-5 text-xs text-[var(--fz-ink-muted)]">
              Estimated from metered usage since midnight PT — shared across this deployment.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
