'use client';

import React, { useMemo, useState } from 'react';
import { Search, Plus, X, Scissors, Replace, Check } from 'lucide-react';
import { ScriptPreference, WordTimestamp } from '@/lib/pipeline/types';

interface TranscriptStudioProps {
  words: WordTimestamp[];
  scriptPreference: ScriptPreference;
  onCreateClip: (startTime: number, endTime: number, words: WordTimestamp[], snippet: string) => void;
  onGlobalReplace: (wrongWord: string, rightWord: string) => number;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export default function TranscriptStudio({
  words,
  scriptPreference,
  onCreateClip,
  onGlobalReplace,
}: TranscriptStudioProps) {
  const [query, setQuery] = useState('');
  const [startIdx, setStartIdx] = useState<number | null>(null);
  const [endIdx, setEndIdx] = useState<number | null>(null);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [wrongWord, setWrongWord] = useState('');
  const [rightWord, setRightWord] = useState('');
  const [replaceFeedback, setReplaceFeedback] = useState<string | null>(null);

  const isDev = scriptPreference === 'devanagari';

  const normalizedQuery = query.trim().toLowerCase();

  const matchingIndices = useMemo(() => {
    if (!normalizedQuery) return new Set<number>();
    const set = new Set<number>();
    words.forEach((w, idx) => {
      const latin = (w.word || '').toLowerCase();
      const dev = (w.devanagari || '').toLowerCase();
      if (latin.includes(normalizedQuery) || (dev && dev.includes(normalizedQuery))) {
        set.add(idx);
      }
    });
    return set;
  }, [words, normalizedQuery]);

  // Group into readable timestamped paragraphs (~28 words or sentence/pause break)
  const paragraphs = useMemo(() => {
    const groups: Array<{ startSec: number; startIdx: number; items: Array<{ word: WordTimestamp; idx: number }> }> = [];
    let current: Array<{ word: WordTimestamp; idx: number }> = [];

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      current.push({ word: w, idx: i });
      const next = words[i + 1];
      const text = isDev && w.devanagari ? w.devanagari : w.word;
      const pause = next ? next.start - w.end >= 1.2 : false;
      const sentenceEnd = /[.?!।॥]\s*$/.test(text);
      const shouldBreak =
        (sentenceEnd && current.length >= 16) ||
        pause ||
        current.length >= 34 ||
        i === words.length - 1;

      if (shouldBreak) {
        groups.push({
          startSec: current[0].word.start,
          startIdx: current[0].idx,
          items: current,
        });
        current = [];
      }
    }
    return groups;
  }, [words, isDev]);

  const selRange = useMemo(() => {
    if (startIdx === null) return null;
    const lo = endIdx === null ? startIdx : Math.min(startIdx, endIdx);
    const hi = endIdx === null ? startIdx : Math.max(startIdx, endIdx);
    const slice = words.slice(lo, hi + 1);
    if (slice.length === 0) return null;
    const s = slice[0].start;
    const e = slice[slice.length - 1].end;
    return { lo, hi, start: s, end: e, duration: Math.max(0.5, e - s), slice };
  }, [startIdx, endIdx, words]);

  const handleWordClick = (idx: number) => {
    if (startIdx === null || (startIdx !== null && endIdx !== null)) {
      setStartIdx(idx);
      setEndIdx(null);
    } else {
      setEndIdx(idx);
    }
  };

  const handleCreate = () => {
    if (!selRange) return;
    const clampedEnd = Math.min(selRange.start + 90, selRange.end);
    const snippet = selRange.slice
      .map((w) => (isDev && w.devanagari ? w.devanagari : w.word))
      .join(' ');
    onCreateClip(selRange.start, clampedEnd, selRange.slice, snippet);
    setStartIdx(null);
    setEndIdx(null);
  };

