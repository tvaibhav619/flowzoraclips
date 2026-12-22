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
} from 'lucide-react';
import { CandidateClip, ScriptPreference } from '@/lib/pipeline/types';
import { SocialCopyResult } from '@/lib/pipeline/social-copy';

interface SocialCopyModalProps {
  isOpen: boolean;
  onClose: () => void;
  clip: CandidateClip | null;
  defaultScriptPreference?: ScriptPreference;
}

export default function SocialCopyModal({
  isOpen,
  onClose,
  clip,
  defaultScriptPreference = 'romanized',
}: SocialCopyModalProps) {
  const [activePlatform, setActivePlatform] = useState<'youtube' | 'instagram' | 'linkedin'>('youtube');
  const [scriptPreference, setScriptPreference] = useState<ScriptPreference>(defaultScriptPreference);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyData, setCopyData] = useState<SocialCopyResult | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchSocialCopy = async (script: ScriptPreference) => {
    if (!clip) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/pipeline/social-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clipId: clip.id,
          transcriptSnippet: clip.transcriptSnippet,
          reasoning: clip.score.reasoning,
          scriptPreference: script,
          durationSec: clip.duration,
        }),
      });

      const json = await res.json();
      if (json.success && json.copy) {
        setCopyData(json.copy);
      } else {
        setError(json.error || 'Could not generate social copy right now.');
      }
    } catch (err: any) {
      console.error('Failed to generate social copy:', err);
      setError(err?.message || 'Failed to reach social copy generator.');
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
    return copyData.platformRecommendations.linkedInPost;
  };

  const platformLabel =
    activePlatform === 'youtube'
      ? 'YouTube Shorts'
      : activePlatform === 'instagram'
        ? 'Instagram Reels'
        : 'LinkedIn Post';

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
          aria-label="Close social copy modal"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="pr-12 border-b border-[var(--fz-border)] pb-4">
          <p className="text-xs font-mono text-[var(--fz-ink-muted)] tabular-nums">
            Rank #{clip.rank} · {clip.score.compositeScore}/100
          </p>
          <h3
            id="social-copy-modal-title"
            className="mt-1 font-display text-xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]"
          >
            Social copy &amp; hashtags
          </h3>
          <p className="text-xs sm:text-sm text-[var(--fz-ink-muted)] mt-0.5">
            Ready-to-post titles, hooks, hashtags, and pinned comment prompts.
          </p>
        </div>

        {/* Script + Platform controls */}
        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Target platform"
            className="grid grid-cols-3 sm:flex items-center gap-1 rounded-lg bg-[var(--fz-surface-subtle)] p-1 border border-[var(--fz-border)]"
          >
            {[
              { id: 'youtube', label: 'Shorts', Icon: Video },
              { id: 'instagram', label: 'Reels', Icon: Share2 },
              { id: 'linkedin', label: 'LinkedIn', Icon: FileText },
            ].map(({ id, label, Icon }) => {
              const selected = activePlatform === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActivePlatform(id as 'youtube' | 'instagram' | 'linkedin')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 min-h-[40px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

          <div
            role="group"
            aria-label="Caption script"
            className="grid grid-cols-3 sm:flex items-center gap-1 rounded-lg bg-[var(--fz-surface-subtle)] p-1 border border-[var(--fz-border)]"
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
                  className={`rounded-md px-2.5 min-h-[40px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
        </div>

        {/* Body */}
        {loading ? (
          <div className="my-12 flex flex-col items-center justify-center text-center" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--fz-accent)] mb-3" aria-hidden="true" />
            <p className="text-sm text-[var(--fz-ink-muted)]">Generating copy for {platformLabel}...</p>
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
            <div className="rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)] p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-xs font-semibold text-[var(--fz-ink)]">
                  Full copy · {platformLabel}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(currentPlatformText(), 'platform')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fz-accent)] px-3.5 min-h-[40px] text-xs font-semibold text-[var(--fz-accent-ink)] hover:bg-[var(--fz-accent-hover)] transition-colors cursor-pointer"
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
              <pre className="text-sm text-[var(--fz-ink)] whitespace-pre-wrap font-sans leading-relaxed">
                {currentPlatformText()}
              </pre>
            </div>

            <div className="divide-y divide-[var(--fz-border)] border-y border-[var(--fz-border)]">
              {[
                { key: 'title', label: 'Title / Headline', value: copyData.title, icon: null },
                { key: 'hook', label: 'Opening hook', value: copyData.hook, icon: null },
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
                        item.mono ? 'font-mono text-xs' : ''
                      }`}
                    >
                      {item.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.value, item.key)}
                    aria-label={`Copy ${item.label}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--fz-border)] bg-[var(--fz-surface)] px-3 min-h-[40px] text-xs font-semibold text-[var(--fz-ink)] hover:border-[var(--fz-accent)] hover:text-[var(--fz-accent)] transition-colors cursor-pointer"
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
