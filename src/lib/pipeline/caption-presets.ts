import { CandidateClip, ScriptPreference, WordTimestamp } from './types';

export type CaptionPresetId =
  | 'studio_violet'
  | 'creator_pop'
  | 'minimal_bar'
  | 'desi_saffron'
  | 'clean_mint'
  | 'word_box';

export type FramingLayout = 'fit' | 'crop' | 'split';

export interface CaptionPreset {
  id: CaptionPresetId;
  name: string;
  description: string;
  highlightHex: string;
  baseTextHex: string;
  upcomingTextHex: string;
  boxBg: string; // CSS/canvas fill or 'transparent'
  boxBorder: string;
  strokeHex: string;
  strokeWidth: number; // canvas px at 1080p
  wordBoxHighlight: boolean; // filled pill behind active word
  defaultUppercase: boolean;
  previewPillBg: string;
}

export const CAPTION_PRESETS: CaptionPreset[] = [
  {
    id: 'studio_violet',
    name: 'Studio Gold',
    description: 'Clean dark pill with crisp high-contrast gold highlight',
    highlightHex: '#FACC15',
    baseTextHex: '#FFFFFF',
    upcomingTextHex: 'rgba(255, 255, 255, 0.65)',
    boxBg: 'rgba(10, 11, 16, 0.88)',
    boxBorder: 'rgba(255, 255, 255, 0.16)',
    strokeHex: '#0A0B10',
    strokeWidth: 6,
    wordBoxHighlight: false,
    defaultUppercase: false,
    previewPillBg: '#0A0B10',
  },
  {
    id: 'creator_pop',
    name: 'Creator Pop',
    description: 'High-impact gold karaoke with thick dark outline',
    highlightHex: '#FACC15',
    baseTextHex: '#FFFFFF',
    upcomingTextHex: 'rgba(255, 255, 255, 0.82)',
    boxBg: 'transparent',
    boxBorder: 'transparent',
    strokeHex: '#000000',
    strokeWidth: 11,
    wordBoxHighlight: false,
    defaultUppercase: true,
    previewPillBg: '#18181B',
  },
  {
    id: 'desi_saffron',
    name: 'Desi Saffron',
    description: 'Warm saffron accent built for Hindi & Hinglish stories',
    highlightHex: '#FB923C',
    baseTextHex: '#FFFFFF',
    upcomingTextHex: 'rgba(255, 255, 255, 0.72)',
    boxBg: 'rgba(15, 13, 12, 0.84)',
    boxBorder: 'rgba(251, 146, 60, 0.3)',
    strokeHex: '#0A0B10',
    strokeWidth: 6,
    wordBoxHighlight: false,
    defaultUppercase: false,
    previewPillBg: '#1C1410',
  },
  {
    id: 'word_box',
    name: 'Active Box',
    description: 'Bold pill highlight moving behind each spoken word',
    highlightHex: '#D97706',
    baseTextHex: '#FFFFFF',
    upcomingTextHex: 'rgba(255, 255, 255, 0.78)',
    boxBg: 'transparent',
    boxBorder: 'transparent',
    strokeHex: '#000000',
    strokeWidth: 9,
    wordBoxHighlight: true,
    defaultUppercase: false,
    previewPillBg: '#0F1016',
  },
  {
    id: 'minimal_bar',
    name: 'Editorial Bar',
    description: 'Crisp high-contrast strip ideal for founder talks',
    highlightHex: '#F4F5F7',
    baseTextHex: '#FFFFFF',
    upcomingTextHex: 'rgba(255, 255, 255, 0.6)',
    boxBg: 'rgba(17, 19, 24, 0.94)',
    boxBorder: 'rgba(255, 255, 255, 0.22)',
    strokeHex: '#0A0B10',
    strokeWidth: 3,
    wordBoxHighlight: false,
    defaultUppercase: false,
    previewPillBg: '#111318',
  },
  {
    id: 'clean_mint',
    name: 'Clean Mint',
    description: 'Bright emerald karaoke pop for explainer reels',
    highlightHex: '#34D399',
    baseTextHex: '#FFFFFF',
    upcomingTextHex: 'rgba(255, 255, 255, 0.68)',
    boxBg: 'rgba(10, 11, 16, 0.86)',
    boxBorder: 'rgba(52, 211, 153, 0.25)',
    strokeHex: '#0A0B10',
    strokeWidth: 6,
    wordBoxHighlight: false,
    defaultUppercase: false,
    previewPillBg: '#0A1612',
  },
];

