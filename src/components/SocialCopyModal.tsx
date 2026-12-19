'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  Sparkles,
  Share2,
  Video,
  FileText,
  MessageSquare,
  Hash,
  Loader2,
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
  const [activePlatform, setActivePlatform] = useState<'youtube' | 'instagram' | 'linkedin' | 'all'>('youtube');
  const [scriptPreference, setScriptPreference] = useState<ScriptPreference>(defaultScriptPreference);
  const [loading, setLoading] = useState(false);
  const [copyData, setCopyData] = useState<SocialCopyResult | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchSocialCopy = async (script: ScriptPreference) => {
    if (!clip) return;
    setLoading(true);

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
      }
    } catch (err) {
      console.error('Failed to generate social copy:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && clip) {
      fetchSocialCopy(scriptPreference);
    }
  }, [isOpen, clip, scriptPreference]);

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
    if (activePlatform === 'linkedin') return copyData.platformRecommendations.linkedInPost;
    return `${copyData.title}\n\n${copyData.hook}\n\n${copyData.caption}\n\n${copyData.hashtags.join(' ')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141416]/50 dark:bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-[28px] border border-[#141416]/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#13131a] p-5 sm:p-7 shadow-[0_32px_80px_-24px_rgba(20,20,22,0.28)] dark:shadow-[0_32px_80px_-24px_rgba(0,0,0,0.85)]">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[#141416]/[0.08] bg-[#F4F4F3] text-[#3C4659] hover:text-[#141416] hover:bg-[#EAEAE7] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#b4b9c7] dark:hover:text-white dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Modal Header */}
        <div className="flex flex-wrap items-center gap-2.5 pr-10">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4822A5] dark:bg-[#6d4aff] text-white shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="font-bold text-sm tracking-tight text-[#141416] dark:text-white">
            Social Copy Generator
          </span>
          <span className="text-xs font-mono text-[#626B82] dark:text-[#8b91a1] tabular-nums">
            · Rank #{clip.rank} · {clip.score.compositeScore}/100
          </span>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#141416]/[0.08] dark:border-white/[0.08] pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#141416] dark:text-white tracking-tight">
              Ready-to-Post Captions &amp; Hashtags
            </h3>
            <p className="text-xs text-[#3C4659] dark:text-[#b4b9c7] mt-0.5">
              Generated with Gemini 2.5 Flash for high short-form retention and click-through rate.
            </p>
          </div>

          {/* Script Toggle */}
          <div className="flex items-center gap-1 rounded-full bg-[#F4F4F3] dark:bg-[#1b1b26] p-1 border border-[#141416]/[0.08] dark:border-white/[0.09] shrink-0 w-full sm:w-auto">
            <button
              onClick={() => setScriptPreference('english')}
              className={`flex-1 sm:flex-initial rounded-full px-3 py-1.5 sm:py-1 text-xs font-semibold transition-all text-center whitespace-nowrap cursor-pointer ${
                scriptPreference === 'english'
                  ? 'bg-[#4822A5] dark:bg-[#6d4aff] text-white shadow-sm'
                  : 'text-[#3C4659] hover:text-[#141416] dark:text-[#b4b9c7] dark:hover:text-white'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setScriptPreference('romanized')}
              className={`flex-1 sm:flex-initial rounded-full px-3 py-1.5 sm:py-1 text-xs font-semibold transition-all text-center whitespace-nowrap cursor-pointer ${
                scriptPreference === 'romanized'
                  ? 'bg-[#4822A5] dark:bg-[#6d4aff] text-white shadow-sm'
                  : 'text-[#3C4659] hover:text-[#141416] dark:text-[#b4b9c7] dark:hover:text-white'
              }`}
            >
              Romanized
            </button>
            <button
              onClick={() => setScriptPreference('devanagari')}
              className={`flex-1 sm:flex-initial rounded-full px-3 py-1.5 sm:py-1 text-xs font-semibold transition-all text-center whitespace-nowrap cursor-pointer font-[var(--font-devanagari)] ${
                scriptPreference === 'devanagari'
                  ? 'bg-[#4822A5] dark:bg-[#6d4aff] text-white shadow-sm'
                  : 'text-[#3C4659] hover:text-[#141416] dark:text-[#b4b9c7] dark:hover:text-white'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        {/* Platform Selector Tabs */}
        <div className="mt-4 grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          <button
            onClick={() => setActivePlatform('youtube')}
            className={`flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all min-h-[38px] cursor-pointer whitespace-nowrap ${
              activePlatform === 'youtube'
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0b0b10]'
                : 'bg-[#F4F4F3] text-[#3C4659] hover:text-[#141416] border border-[#141416]/[0.08] dark:bg-[#1b1b26] dark:text-[#b4b9c7] dark:hover:text-white dark:border-white/[0.09]'
            }`}
          >
            <Video className="h-3.5 w-3.5 shrink-0" />
            <span>YouTube<span className="hidden xs:inline"> Shorts</span></span>
          </button>
          <button
            onClick={() => setActivePlatform('instagram')}
            className={`flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all min-h-[38px] cursor-pointer whitespace-nowrap ${
              activePlatform === 'instagram'
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0b0b10]'
                : 'bg-[#F4F4F3] text-[#3C4659] hover:text-[#141416] border border-[#141416]/[0.08] dark:bg-[#1b1b26] dark:text-[#b4b9c7] dark:hover:text-white dark:border-white/[0.09]'
            }`}
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" />
            <span>Instagram<span className="hidden xs:inline"> Reels</span></span>
          </button>
          <button
            onClick={() => setActivePlatform('linkedin')}
            className={`flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all min-h-[38px] cursor-pointer whitespace-nowrap ${
              activePlatform === 'linkedin'
                ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0b0b10]'
                : 'bg-[#F4F4F3] text-[#3C4659] hover:text-[#141416] border border-[#141416]/[0.08] dark:bg-[#1b1b26] dark:text-[#b4b9c7] dark:hover:text-white dark:border-white/[0.09]'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>LinkedIn<span className="hidden xs:inline"> Post</span></span>
          </button>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="my-12 flex flex-col items-center justify-center text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#4822A5] dark:text-[#a78bfa] mb-3" />
            <p className="text-xs text-[#3C4659] dark:text-[#b4b9c7]">Generating social copy with Gemini 2.5 Flash...</p>
          </div>
        ) : copyData ? (
          <div className="mt-5 space-y-4">
            {/* Quick 1-Click Complete Platform Block */}
            <div className="relative rounded-2xl border border-[#4822A5]/15 bg-[#F2EDFF]/60 dark:border-[#a78bfa]/25 dark:bg-[#6d28d9]/15 p-4">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold tracking-tight text-[#4822A5] dark:text-[#c4b5fd]">
                  Full formatted copy · {activePlatform.toUpperCase()}
                </span>
                <button
                  onClick={() => handleCopy(currentPlatformText(), 'platform')}
                  className="flex items-center gap-1.5 rounded-full bg-[#4822A5] dark:bg-[#6d4aff] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3A1A87] dark:hover:bg-[#7c5cfa] transition-colors cursor-pointer"
                >
                  {copiedField === 'platform' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy all</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="text-xs text-[#141416] dark:text-[#e4e6ed] whitespace-pre-wrap font-sans leading-relaxed bg-white dark:bg-[#101018] p-3.5 rounded-xl border border-[#141416]/[0.08] dark:border-white/[0.08]">
                {currentPlatformText()}
              </pre>
            </div>

            {/* Individual Modular Elements */}
            <div className="grid grid-cols-1 gap-3">
              {/* Title */}
              <div className="rounded-2xl border border-[#141416]/[0.08] bg-[#F4F4F3]/60 dark:border-white/[0.08] dark:bg-[#181822] p-3.5">
                <div className="flex items-center justify-between text-xs text-[#3C4659] dark:text-[#b4b9c7] mb-1">
                  <span className="font-semibold text-[#141416] dark:text-white">Title / Headline</span>
                  <button
                    onClick={() => handleCopy(copyData.title, 'title')}
                    className="text-[#4822A5] dark:text-[#a78bfa] hover:underline flex items-center gap-1 text-xs font-medium cursor-pointer"
                  >
                    {copiedField === 'title' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedField === 'title' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs font-semibold text-[#141416] dark:text-[#f4f4f5]">{copyData.title}</p>
              </div>

              {/* Hook */}
              <div className="rounded-2xl border border-[#141416]/[0.08] bg-[#F4F4F3]/60 dark:border-white/[0.08] dark:bg-[#181822] p-3.5">
                <div className="flex items-center justify-between text-xs text-[#3C4659] dark:text-[#b4b9c7] mb-1">
                  <span className="font-semibold text-[#141416] dark:text-white">Opening Hook (First 3 Seconds)</span>
                  <button
                    onClick={() => handleCopy(copyData.hook, 'hook')}
                    className="text-[#4822A5] dark:text-[#a78bfa] hover:underline flex items-center gap-1 text-xs font-medium cursor-pointer"
                  >
                    {copiedField === 'hook' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedField === 'hook' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs text-[#3C4659] dark:text-[#b4b9c7] italic">&ldquo;{copyData.hook}&rdquo;</p>
              </div>

              {/* Hashtags */}
              <div className="rounded-2xl border border-[#141416]/[0.08] bg-[#F4F4F3]/60 dark:border-white/[0.08] dark:bg-[#181822] p-3.5">
                <div className="flex items-center justify-between text-xs text-[#3C4659] dark:text-[#b4b9c7] mb-1.5">
                  <span className="font-semibold text-[#141416] dark:text-white flex items-center gap-1">
                    <Hash className="h-3.5 w-3.5 text-[#4822A5] dark:text-[#a78bfa]" /> Trending Hashtags
                  </span>
                  <button
                    onClick={() => handleCopy(copyData.hashtags.join(' '), 'hashtags')}
                    className="text-[#4822A5] dark:text-[#a78bfa] hover:underline flex items-center gap-1 text-xs font-medium cursor-pointer"
                  >
                    {copiedField === 'hashtags' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedField === 'hashtags' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs text-[#3C4659] dark:text-[#b4b9c7] font-mono leading-relaxed">
                  {copyData.hashtags.join('  ')}
                </p>
              </div>

              {/* Pinned Comment */}
              <div className="rounded-2xl border border-[#141416]/[0.08] bg-[#F4F4F3]/60 dark:border-white/[0.08] dark:bg-[#181822] p-3.5">
                <div className="flex items-center justify-between text-xs text-[#3C4659] dark:text-[#b4b9c7] mb-1">
                  <span className="font-semibold text-[#141416] dark:text-white flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5 text-[#4822A5] dark:text-[#a78bfa]" /> Pinned Comment Question
                  </span>
                  <button
                    onClick={() => handleCopy(copyData.pinnedComment, 'pinned')}
                    className="text-[#4822A5] dark:text-[#a78bfa] hover:underline flex items-center gap-1 text-xs font-medium cursor-pointer"
                  >
                    {copiedField === 'pinned' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedField === 'pinned' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-xs text-[#3C4659] dark:text-[#b4b9c7]">{copyData.pinnedComment}</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
