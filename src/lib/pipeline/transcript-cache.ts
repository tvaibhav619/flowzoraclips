import { CandidateClip, ScriptPreference, SourceLanguage, WordTimestamp } from './types';

export interface CachedTranscriptPayload {
  fingerprint: string;
  fileName: string;
  fileSize: number;
  savedAt: string;
  duration: number;
  language: SourceLanguage;
  scriptPreference: ScriptPreference;
  transcriptionProvider: string;
  scoringNotice: string | null;
  words: WordTimestamp[];
  rankedClips: CandidateClip[];
  naiveClips: Array<{
    id: string;
    startTime: number;
    endTime: number;
    textSnippet: string;
    cutMidSentence: boolean;
  }>;
  stats: {
    duration: number;
    words: number;
    fillersCount: number;
    dedupedCount: number;
  };
}

const CACHE_PREFIX = 'flowzora_tx_cache_v1:';
const INDEX_KEY = 'flowzora_tx_cache_index_v1';
const MAX_CACHED_ENTRIES = 6;

export function buildFileFingerprint(file: { name: string; size: number; lastModified?: number }): string {
  return `${file.name.trim().toLowerCase()}|${file.size}|${file.lastModified ?? 0}`;
}

function readIndex(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadCachedTranscript(fingerprint: string): CachedTranscriptPayload | null {
  if (typeof window === 'undefined' || !fingerprint) return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + fingerprint);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedTranscriptPayload;
    if (!parsed || !Array.isArray(parsed.rankedClips) || !Array.isArray(parsed.words)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedTranscript(payload: CachedTranscriptPayload): boolean {
  if (typeof window === 'undefined' || !payload.fingerprint) return false;
  try {
    const serialized = JSON.stringify(payload);
    // Avoid blowing out the ~5 MB localStorage quota on 3-hour episodes
    if (serialized.length > 2_800_000) {
      // Save a compact version with clip words intact but capped full transcript words
      const compact: CachedTranscriptPayload = {
        ...payload,
        words: payload.words.slice(0, 8000),
      };
      const compactStr = JSON.stringify(compact);
      if (compactStr.length > 3_200_000) return false;
      window.localStorage.setItem(CACHE_PREFIX + payload.fingerprint, compactStr);
    } else {
      window.localStorage.setItem(CACHE_PREFIX + payload.fingerprint, serialized);
    }

    const index = readIndex().filter((k) => k !== payload.fingerprint);
    index.unshift(payload.fingerprint);
    while (index.length > MAX_CACHED_ENTRIES) {
      const evicted = index.pop();
      if (evicted) window.localStorage.removeItem(CACHE_PREFIX + evicted);
    }
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(index));
    return true;
  } catch {
    return false;
  }
}

export function removeCachedTranscript(fingerprint: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CACHE_PREFIX + fingerprint);
    const index = readIndex().filter((k) => k !== fingerprint);
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore storage errors
  }
}