export function getCaptionPreset(id?: CaptionPresetId): CaptionPreset {
  return CAPTION_PRESETS.find((p) => p.id === id) || CAPTION_PRESETS[0];
}

export interface SmartEditSettings {
  captionPresetId: CaptionPresetId;
  highlightHex: string;
  fontScale: number; // 0.8 to 1.35
  uppercase: boolean;
  showHookTitle: boolean;
  hookTitleText: string;
  showProgressBar: boolean;
  watermarkHandle: string;
  endCardCta: string;
  tightenPauses: boolean;
  pauseThresholdSec: number; // e.g. 0.6s
  skipFillers: boolean;
  smartZoom: boolean;
  framingLayout: FramingLayout;
}

export const DEFAULT_EDIT_SETTINGS: SmartEditSettings = {
  captionPresetId: 'studio_violet',
  highlightHex: '#FACC15',
  fontScale: 1.0,
  uppercase: false,
  showHookTitle: false,
  hookTitleText: '',
  showProgressBar: true,
  watermarkHandle: '',
  endCardCta: '',
  tightenPauses: false,
  pauseThresholdSec: 0.65,
  skipFillers: false,
  smartZoom: false,
  framingLayout: 'fit',
};

export interface BrandKit {
  id: string;
  name: string;
  settings: Partial<SmartEditSettings>;
  defaultScriptPreference: ScriptPreference;
  createdAt: string;
}

const BRAND_KITS_KEY = 'flowzora_brand_kits_v1';

export const DEFAULT_BRAND_KITS: BrandKit[] = [
  {
    id: 'preset-studio-default',
    name: 'FLOWZORA Studio',
    defaultScriptPreference: 'romanized',
    createdAt: '2026-01-01T00:00:00.000Z',
    settings: {
      captionPresetId: 'studio_violet',
      highlightHex: '#FACC15',
      fontScale: 1,
      uppercase: false,
      showProgressBar: true,
      framingLayout: 'fit',
    },
  },
  {
    id: 'preset-hindi-podcast',
    name: 'Hindi / Hinglish Story',
    defaultScriptPreference: 'devanagari',
    createdAt: '2026-01-01T00:00:00.000Z',
    settings: {
      captionPresetId: 'desi_saffron',
      highlightHex: '#FB923C',
      fontScale: 1.08,
      uppercase: false,
      showProgressBar: true,
      tightenPauses: true,
      smartZoom: true,
      framingLayout: 'split',
    },
  },
];

export function loadBrandKits(): BrandKit[] {
  if (typeof window === 'undefined') return DEFAULT_BRAND_KITS;
  try {
    const raw = window.localStorage.getItem(BRAND_KITS_KEY);
    if (!raw) return DEFAULT_BRAND_KITS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_BRAND_KITS;
    return parsed;
  } catch {
    return DEFAULT_BRAND_KITS;
  }
}

export function saveBrandKits(kits: BrandKit[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BRAND_KITS_KEY, JSON.stringify(kits));
  } catch {
    // Ignore quota errors cleanly
  }
}

/**
 * Safely transforms caption text: applies uppercase only to Latin characters
 * so Devanagari matras and combining marks are never altered.
 */
export function formatCaptionWord(text: string, uppercase: boolean): string {
  if (!uppercase) return text;
  // Devanagari code points are unaffected by toUpperCase(), so this is safe
  return text.toUpperCase();
}

