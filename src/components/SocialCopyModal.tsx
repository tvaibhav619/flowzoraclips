'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  Share2,
  Video,
  FileText,
  MessageSquare,
  Hash,
  Loader2,
  AlertTriangle,
  Lightbulb,
  Zap,
} from 'lucide-react';
import { CandidateClip, ScriptPreference } from '@/lib/pipeline/types';
import { SocialCopyResult } from '@/lib/pipeline/social-copy';

interface SocialCopyModalProps {
  isOpen: boolean;
  onClose: () => void;
  clip: CandidateClip | null;
  defaultScriptPreference?: ScriptPreference;
}

type PlatformTab = 'youtube' | 'instagram' | 'tiktok' | 'linkedin' | 'x';

export default function SocialCopyModal({
  isOpen,
  onClose,
  clip,
  defaultScriptPreference = 'romanized',
}: SocialCopyModalProps) {
  const [activePlatform, setActivePlatform] = useState<PlatformTab>('youtube');
  const [scriptPreference, setScriptPreference] = useState<ScriptPreference>(defaultScriptPreference);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyData, setCopyData] = useState<SocialCopyResult | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    setScriptPreference(defaultScriptPreference);
  }, [defaultScriptPreference]);

  const fetchSocialCopy = async (script: ScriptPreference) => {
    if (!clip) return;
    setLoading(true);
    setError(null);

    try {
      const fillerCount = (clip.words || []).filter((w) => w.isFiller).length;
      const res = await fetch('/api/pipeline/social-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clipId: clip.id,
          transcriptSnippet: clip.transcriptSnippet,
          reasoning: clip.score.reasoning,
          scriptPreference: script,
          durationSec: clip.duration,
          fillerCount,
        }),
      });

      const json = await res.json();
      if (json.success && json.copy) {
        setCopyData(json.copy);
      } else {
        setError(json.error || 'Could not generate coach review right now.');
      }
    } catch (err: any) {
      console.error('Failed to generate social copy:', err);
      setError(err?.message || 'Failed to reach AI Clip Coach.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && clip) {
      fetchSocialCopy(scriptPreference);
    }
  }, [isOpen, clip, scriptPreference]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !clip) return null;

  const handleCopy = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const currentPlatformText = () => {
    if (!copyData) return '';
    if (activePlatform === 'youtube') return copyData.platformRecommendations.youtubeShorts;
    if (activePlatform === 'instagram') return copyData.platformRecommendations.instagramReels;
    if (activePlatform === 'tiktok') return copyData.platformRecommendations.tiktok || copyData.platformRecommendations.instagramReels;
    if (activePlatform === 'x') return copyData.platformRecommendations.xPost || copyData.hook;
    return copyData.platformRecommendations.linkedInPost;
  };

  const platformLabels: Record<PlatformTab, string> = {
    youtube: 'YouTube Shorts',
    instagram: 'Instagram Reels',
    tiktok: 'TikTok',
    linkedin: 'LinkedIn',
    x: 'X (Twitter)',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-copy-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--fz-border)] bg-[var(--fz-surface)] p-5 sm:p-7 studio-elevation"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--fz-border)] bg-[var(--fz-canvas)] text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] hover:border-[var(--fz-border-strong)] transition-colors cursor-pointer"
          aria-label="Close AI Clip Coach modal"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="pr-12 border-b border-[var(--fz-border)] pb-4">
          <p className="text-xs font-mono text-[var(--fz-ink-muted)] tabular-nums">
            Rank #{clip.rank} · {clip.score.compositeScore}/100 · {clip.duration}s
          </p>
          <h3
            id="social-copy-modal-title"
            className="mt-1 font-display text-xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]"
          >
            AI Clip Coach &amp; post copy
          </h3>
          <p className="text-xs sm:text-sm text-[var(--fz-ink-muted)] mt-0.5">
            Retention tips, 3 A/B hook rewrites, and ready-to-post copy for 5 platforms.
          </p>
        </div>

        {/* Script + Platform controls */}
        <div className="mt-4 flex flex-col gap-3">
          <div
            role="group"
            aria-label="Output language and script"
            className="grid grid-cols-3 sm:inline-flex self-start items-center gap-1 rounded-lg bg-[var(--fz-surface-subtle)] p-1 border border-[var(--fz-border)] w-full sm:w-auto"
          >
            {(
              [
                { id: 'english', label: 'English' },
                { id: 'romanized', label: 'Romanized' },
                { id: 'devanagari', label: 'हिन्दी' },
              ] as const
            ).map((opt) => {
              const active = scriptPreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScriptPreference(opt.id)}
                  className={`rounded-md px-3 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    opt.id === 'devanagari' ? 'lang-hi' : ''
                  } ${
                    active
                      ? 'bg-[var(--fz-accent)] text-[var(--fz-accent-ink)]'
                      : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="tablist"
            aria-label="Target platform"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--fz-surface-subtle)] p-1 border border-[var(--fz-border)]"
          >
            {[
              { id: 'youtube', label: 'Shorts', Icon: Video },
              { id: 'instagram', label: 'Reels', Icon: Share2 },
              { id: 'tiktok', label: 'TikTok', Icon: Zap },
              { id: 'linkedin', label: 'LinkedIn', Icon: FileText },
              { id: 'x', label: 'X', Icon: Hash },
            ].map(({ id, label, Icon }) => {
              const selected = activePlatform === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActivePlatform(id as PlatformTab)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 min-h-[38px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'bg-[var(--fz-surface)] text-[var(--fz-ink)] shadow-sm border border-[var(--fz-border)]'
                      : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="my-12 flex flex-col items-center justify-center text-center" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--fz-accent)] mb-3" aria-hidden="true" />
            <p className="text-sm text-[var(--fz-ink-muted)]">
              Reviewing clip &amp; writing copy for {platformLabels[activePlatform]}...
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[var(--fz-danger)]/35 bg-[var(--fz-danger-soft)] p-4 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 text-[var(--fz-danger)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-2">
              <p className="text-sm text-[var(--fz-ink)]">{error}</p>
              <button
                type="button"
                onClick={() => fetchSocialCopy(scriptPreference)}
                className="rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3.5 min-h-[40px] text-xs font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : copyData ? (
          <div className="mt-5 space-y-5">
            {/* AI Coach Retention Tips */}
            {copyData.coachTips && copyData.coachTips.length > 0 && (
              <div className="rounded-xl border border-[var(--fz-accent)]/25 bg-[var(--fz-accent-soft)] p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fz-accent)]">
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retention &amp; editing coach</span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-[13px] text-[var(--fz-ink)] leading-relaxed">
                  {copyData.coachTips.map((tip, idx) => (
                    <li key={idx} className={`flex items-start gap-2 ${scriptPreference === 'devanagari' ? 'lang-hi' : ''}`}>
                      <span className="font-mono text-[var(--fz-accent)] font-semibold shrink-0">{idx + 1}.</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 3 A/B Hook Variants */}
            {copyData.hookVariants && copyData.hookVariants.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[var(--fz-ink)]">A/B opening hook rewrites</h4>
                <div className="divide-y divide-[var(--fz-border)] rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)]">
                  {copyData.hookVariants.map((variant, idx) => (
                    <div key={idx} className="p-3 flex items-start justify-between gap-3">
                      <p className={`text-xs sm:text-[13px] text-[var(--fz-ink)] leading-relaxed ${scriptPreference === 'devanagari' ? 'lang-hi' : ''}`}>
                        <span className="font-mono text-[11px] font-semibold text-[var(--fz-ink-muted)] mr-2">
                          H{idx + 1}
                        </span>
                        {variant}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCopy(variant, `hook-${idx}`)}
                        aria-label={`Copy hook variant ${idx + 1}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--fz-border)] bg-[var(--fz-surface)] px-2.5 min-h-[34px] text-[11px] font-semibold text-[var(--fz-ink)] hover:border-[var(--fz-accent)] cursor-pointer"
                      >
                        {copiedField === `hook-${idx}` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedField === `hook-${idx}` ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Full platform copy */}
            <div className="rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)] p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-xs font-semibold text-[var(--fz-ink)]">
                  Full copy · {platformLabels[activePlatform]}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(currentPlatformText(), 'platform')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fz-accent)] px-3.5 min-h-[38px] text-xs font-semibold text-[var(--fz-accent-ink)] hover:bg-[var(--fz-accent-hover)] transition-colors cursor-pointer"
                >
                  {copiedField === 'platform' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy all</span>
                    </>
                  )}
                </button>
              </div>
              <pre
                className={`text-sm text-[var(--fz-ink)] whitespace-pre-wrap font-sans leading-relaxed ${
                  scriptPreference === 'devanagari' ? 'lang-hi' : ''
                }`}
              >
                {currentPlatformText()}
              </pre>
            </div>

            <div className="divide-y divide-[var(--fz-border)] border-y border-[var(--fz-border)]">
              {[
                { key: 'title', label: 'Title / Headline', value: copyData.title, icon: null },
                { key: 'hashtags', label: 'Hashtags', value: copyData.hashtags.join(' '), icon: Hash, mono: true },
                { key: 'pinned', label: 'Pinned comment prompt', value: copyData.pinnedComment, icon: MessageSquare },
              ].map((item) => (
                <div key={item.key} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fz-ink-muted)]">
                      {item.icon && <item.icon className="h-3.5 w-3.5" aria-hidden="true" />}
                      {item.label}
                    </span>
                    <p
                      className={`text-sm text-[var(--fz-ink)] leading-relaxed break-words ${
                        item.mono ? 'font-mono text-xs' : scriptPreference === 'devanagari' ? 'lang-hi' : ''
                      }`}
                    >
                      {item.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.value, item.key)}
                    aria-label={`Copy ${item.label}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--fz-border)] bg-[var(--fz-surface)] px-3 min-h-[38px] text-xs font-semibold text-[var(--fz-ink)] hover:border-[var(--fz-accent)] hover:text-[var(--fz-accent)] transition-colors cursor-pointer"
                  >
                    {copiedField === item.key ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{copiedField === item.key ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