  const handleReplaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wrongWord.trim() || !rightWord.trim()) return;
    const count = onGlobalReplace(wrongWord.trim(), rightWord.trim());
    setReplaceFeedback(
      count > 0
        ? `Fixed ${count} occurrence${count === 1 ? '' : 's'} across transcript and clips.`
        : `No matches found for "${wrongWord.trim()}".`
    );
    if (count > 0) {
      setWrongWord('');
      setRightWord('');
    }
    setTimeout(() => setReplaceFeedback(null), 4000);
  };

  if (!words || words.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)] p-8 text-center">
        <p className="text-sm font-medium text-[var(--fz-ink)]">Full episode transcript unavailable</p>
        <p className="mt-1 text-xs text-[var(--fz-ink-muted)]">
          Process an episode to search words, fix Hinglish/Hindi spellings across all clips, and cut custom segments.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Find & Replace */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcript (English, Hinglish, or हिन्दी)..."
            aria-label="Search full transcript"
            className="w-full rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-9 pr-9 min-h-[44px] text-sm text-[var(--fz-ink)] placeholder:text-[var(--fz-ink-muted)] focus:border-[var(--fz-accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowFindReplace((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 min-h-[44px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            showFindReplace
              ? 'border-[var(--fz-accent)] bg-[var(--fz-accent-soft)] text-[var(--fz-accent)]'
              : 'border-[var(--fz-border-strong)] bg-[var(--fz-surface)] text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)]'
          }`}
        >
          <Replace className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Fix word everywhere</span>
        </button>
      </div>

      {normalizedQuery && (
        <p className="text-xs font-mono text-[var(--fz-ink-muted)] tabular-nums">
          {matchingIndices.size} match{matchingIndices.size === 1 ? '' : 'es'} for &ldquo;{query.trim()}&rdquo;
        </p>
      )}

      {/* Global Fix Once, Fix Everywhere form */}
      {showFindReplace && (
        <form
          onSubmit={handleReplaceSubmit}
          className="rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)] p-4 space-y-3"
        >
          <p className="text-xs text-[var(--fz-ink-body)]">
            Correct a mis-transcribed name, Hinglish term, or Hindi word once to update the full transcript and every extracted clip.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5">
            <input
              type="text"
              value={wrongWord}
              onChange={(e) => setWrongWord(e.target.value)}
              placeholder="Misheard word"
              aria-label="Word to replace"
              className="rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3 min-h-[44px] text-sm text-[var(--fz-ink)] placeholder:text-[var(--fz-ink-muted)]"
            />
            <input
              type="text"
              value={rightWord}
              onChange={(e) => setRightWord(e.target.value)}
              placeholder="Correct spelling"
              aria-label="Replacement spelling"
              className="rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3 min-h-[44px] text-sm text-[var(--fz-ink)] placeholder:text-[var(--fz-ink-muted)]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-4 min-h-[44px] text-xs font-semibold text-[var(--fz-accent-ink)] cursor-pointer whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replace all</span>
            </button>
          </div>
          {replaceFeedback && (
            <p role="status" className="text-xs font-medium text-[var(--fz-accent)]">
              {replaceFeedback}
            </p>
          )}
        </form>
      )}

      {/* Selection action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--fz-border)] bg-[var(--fz-surface-subtle)] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--fz-ink-body)]">
          <Scissors className="h-3.5 w-3.5 text-[var(--fz-accent)] shrink-0" aria-hidden="true" />
          {selRange ? (
            <span className="font-mono tabular-nums text-[var(--fz-ink)] font-medium">
              Selected {formatClock(selRange.start)}–{formatClock(selRange.end)} ({Math.min(90, selRange.duration).toFixed(1)}s · {selRange.slice.length} words)
              {selRange.duration > 90 && (
                <span className="ml-1.5 text-[var(--fz-warning)] font-sans">capped at 90s</span>
              )}
            </span>
          ) : (
            <span>Click a start word, then an end word to cut a custom clip.</span>
          )}
        </div>
        {selRange && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStartIdx(null);
                setEndIdx(null);
              }}
              className="rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3 min-h-[38px] text-xs font-semibold text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-3.5 min-h-[38px] text-xs font-semibold text-[var(--fz-accent-ink)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create clip</span>
            </button>
          </div>
        )}
      </div>

      {/* Scrollable clickable transcript */}
      <div className="max-h-[440px] overflow-y-auto rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)] divide-y divide-[var(--fz-border)]">
        {paragraphs.map((p) => {
          const hasQueryMatch = normalizedQuery
            ? p.items.some((item) => matchingIndices.has(item.idx))
            : true;
          if (!hasQueryMatch) return null;

          return (
            <div key={p.startIdx} className="p-4 flex flex-col sm:flex-row gap-2 sm:gap-4">
              <span className="font-mono text-xs text-[var(--fz-ink-muted)] tabular-nums shrink-0 sm:w-12 pt-0.5">
                {formatClock(p.startSec)}
              </span>
              <p className={`text-sm leading-relaxed text-[var(--fz-ink)] ${isDev ? 'lang-hi' : ''}`}>
                {p.items.map(({ word: w, idx }) => {
                  const text = isDev && w.devanagari ? w.devanagari : w.word;
                  const inSelection =
                    selRange !== null && idx >= selRange.lo && idx <= selRange.hi;
                  const isMatch = matchingIndices.has(idx);
                  return (
                    <button
                      key={`${idx}-${w.start}`}
                      type="button"
                      onClick={() => handleWordClick(idx)}
                      className={`inline rounded px-0.5 mr-1 text-left transition-colors cursor-pointer ${
                        inSelection
                          ? 'bg-[var(--fz-accent)] text-[var(--fz-accent-ink)] font-semibold'
                          : isMatch
                            ? 'bg-[var(--fz-warning-soft)] text-[var(--fz-ink)] underline decoration-[var(--fz-warning)]'
                            : w.isFiller
                              ? 'underline decoration-dotted decoration-[var(--fz-ink-muted)] text-[var(--fz-ink-muted)] hover:bg-[var(--fz-surface-subtle)]'
                              : 'hover:bg-[var(--fz-accent-soft)] hover:text-[var(--fz-accent)]'
                      }`}
                      title={
                        w.isFiller
                          ? `Filler word at ${formatClock(w.start)} — click to select`
                          : `${formatClock(w.start)} — click to select clip bounds`
                      }
                    >
                      {text}
                    </button>
                  );
                })}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