export function formatSrtTime(totalSeconds: number): string {
  const safe = Math.max(0, Number.isFinite(totalSeconds) ? totalSeconds : 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const clampedMs = ms === 1000 ? 999 : ms;
  const p = (n: number, z = 2) => String(n).padStart(z, '0');
  return `${p(hours)}:${p(minutes)}:${p(seconds)},${p(clampedMs, 3)}`;
}

/**
 * Generates standard .srt subtitles relative to clipStart (00:00:00,000).
 * Works with Devanagari, Romanized Hinglish, and English word arrays.
 */
export function generateSrtSubtitles(
  words: WordTimestamp[],
  clipStart: number,
  clipDuration: number,
  scriptPreference: ScriptPreference,
  options?: { maxWordsPerCue?: number; fallbackSnippet?: string; uppercase?: boolean }
): string {
  const maxWordsPerCue = options?.maxWordsPerCue ?? 5;
  const isDevanagari = scriptPreference === 'devanagari';
  const uppercase = Boolean(options?.uppercase);

  let normalized = (words || [])
    .map((w) => {
      const s = Number(w.start);
      const e = Number(w.end);
      return { ...w, start: s, end: e };
    })
    .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && (w.word || w.devanagari));

  if (normalized.length === 0 && options?.fallbackSnippet) {
    const parts = options.fallbackSnippet.trim().split(/\s+/).filter(Boolean);
    const step = clipDuration / Math.max(1, parts.length);
    normalized = parts.map((word, idx) => ({
      word,
      start: idx * step,
      end: (idx + 0.92) * step,
    }));
  }

  if (normalized.length === 0) return '';

  const firstStart = normalized[0].start;
  const isAbsolute = clipStart > 0.5 && (firstStart >= clipStart - 3.0 || firstStart > clipDuration);
  const offset = isAbsolute ? clipStart : 0;

  const relWords = normalized
    .map((w) => ({
      ...w,
      relStart: Math.max(0, w.start - offset),
      relEnd: Math.max(0.08, w.end - offset),
      rawEnd: w.end - offset,
    }))
    .filter((w) => w.rawEnd > 0.05 && w.relStart <= clipDuration + 0.5);

  if (relWords.length === 0) return '';

  const cues: Array<{ start: number; end: number; text: string }> = [];
  let bucket: typeof relWords = [];

  for (let i = 0; i < relWords.length; i++) {
    const w = relWords[i];
    bucket.push(w);
    const token = isDevanagari && w.devanagari ? w.devanagari : w.word;
    const next = relWords[i + 1];
    const endsSentence = /[.?!।॥]\s*$/.test(token);
    const pauseAfter = next ? next.relStart - w.relEnd >= 0.45 : false;
    const isLast = i === relWords.length - 1;

    if (bucket.length >= maxWordsPerCue || endsSentence || pauseAfter || isLast) {
      const text = bucket
        .map((item) => {
          const t = isDevanagari && item.devanagari ? item.devanagari : item.word;
          return formatCaptionWord(String(t || '').trim(), uppercase);
        })
        .filter(Boolean)
        .join(' ');
      if (text) {
        cues.push({
          start: bucket[0].relStart,
          end: Math.max(bucket[0].relStart + 0.25, bucket[bucket.length - 1].relEnd),
          text,
        });
      }
      bucket = [];
    }
  }

  return cues
    .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`)
    .join('\n');
}

export interface TimeSegment {
  start: number; // absolute media seconds
  end: number;   // absolute media seconds
}

export interface JumpCutPlan {
  keptSegments: TimeSegment[];
  removedRanges: TimeSegment[];
  savedSeconds: number;
  removedFillers: number;
  removedPauses: number;
}

/**
 * Computes play/export jump-cut segments inside [clipStart, clipEnd] by removing
 * long silences (> pauseThresholdSec) and optionally flagged bilingual filler words.
 */
export function buildJumpCutPlan(
  clipStart: number,
  clipEnd: number,
  words: WordTimestamp[],
  options: { tightenPauses: boolean; pauseThresholdSec?: number; skipFillers: boolean }
): JumpCutPlan {
  const safeStart = Math.max(0, clipStart);
  const safeEnd = Math.max(safeStart + 0.5, clipEnd);
  const pauseThreshold = Math.max(0.35, options.pauseThresholdSec ?? 0.65);
  const padSec = 0.09; // breathing pad around spoken words so cuts never clip consonants

  if (!options.tightenPauses && !options.skipFillers) {
    return {
      keptSegments: [{ start: safeStart, end: safeEnd }],
      removedRanges: [],
      savedSeconds: 0,
      removedFillers: 0,
      removedPauses: 0,
    };
  }

  const clipDuration = safeEnd - safeStart;
  const firstStart = Number(words?.[0]?.start ?? 0);
  const isAbsolute = safeStart > 0.5 && (firstStart >= safeStart - 3.0 || firstStart > clipDuration);

  const absWords = (words || [])
    .map((w) => {
      const rawS = Number(w.start);
      const rawE = Number(w.end);
      const s = isAbsolute ? rawS : rawS + safeStart;
      const e = isAbsolute ? rawE : rawE + safeStart;
      return { ...w, start: s, end: e };
    })
    .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > safeStart && w.start < safeEnd)
    .sort((a, b) => a.start - b.start);

  if (absWords.length === 0) {
    return {
      keptSegments: [{ start: safeStart, end: safeEnd }],
      removedRanges: [],
      savedSeconds: 0,
      removedFillers: 0,
      removedPauses: 0,
    };
  }

  const removed: TimeSegment[] = [];
  let removedFillers = 0;
  let removedPauses = 0;

  // 1. Optional filler word cutouts
  if (options.skipFillers) {
    for (const w of absWords) {
      if (w.isFiller && w.end - w.start >= 0.08) {
        const s = Math.max(safeStart, w.start);
        const e = Math.min(safeEnd, w.end);
        if (e > s) {
          removed.push({ start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) });
          removedFillers++;
        }
      }
    }
  }

  // 2. Optional dead-air pause cutouts
  if (options.tightenPauses) {
    // Leading dead air
    if (absWords[0].start - safeStart > pauseThreshold + 0.15) {
      removed.push({
        start: Number(safeStart.toFixed(2)),
        end: Number(Math.max(safeStart, absWords[0].start - padSec).toFixed(2)),
      });
      removedPauses++;
    }
    // Mid-clip pauses
    for (let i = 0; i < absWords.length - 1; i++) {
      const gap = absWords[i + 1].start - absWords[i].end;
      if (gap >= pauseThreshold) {
        const cutStart = absWords[i].end + padSec;
        const cutEnd = absWords[i + 1].start - padSec;
        if (cutEnd - cutStart >= 0.2) {
          removed.push({
            start: Number(cutStart.toFixed(2)),
            end: Number(cutEnd.toFixed(2)),
          });
          removedPauses++;
        }
      }
    }
    // Trailing dead air
    const lastEnd = absWords[absWords.length - 1].end;
    if (safeEnd - lastEnd > pauseThreshold + 0.15) {
      removed.push({
        start: Number(Math.min(safeEnd, lastEnd + padSec).toFixed(2)),
        end: Number(safeEnd.toFixed(2)),
      });
      removedPauses++;
    }
  }

  if (removed.length === 0) {
    return {
      keptSegments: [{ start: safeStart, end: safeEnd }],
      removedRanges: [],
      savedSeconds: 0,
      removedFillers: 0,
      removedPauses: 0,
    };
  }

  // Merge overlapping/adjacent removed ranges
  removed.sort((a, b) => a.start - b.start);
  const mergedRemoved: TimeSegment[] = [removed[0]];
  for (let i = 1; i < removed.length; i++) {
    const prev = mergedRemoved[mergedRemoved.length - 1];
    if (removed[i].start <= prev.end + 0.05) {
      prev.end = Math.max(prev.end, removed[i].end);
    } else {
      mergedRemoved.push({ ...removed[i] });
    }
  }

  // Invert into kept segments
  const keptSegments: TimeSegment[] = [];
  let cursor = safeStart;
  for (const r of mergedRemoved) {
    if (r.start - cursor >= 0.12) {
      keptSegments.push({ start: Number(cursor.toFixed(2)), end: Number(r.start.toFixed(2)) });
    }
    cursor = Math.max(cursor, r.end);
  }
  if (safeEnd - cursor >= 0.12) {
    keptSegments.push({ start: Number(cursor.toFixed(2)), end: Number(safeEnd.toFixed(2)) });
  }

  if (keptSegments.length === 0) {
    return {
      keptSegments: [{ start: safeStart, end: safeEnd }],
      removedRanges: [],
      savedSeconds: 0,
      removedFillers: 0,
      removedPauses: 0,
    };
  }

  const keptTotal = keptSegments.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
  const savedSeconds = Math.max(0, Number((safeEnd - safeStart - keptTotal).toFixed(2)));

  return {
    keptSegments,
    removedRanges: mergedRemoved,
    savedSeconds,
    removedFillers,
    removedPauses,
  };
}

function matchReplacementCase(original: string, replacement: string): string {
  // Preserve leading/trailing punctuation when replacing a word
  const match = original.match(/^([^\p{L}\p{N}\u0900-\u097F]*)(.+?)([^\p{L}\p{N}\u0900-\u097F]*)$/u);
  if (!match) return replacement;
  const [, prefix, core, suffix] = match;
  let adjusted = replacement;
  // Preserve Latin casing only if original is Latin and replacement is single-case lowercase
  if (/^[A-Z]+$/.test(core) && core.length > 1 && /^[a-z]+$/.test(replacement)) {
    adjusted = replacement.toUpperCase();
  } else if (/^[A-Z][a-z]/.test(core) && /^[a-z]/.test(replacement)) {
    adjusted = replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return `${prefix}${adjusted}${suffix}`;
}

function stripEdgePunctuation(token: string): string {
  return token.replace(/^[^\p{L}\p{N}\u0900-\u097F]+|[^\p{L}\p{N}\u0900-\u097F]+$/gu, '');
}

/**
 * Replaces a mis-transcribed word across a word array (safe for Hindi Devanagari + English/Hinglish).
 */
export function replaceWordInList(
  words: WordTimestamp[],
  wrongWord: string,
  rightWord: string
): { words: WordTimestamp[]; count: number } {
  const targetClean = stripEdgePunctuation(wrongWord.trim()).toLowerCase();
  const replacementClean = rightWord.trim();
  if (!targetClean || !replacementClean) return { words, count: 0 };

  let count = 0;
  const updated = words.map((w) => {
    const wordCore = stripEdgePunctuation(w.word || '').toLowerCase();
    const devCore = w.devanagari ? stripEdgePunctuation(w.devanagari).toLowerCase() : '';
    const matchesLatin = wordCore === targetClean;
    const matchesDev = Boolean(devCore && devCore === targetClean);

    if (!matchesLatin && !matchesDev) return w;
    count++;
    return {
      ...w,
      word: matchesLatin ? matchReplacementCase(w.word, replacementClean) : w.word,
      devanagari: matchesDev && w.devanagari ? matchReplacementCase(w.devanagari, replacementClean) : w.devanagari,
    };
  });

  return { words: updated, count };
}

/**
 * "Fix once, fix everywhere": updates a word across all clips and optionally the full episode transcript.
 */
export function applyGlobalWordReplacement(
  clips: CandidateClip[],
  fullWords: WordTimestamp[],
  wrongWord: string,
  rightWord: string
): { clips: CandidateClip[]; fullWords: WordTimestamp[]; totalReplaced: number } {
  let totalReplaced = 0;
  const updatedFull = replaceWordInList(fullWords, wrongWord, rightWord);
  totalReplaced += updatedFull.count;

  const targetClean = stripEdgePunctuation(wrongWord.trim()).toLowerCase();
  const replacementClean = rightWord.trim();

  const updatedClips = clips.map((clip) => {
    const wordResult = replaceWordInList(clip.words || [], wrongWord, rightWord);
    // Keep snippet synced cleanly
    const updatedSnippet = targetClean && replacementClean
      ? clip.transcriptSnippet
          .split(/(\s+)/)
          .map((tok) => {
            if (/^\s+$/.test(tok)) return tok;
            return stripEdgePunctuation(tok).toLowerCase() === targetClean
              ? matchReplacementCase(tok, replacementClean)
              : tok;
          })
          .join('')
      : clip.transcriptSnippet;

    if (wordResult.count === 0 && updatedSnippet === clip.transcriptSnippet) {
      return clip;
    }
    return {
      ...clip,
      words: wordResult.words,
      transcriptSnippet: updatedSnippet,
    };
  });

  // Fallback count if fullWords was empty
  if (totalReplaced === 0) {
    totalReplaced = updatedClips.reduce((acc, c, i) => {
      return acc + (c.transcriptSnippet !== clips[i].transcriptSnippet ? 1 : 0);
    }, 0);
  }

  return {
    clips: updatedClips,
    fullWords: updatedFull.words,
    totalReplaced,
  };
}
