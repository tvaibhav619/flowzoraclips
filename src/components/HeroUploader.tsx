'use client';

import React, { useState, useRef } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  SplitSquareVertical,
  Play,
  Download,
  Loader2,
  ChevronDown,
  X,
  FileAudio,
  FileVideo,
  RotateCcw,
  FileText,
  Bookmark,
  FileCode,
  History,
  Check,
} from 'lucide-react';
import { CandidateClip, CandidateScore, AspectRatio, SourceLanguage, ScriptPreference, WordTimestamp } from '@/lib/pipeline/types';
import ClipVideoPreview from '@/components/ClipVideoPreview';
import SocialCopyModal from '@/components/SocialCopyModal';
import TranscriptStudio from '@/components/TranscriptStudio';
import BrandKitDrawer from '@/components/BrandKitDrawer';
import { exportClipInBrowser, isBrowserMp4RecordingSupported } from '@/lib/pipeline/client-video-exporter';
import {
  DEFAULT_EDIT_SETTINGS,
  SmartEditSettings,
  applyGlobalWordReplacement,
  generateSrtSubtitles,
} from '@/lib/pipeline/caption-presets';
import {
  CachedTranscriptPayload,
  buildFileFingerprint,
  loadCachedTranscript,
  saveCachedTranscript,
} from '@/lib/pipeline/transcript-cache';
import { transcribeLocallyInBrowser } from '@/lib/pipeline/local-whisper';
import { detectAndAnnotateFillers } from '@/lib/pipeline/filler-detect';
import { generateCandidateSegments } from '@/lib/pipeline/candidate-generator';
import { dedupeAndRankCandidates } from '@/lib/pipeline/ranker';

interface NaiveClip {
  id: string;
  startTime: number;
  endTime: number;
  textSnippet: string;
  cutMidSentence: boolean;
}

const PIPELINE_STAGES = [
  { id: 'upload', label: 'Upload' },
  { id: 'extract', label: 'Audio' },
  { id: 'transcribe', label: 'Transcribe' },
  { id: 'score', label: 'Score' },
  { id: 'rank', label: 'Rank' },
] as const;

function providerLabel(provider: string): string {
  if (provider === 'local-browser') return 'Local browser (Whisper)';
  if (provider === 'cloudflare') return 'Cloudflare Workers AI';
  if (provider === 'openai') return 'OpenAI Whisper';
  if (provider === 'mixed') return 'Cloudflare + Groq fallback';
  return 'Groq Whisper';
}

function scoreLocalCandidate(text: string, duration: number, fillerCount: number): CandidateScore {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = Math.max(1, words.length);
  const firstWindow = words.slice(0, 12).join(' ').toLowerCase();
  const hasQuestion = /\?/.test(text);
  const hasExclamation = /!/.test(text);
  const hasHookCue = /^(why|how|what|stop|never|here|listen|dekho|sunno|suno|yaar|bhai|matlab|actually|secret|truth|mistake|real|imagine|nobody)/i.test(firstWindow);
  const hasNumber = /\b\d+\b|crore|lakh|percent|%|million|billion/.test(text.toLowerCase());
  const fillerRatio = fillerCount / wordCount;

  const hookStrength = Math.min(9.5, Math.max(4.5, (hasHookCue ? 7.8 : 6.2) + (hasQuestion ? 0.9 : 0) + (hasNumber ? 0.6 : 0)));
  const standaloneCoherence = Math.min(9.5, Math.max(4.5, (duration >= 25 && duration <= 75 ? 8.1 : 6.6) + (/[.?!।॥]\s*$/.test(text.trim()) ? 0.8 : -0.6) - fillerRatio * 8));
  const emotionalPayoff = Math.min(9.4, Math.max(4.5, 6.2 + (hasExclamation ? 1.1 : 0) + (hasQuestion ? 0.6 : 0) + (/\b(love|hate|crazy|wild|insane|huge|best|worst|shocking|amazing|galat|sahi|mast|zabardast|sach|paisa|life|change)\b/i.test(text) ? 1.1 : 0)));
  const topicTrendAlignment = Math.min(9.2, Math.max(5.0, 6.4 + (hasNumber ? 0.9 : 0) + (/\b(ai|business|money|startup|growth|creator|podcast|career|health|mindset|india|youtube|reels|shorts|viral|tech)\b/i.test(text) ? 1.2 : 0)));

  const round1 = (n: number) => Number(n.toFixed(1));
  const composite = Math.round(((hookStrength + standaloneCoherence + emotionalPayoff + topicTrendAlignment) / 4) * 10);

  const reasons: string[] = [];
  if (hasHookCue) reasons.push('strong opening cue');
  if (hasQuestion) reasons.push('curiosity-driven question');
  if (hasNumber) reasons.push('concrete number/stat');
  if (duration >= 25 && duration <= 75) reasons.push('ideal short-form pacing');
  const reasoning = reasons.length > 0
    ? `Local ranking: ${reasons.join(', ')}. (Zero API quota used.)`
    : 'Local semantic cut snapped to natural sentence boundary. (Zero API quota used.)';

  return {
    dimensions: {
      hookStrength: round1(hookStrength),
      standaloneCoherence: round1(standaloneCoherence),
      emotionalPayoff: round1(emotionalPayoff),
      topicTrendAlignment: round1(topicTrendAlignment),
    },
    compositeScore: Math.min(96, Math.max(50, composite)),
    reasoning,
    scoringEngine: 'heuristic',
  };
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function inferStageIndex(statusMessage: string, uploadProgress: number | null): number {
  const msg = statusMessage.toLowerCase();
  if (uploadProgress !== null || msg.includes('upload') || msg.includes('cloud storage') || msg.includes('preparing')) return 0;
  if (msg.includes('extract') || msg.includes('audio ready')) return 1;
  if (msg.includes('transcrib') || msg.includes('filler')) return 2;
  if (msg.includes('scor') || msg.includes('snapping') || msg.includes('gemini')) return 3;
  if (msg.includes('rank') || msg.includes('final')) return 4;
  return 0;
}

export default function HeroUploader() {
  const [language, setLanguage] = useState<SourceLanguage>('auto');
  const [scriptPreference, setScriptPreference] = useState<ScriptPreference>('romanized');
  const [transcriptionMode, setTranscriptionMode] = useState<'cloud' | 'local'>('cloud');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceMediaUrl, setSourceMediaUrl] = useState<string>('');
  const [sourceMediaType, setSourceMediaType] = useState<'video' | 'audio'>('video');
  const [sourceVideoKey, setSourceVideoKey] = useState<string>('');
  const MAX_VIDEO_DURATION_SEC = 10800;
  const [sourceDurationSec, setSourceDurationSec] = useState<number | null>(null);
  const [cachedMatch, setCachedMatch] = useState<CachedTranscriptPayload | null>(null);

  React.useEffect(() => {
    if (selectedFile) {
      const url = URL.createObjectURL(selectedFile);
      setSourceMediaUrl(url);
      const isVideoByName = /\.(mp4|mov|m4v|webm|mkv|avi|wmv|flv)$/i.test(selectedFile.name);
      const isAudioByName = /\.(mp3|wav|m4a|ogg|flac)$/i.test(selectedFile.name);
      const isAudio = selectedFile.type.startsWith('audio') || (!selectedFile.type && isAudioByName);
      const isVideo = selectedFile.type.startsWith('video') || (!isAudio && isVideoByName);
      setSourceMediaType(isVideo ? 'video' : 'audio');
      setSourceVideoKey('');
      setSourceDurationSec(null);
      setErrorMessage(null);

      // Check local browser cache for instant zero-cost restore
      const cached = loadCachedTranscript(buildFileFingerprint(selectedFile));
      setCachedMatch(cached);

      let cancelled = false;
      const probeEl = document.createElement(isAudio ? 'audio' : 'video');
      probeEl.preload = 'metadata';
      probeEl.onloadedmetadata = () => {
        if (!cancelled && Number.isFinite(probeEl.duration) && probeEl.duration > 0) {
          setSourceDurationSec(probeEl.duration);
        }
        probeEl.removeAttribute('src');
      };
      probeEl.onerror = () => {
        if (!cancelled) setSourceDurationSec(null);
      };
      probeEl.src = url;
      return () => {
        cancelled = true;
        probeEl.removeAttribute('src');
        URL.revokeObjectURL(url);
      };
    } else {
      setSourceMediaUrl('');
      setSourceMediaType('video');
      setSourceVideoKey('');
      setSourceDurationSec(null);
      setCachedMatch(null);
    }
  }, [selectedFile]);

  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [viewMode, setViewMode] = useState<'flowzora' | 'transcript' | 'naive'>('flowzora');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [, setRequiresTopup] = useState(false);

  const [rankedClips, setRankedClips] = useState<CandidateClip[]>([]);
  const [fullTranscriptWords, setFullTranscriptWords] = useState<WordTimestamp[]>([]);
  const [naiveClips, setNaiveClips] = useState<NaiveClip[]>([]);
  const [highlightedClipId, setHighlightedClipId] = useState<string | null>(null);
  const [previewClip, setPreviewClip] = useState<CandidateClip | null>(null);
  const [socialCopyClip, setSocialCopyClip] = useState<CandidateClip | null>(null);
  const [editSettings, setEditSettings] = useState<SmartEditSettings>(DEFAULT_EDIT_SETTINGS);
  const [brandKitOpen, setBrandKitOpen] = useState(false);
  const [isExportingAll, setIsExportingAll] = useState(false);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [stats, setStats] = useState({
    duration: 0,
    words: 0,
    fillersCount: 0,
    dedupedCount: 0,
  });
  const [transcriptionProvider, setTranscriptionProvider] = useState<string>('cloudflare');
  const [scoringNotice, setScoringNotice] = useState<string | null>(null);
  const statusTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearStatusTimers = () => {
    for (const t of statusTimersRef.current) clearTimeout(t);
    statusTimersRef.current = [];
  };

  const flashToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const updateEditSettings = (patch: Partial<SmartEditSettings>) => {
    setEditSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleRestoreCached = () => {
    if (!cachedMatch) return;
    setRankedClips(cachedMatch.rankedClips);
    setFullTranscriptWords(cachedMatch.words || []);
    setNaiveClips(cachedMatch.naiveClips || []);
    setStats(cachedMatch.stats);
    setLanguage(cachedMatch.language);
    setScriptPreference(cachedMatch.scriptPreference);
    setTranscriptionProvider(cachedMatch.transcriptionProvider);
    setScoringNotice(cachedMatch.scoringNotice);
    setShowResults(true);
    setViewMode('flowzora');
    setCachedMatch(null);
    flashToast('Restored previous analysis from this device.');
  };

  const handleRunPipeline = async () => {
    clearStatusTimers();
    setIsProcessing(true);
    setErrorMessage(null);
    setScoringNotice(null);
    setRequiresTopup(false);
    setUploadProgress(null);
    setStatusMessage('Preparing processing pipeline...');

    try {
      let activeUserId = 'demo-user-1';
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('flowzora_user');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (parsed.id) activeUserId = parsed.id;
          } catch (_) {}
        }
      }

      if (!selectedFile) {
        setErrorMessage('Select a video or audio file first before extracting clips.');
        setIsProcessing(false);
        return;
      }

      const fileSizeMB = selectedFile.size / (1024 * 1024);

      if (sourceDurationSec !== null && sourceDurationSec > MAX_VIDEO_DURATION_SEC) {
        setErrorMessage(
          `Video length (${Math.round(sourceDurationSec / 60)} min) exceeds the ${Math.round(MAX_VIDEO_DURATION_SEC / 60)}-minute processing limit. Trim the clip or upload a shorter section (up to 3 hours).`
        );
        setIsProcessing(false);
        return;
      }

      // Free, zero-quota on-device Whisper transcription mode
      if (transcriptionMode === 'local') {
        setStatusMessage('Preparing local browser Whisper transcription...');
        const localRes = await transcribeLocallyInBrowser(selectedFile, language, 'fast', (p) => {
          setStatusMessage(`${p.message} (${p.percent}%)`);
        });
        setStatusMessage('Detecting bilingual filler words...');
        const fillerReport = detectAndAnnotateFillers(localRes.words, language);
        setStatusMessage('Snapping clips to natural sentence boundaries...');
        const candidates = generateCandidateSegments(
          localRes.segments,
          fillerReport.annotatedWords,
          localRes.duration
        );
        const scoreMap = new Map<string, CandidateScore>();
        for (const c of candidates) {
          const cFillers = c.words.filter((w) => w.isFiller).length;
          scoreMap.set(c.id, scoreLocalCandidate(c.text, c.duration, cFillers));
        }
        setStatusMessage('Ranking highlights...');
        const rankedResult = dedupeAndRankCandidates(candidates, scoreMap, localRes.duration, 55);
        const nextStats = {
          duration: localRes.duration,
          words: fillerReport.annotatedWords.length,
          fillersCount: fillerReport.fillerCount,
          dedupedCount: rankedResult.dedupedCount,
        };
        const notice = 'Transcribed and ranked locally in your browser using zero API quota. Open any clip for AI Coach hook rewrites & post copy.';

        setRankedClips(rankedResult.rankedClips);
        setFullTranscriptWords(fillerReport.annotatedWords);
        setNaiveClips(rankedResult.comparisonWithNaiveChunking?.naiveClips || []);
        setStats(nextStats);
        setTranscriptionProvider('local-browser');
        setScoringNotice(notice);
        setShowResults(true);
        setViewMode('flowzora');
        setCachedMatch(null);

        saveCachedTranscript({
          fingerprint: buildFileFingerprint(selectedFile),
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          savedAt: new Date().toISOString(),
          duration: localRes.duration,
          language,
          scriptPreference,
          transcriptionProvider: 'local-browser',
          scoringNotice: notice,
          words: fillerReport.annotatedWords,
          rankedClips: rankedResult.rankedClips,
          naiveClips: rankedResult.comparisonWithNaiveChunking?.naiveClips || [],
          stats: nextStats,
        });
        return;
      }

      let uploadedR2FileKey: string | null = null;

      try {
        setStatusMessage(`Preparing cloud storage for ${fileSizeMB.toFixed(1)} MB media...`);
        const presignRes = await fetch('/api/upload/presigned-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: selectedFile.name,
            contentType: selectedFile.type || 'video/mp4',
            fileSize: selectedFile.size,
            userId: activeUserId,
            ...(sourceDurationSec !== null
              ? { estimatedDurationSec: Math.round(sourceDurationSec) }
              : {}),
          }),
        });

        const presignText = await presignRes.text();
        let presignData: any = null;
        try {
          presignData = JSON.parse(presignText);
        } catch (_) {}

        if (presignRes.status === 400 || presignRes.status === 403) {
          setErrorMessage(presignData?.error || `File rejected by server (${presignRes.status}).`);
          if ((presignData?.error || '').toLowerCase().includes('exceeds')) {
            setRequiresTopup(true);
          }
          return;
        }

        if (presignData?.success && presignData.uploadUrl && !presignData.isSimulated) {
          const uploadContentType = presignData.contentType || selectedFile.type || 'video/mp4';
          let uploadHost = 'Cloudflare R2';
          try {
            uploadHost = new URL(presignData.uploadUrl).host;
          } catch {}
          setStatusMessage(`Uploading media (${fileSizeMB.toFixed(1)} MB) to Cloudflare R2...`);
          await new Promise<void>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('PUT', presignData.uploadUrl);
            xhr.setRequestHeader('Content-Type', uploadContentType);
            xhr.upload.onprogress = (evt) => {
              if (evt.lengthComputable) {
                const pct = Math.round((evt.loaded / evt.total) * 100);
                setUploadProgress(pct);
                setStatusMessage(`Uploading media (${fileSizeMB.toFixed(1)} MB): ${pct}%`);
              }
            };
            xhr.onload = () => {
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
              } else {
                const detail = xhr.responseText ? `: ${xhr.responseText.slice(0, 120)}` : '';
                reject(new Error(`Cloudflare R2 upload failed with HTTP ${xhr.status}${detail}`));
              }
            };
            xhr.onerror = () =>
              reject(
                new Error(
                  `Browser upload to ${uploadHost} was blocked before completing (HTTP 0). This is usually a missing CORS policy on your Cloudflare R2 bucket allowing PUT + Content-Type from ${window.location.origin}, or a network/ad-blocker interruption.`
                )
              );
            xhr.onabort = () => reject(new Error('Upload was aborted before finishing.'));
            xhr.send(selectedFile);
          });

          uploadedR2FileKey = presignData.fileKey;
        } else if (fileSizeMB > 4.5) {
          setErrorMessage(
            `File size (${fileSizeMB.toFixed(1)} MB) exceeds the 4.5 MB serverless limit. Configure real Cloudflare R2 environment variables (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) to process larger files.`
          );
          return;
        }
      } catch (uploadErr: any) {
        console.warn('[Upload] Direct R2 upload error:', uploadErr.message);
        if (fileSizeMB > 4.5) {
          setErrorMessage(`Direct upload error: ${uploadErr.message}`);
          return;
        }
      }

      const isQueuedFlow = Boolean(uploadedR2FileKey);
      if (!isQueuedFlow) {
        setStatusMessage('Transcribing speech with word-level timestamps...');
        statusTimersRef.current = [
          setTimeout(() => setStatusMessage('Detecting filler words...'), 350),
          setTimeout(() => setStatusMessage('Snapping windows to semantic sentence boundaries...'), 700),
          setTimeout(() => setStatusMessage('Scoring Hook, Coherence, Emotion & Trend via Gemini...'), 1100),
        ];
      } else {
        setStatusMessage('Starting background processing job...');
      }

      let res: Response;
      if (uploadedR2FileKey) {
        res = await fetch('/api/pipeline/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileKey: uploadedR2FileKey,
            filename: selectedFile.name,
            language,
            scriptPreference,
            userId: activeUserId,
            ...(sourceDurationSec !== null
              ? { estimatedDurationSec: Math.round(sourceDurationSec) }
              : {}),
          }),
        });
      } else {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('language', language);
        formData.append('scriptPreference', scriptPreference);
        formData.append('userId', activeUserId);
        res = await fetch('/api/pipeline/analyze', {
          method: 'POST',
          body: formData,
        });
      }

      const resText = await res.text();
      let json: any = null;
      try {
        json = JSON.parse(resText);
      } catch {
        if (res.status === 413) {
          setErrorMessage('File size exceeds serverless upload limit (4.5 MB). Configure Cloudflare R2.');
        } else {
          setErrorMessage(resText.slice(0, 160) || `Server error (${res.status})`);
        }
        setIsProcessing(false);
        return;
      }

      if (!res.ok || !json.success) {
        const msg = json.error || 'Pipeline analysis failed';
        setErrorMessage(msg);
        if (msg.toLowerCase().includes('top-up') || msg.toLowerCase().includes('exceeds') || msg.toLowerCase().includes('credits')) {
          setRequiresTopup(true);
        }
        return;
      }

      if (json.queued && json.jobId) {
        const jobId = json.jobId as string;
        const POLL_INTERVAL_MS = 5000;
        const MAX_POLLS = 1080;
        for (let attempt = 0; attempt < MAX_POLLS; attempt++) {
          await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
          let pollRes: Response;
          try {
            pollRes = await fetch(`/api/pipeline/jobs/${encodeURIComponent(jobId)}`);
          } catch {
            continue;
          }
          const pollText = await pollRes.text();
          let pollJson: any = null;
          try {
            pollJson = JSON.parse(pollText);
          } catch {
            continue;
          }
          if (!pollRes.ok || pollJson.success === false) {
            const jobFailed = pollJson?.job?.status === 'failed';
            const msg = pollJson.error || 'Background processing failed';
            setErrorMessage(jobFailed ? msg : `${msg} (job ${jobId})`);
            if (msg.toLowerCase().includes('top-up') || msg.toLowerCase().includes('credits')) {
              setRequiresTopup(true);
            }
            setIsProcessing(false);
            return;
          }
          const job = pollJson.job;
          if (job) {
            const pct = typeof job.progress === 'number' ? ` (${job.progress}%)` : '';
            setStatusMessage(`${job.stageDetail || 'Processing in background...'}${pct}`);
          }
          if (pollJson.data) {
            json = pollJson;
            break;
          }
        }
        if (!json.data) {
          setErrorMessage(
            `Still processing in the background (job ${jobId}). Your upload is saved — please check back later.`
          );
          setIsProcessing(false);
          return;
        }
      }

      if (json.success && json.data) {
        const d = json.data;
        const sanitizeClips = (clips: CandidateClip[]) =>
          (clips || []).map((c) => {
            const dur = Math.min(90, c.duration || c.endTime - c.startTime);
            const safeEnd = Number((c.startTime + dur).toFixed(1));
            return {
              ...c,
              duration: Number(dur.toFixed(1)),
              endTime: safeEnd,
            };
          });

        const cleanRanked = sanitizeClips(d.rankedResult.rankedClips || []);
        const cleanNaive = d.rankedResult.comparisonWithNaiveChunking?.naiveClips || [];
        const allWords: WordTimestamp[] = d.transcription?.words || [];
        const nextStats = {
          duration: d.duration,
          words: allWords.length,
          fillersCount: d.fillerReport.fillerCount,
          dedupedCount: d.rankedResult.dedupedCount,
        };
        const nextProvider = d.transcriptionProvider || d.transcription?.provider || 'cloudflare';
        const scoring = json.scoring || d.scoring;
        const nextNotice = scoring?.degraded && scoring?.message ? scoring.message : null;

        setRankedClips(cleanRanked);
        setFullTranscriptWords(allWords);
        setNaiveClips(cleanNaive);
        setStats(nextStats);
        setTranscriptionProvider(nextProvider);
        setScoringNotice(nextNotice);
        setShowResults(true);
        setViewMode('flowzora');
        setCachedMatch(null);

        if (selectedFile) {
          saveCachedTranscript({
            fingerprint: buildFileFingerprint(selectedFile),
            fileName: selectedFile.name,
            fileSize: selectedFile.size,
            savedAt: new Date().toISOString(),
            duration: d.duration,
            language,
            scriptPreference,
            transcriptionProvider: nextProvider,
            scoringNotice: nextNotice,
            words: allWords,
            rankedClips: cleanRanked,
            naiveClips: cleanNaive,
            stats: nextStats,
          });
        }

        if (json.sourceVideoKey) {
          setSourceVideoKey(json.sourceVideoKey);
        } else if (d?.sourceVideoKey) {
          setSourceVideoKey(d.sourceVideoKey);
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('flowzora_auth_changed'));
        }
      }
    } catch (err: any) {
      console.error('Pipeline call failed:', err);
      setErrorMessage(err.message || 'Pipeline analysis failed');
    } finally {
      clearStatusTimers();
      setIsProcessing(false);
      setStatusMessage('');
      setUploadProgress(null);
    }
  };

  const handleNudge = (clipId: string, type: 'start' | 'end', deltaSec: number) => {
    setRankedClips((prev) =>
      prev.map((c) => {
        if (c.id === clipId) {
          let newStart = type === 'start' ? Math.max(0, c.startTime + deltaSec) : c.startTime;
          let newEnd = type === 'end' ? c.endTime + deltaSec : c.endTime;
          if (newEnd - newStart < 3) return c;
          if (newEnd - newStart > 90) {
            if (type === 'end') {
              newEnd = newStart + 90;
            } else {
              newStart = newEnd - 90;
            }
          }
          return {
            ...c,
            startTime: Number(newStart.toFixed(1)),
            endTime: Number(newEnd.toFixed(1)),
            duration: Number((newEnd - newStart).toFixed(1)),
          };
        }
        return c;
      })
    );
  };

  const handleGlobalWordReplace = (wrongWord: string, rightWord: string): number => {
    const result = applyGlobalWordReplacement(rankedClips, fullTranscriptWords, wrongWord, rightWord);
    if (result.totalReplaced > 0) {
      setRankedClips(result.clips);
      setFullTranscriptWords(result.fullWords);
      setPreviewClip((curr) =>
        curr ? result.clips.find((c) => c.id === curr.id) || curr : null
      );
      if (selectedFile) {
        saveCachedTranscript({
          fingerprint: buildFileFingerprint(selectedFile),
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          savedAt: new Date().toISOString(),
          duration: stats.duration,
          language,
          scriptPreference,
          transcriptionProvider,
          scoringNotice,
          words: result.fullWords,
          rankedClips: result.clips,
          naiveClips,
          stats,
        });
      }
      flashToast(`Updated "${wrongWord}" → "${rightWord}" across all clips.`);
    }
    return result.totalReplaced;
  };

  const handleCreateCustomClip = (
    startTime: number,
    endTime: number,
    words: WordTimestamp[],
    snippet: string
  ) => {
    const duration = Number(Math.min(90, Math.max(1, endTime - startTime)).toFixed(1));
    const safeEnd = Number((startTime + duration).toFixed(1));
    const customClip: CandidateClip = {
      id: `custom-clip-${Date.now()}`,
      videoId: 'current-session',
      startTime: Number(startTime.toFixed(1)),
      endTime: safeEnd,
      duration,
      transcriptSnippet: snippet,
      rank: rankedClips.length + 1,
      aspectRatio,
      reframeFallbackUsed: false,
      words,
      score: {
        dimensions: {
          hookStrength: 8.0,
          standaloneCoherence: 8.0,
          emotionalPayoff: 7.5,
          topicTrendAlignment: 7.5,
        },
        compositeScore: 78,
        reasoning: 'Custom cut created manually from Transcript Studio.',
        scoringEngine: 'heuristic',
      },
    };
    setRankedClips((prev) => [...prev, customClip]);
    setViewMode('flowzora');
    setHighlightedClipId(customClip.id);
    flashToast(`Added custom ${duration}s clip to Ranked Clips.`);
    setTimeout(() => {
      const el = document.getElementById(`clip-card-${customClip.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 120);
  };

  const handleExportAllSrt = () => {
    if (rankedClips.length === 0) return;
    rankedClips.slice(0, 12).forEach((clip, idx) => {
      setTimeout(() => {
        const srt = generateSrtSubtitles(clip.words || [], clip.startTime, clip.duration, scriptPreference, {
          fallbackSnippet: clip.transcriptSnippet,
          uppercase: editSettings.uppercase,
        });
        if (!srt) return;
        const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `flowzora_rank${clip.rank}_${scriptPreference}.srt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, idx * 180);
    });
    flashToast(`Downloading ${Math.min(12, rankedClips.length)} .SRT caption files...`);
  };

  const handleExportAllMp4 = async () => {
    if (isExportingAll || rankedClips.length === 0) return;
    if (!selectedFile && !sourceMediaUrl) {
      setErrorMessage('Load the source video file first to batch-export MP4 clips.');
      return;
    }
    if (!isBrowserMp4RecordingSupported()) {
      setErrorMessage('Your browser does not support client-side MP4 recording. Use individual Export for server fallback.');
      return;
    }

    setIsExportingAll(true);
    setErrorMessage(null);
    const mediaSource = selectedFile || sourceMediaUrl;
    let exportedCount = 0;
    try {
      for (let i = 0; i < rankedClips.length; i++) {
        const clip = rankedClips[i];
        setExportingClipId(clip.id);
        setBatchStatus(`Exporting clip ${i + 1} of ${rankedClips.length}...`);
        const result = await exportClipInBrowser({
          sourceMedia: mediaSource,
          clipId: clip.id,
          startTime: clip.startTime,
          endTime: clip.endTime,
          words: clip.words || [],
          transcriptSnippet: clip.transcriptSnippet || '',
          scriptPreference,
          format: aspectRatio,
          fitMode: editSettings.framingLayout,
          editSettings,
          onProgress: (pct) => {
            setExportProgress(pct);
            setBatchStatus(`Exporting clip ${i + 1} of ${rankedClips.length} (${pct}%)`);
          },
        });
        const a = document.createElement('a');
        a.href = result.downloadUrl;
        a.download = result.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        exportedCount++;
      }
      flashToast(`Batch exported ${exportedCount} MP4 clips.`);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Batch export stopped early.');
    } finally {
      setIsExportingAll(false);
      setExportingClipId(null);
      setExportProgress(null);
      setBatchStatus(null);
    }
  };

  const [exportingClipId, setExportingClipId] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<number | null>(null);

  const handleExportClip = async (clip: CandidateClip) => {
    setExportingClipId(clip.id);
    setExportProgress(0);

    if ((clip.words?.length || 0) === 0 && !(clip.transcriptSnippet || '').trim()) {
      setErrorMessage(
        'No captions were generated for this clip, so there is nothing to burn into the download. Re-run "Get clips for free" and try again.'
      );
      setExportingClipId(null);
      setExportProgress(null);
      return;
    }

    if ((selectedFile || sourceMediaUrl) && isBrowserMp4RecordingSupported()) {
      try {
        const mediaSource = selectedFile || sourceMediaUrl;
        const result = await exportClipInBrowser({
          sourceMedia: mediaSource,
          clipId: clip.id,
          startTime: clip.startTime,
          endTime: clip.endTime,
          words: clip.words || [],
          transcriptSnippet: clip.transcriptSnippet || '',
          scriptPreference,
          format: aspectRatio,
          fitMode: editSettings.framingLayout,
          editSettings,
          onProgress: (pct) => setExportProgress(pct),
        });

        const a = document.createElement('a');
        a.href = result.downloadUrl;
        a.download = result.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setExportingClipId(null);
        setExportProgress(null);
        return;
      } catch (clientErr) {
        console.warn('[Export] Browser canvas export encountered issue, attempting server fallback:', clientErr);
      }
    }

    try {
      const exportFormat = aspectRatio;
      const res = await fetch('/api/export/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clipId: clip.id,
          startTime: clip.startTime,
          endTime: clip.endTime,
          scriptPreference,
          format: exportFormat,
          fitMode: 'fit',
          words: clip.words || [],
          transcriptSnippet: clip.transcriptSnippet || '',
          sourceVideoUrl: sourceMediaUrl || '',
          sourceVideoKey: sourceVideoKey || '',
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('video/mp4')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `flowzora_${clip.id}_${exportFormat.replace(':', 'x')}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        const json = await res.json();
        if (json.success && json.export?.downloadUrl) {
          const a = document.createElement('a');
          a.href = json.export.downloadUrl;
          a.download = `flowzora_${clip.id}_${exportFormat.replace(':', 'x')}.mp4`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } else {
          setErrorMessage(json.error || 'Could not export this clip right now.');
        }
      }
    } catch (err: any) {
      console.error('Export download failed:', err);
      setErrorMessage(err?.message || 'Export download failed.');
    } finally {
      setExportingClipId(null);
      setExportProgress(null);
    }
  };

  const activeStageIndex = inferStageIndex(statusMessage, uploadProgress);

  const jumpToClip = (clipId: string) => {
    setHighlightedClipId(clipId);
    const el = document.getElementById(`clip-card-${clipId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    setTimeout(() => {
      setHighlightedClipId((curr) => (curr === clipId ? null : curr));
    }, 1800);
  };

  return (
    <div id="app" className="w-full max-w-5xl mx-auto">
      {/* Studio Uploader Workbench — single elevation, hairline borders */}
      <div className="studio-elevation rounded-2xl border border-[var(--fz-border)] bg-[var(--fz-surface)] p-5 sm:p-7 transition-colors duration-200">
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1.1fr] gap-6 lg:gap-8 items-stretch">
          {/* Left Column: File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.[0]) {
                setSelectedFile(e.dataTransfer.files[0]);
              }
            }}
            className={`relative flex flex-col items-center justify-center rounded-xl border border-dashed transition-colors duration-150 px-5 py-8 sm:py-10 text-center min-h-[220px] focus-within:ring-2 focus-within:ring-[var(--fz-accent)] focus-within:ring-offset-2 focus-within:ring-offset-[var(--fz-surface)] ${
              isDragging
                ? 'border-[var(--fz-accent)] bg-[var(--fz-accent-soft)]'
                : selectedFile
                  ? 'border-[var(--fz-accent)]/60 bg-[var(--fz-accent-soft)]'
                  : 'border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] hover:border-[var(--fz-accent)]/60 hover:bg-[var(--fz-surface-subtle)]'
            }`}
          >
            <input
              ref={fileInputRef}
              id="media-file-input"
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/x-msvideo,audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/x-m4a,audio/ogg,audio/flac,.mp4,.mov,.m4v,.webm,.mkv,.avi,.mp3,.wav,.m4a,.ogg,.flac"
              onChange={(e) => {
                if (e.target.files?.[0]) setSelectedFile(e.target.files[0]);
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
              aria-label="Choose video or audio file"
            />

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--fz-surface)] border border-[var(--fz-border)] text-[var(--fz-accent)] pointer-events-none">
              {selectedFile ? (
                sourceMediaType === 'audio' ? (
                  <FileAudio className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <FileVideo className="h-5 w-5" aria-hidden="true" />
                )
              ) : (
                <Upload className="h-5 w-5" aria-hidden="true" />
              )}
            </div>

            {selectedFile ? (
              <div className="mt-4 max-w-full pointer-events-none">
                <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-[var(--fz-ink)]">
                  <CheckCircle2 className="h-4 w-4 text-[var(--fz-success)] shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[300px] sm:max-w-[380px]">{selectedFile.name}</span>
                </p>
                <p className="mt-1 font-mono text-xs text-[var(--fz-ink-muted)] tabular-nums">
                  {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
                  {sourceDurationSec !== null && (
                    <> · {Math.floor(sourceDurationSec / 60)}m {Math.round(sourceDurationSec % 60)}s</>
                  )}
                  {' · '}
                  {sourceMediaType === 'video' ? 'Video' : 'Audio'}
                </p>
              </div>
            ) : (
              <div className="mt-4 pointer-events-none">
                <p className="text-[15px] font-semibold text-[var(--fz-ink)]">
                  Drop your episode here, or{' '}
                  <span className="text-[var(--fz-accent)] underline underline-offset-4 whitespace-nowrap">
                    browse files
                  </span>
                </p>
                <p className="mt-1.5 text-xs text-[var(--fz-ink-muted)]">
                  MP4, MOV, WebM, MKV, MP3, WAV, M4A · Up to 500 MB and 3 hours
                </p>
              </div>
            )}

            {selectedFile && (
              <div className="mt-5 flex items-center justify-center gap-2 z-30 relative">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-4 min-h-[44px] text-xs font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-[0.98] transition-all cursor-pointer"
                >
                  Change file
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setErrorMessage(null);
                  }}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] text-[var(--fz-ink-muted)] hover:text-[var(--fz-danger)] hover:border-[var(--fz-danger)]/50 active:scale-95 transition-all cursor-pointer"
                  aria-label={`Remove ${selectedFile.name}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {uploadProgress !== null && (
              <div className="mt-5 w-full max-w-sm mx-auto pointer-events-none">
                <div className="flex justify-between text-xs text-[var(--fz-ink-body)] mb-1.5 font-mono tabular-nums">
                  <span>Uploading media</span>
                  <span className="font-semibold text-[var(--fz-ink)]">{uploadProgress}%</span>
                </div>
                <div className="w-full bg-[var(--fz-border)] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-[var(--fz-accent)] h-2 transition-all duration-150 rounded-full"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Visible Labeled Settings & Primary CTA */}
          <div className="flex flex-col justify-between gap-5 lg:border-l lg:border-[var(--fz-border)] lg:pl-8">
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="language-select"
                    className="block text-xs font-semibold text-[var(--fz-ink)] mb-1.5"
                  >
                    Spoken language
                  </label>
                  <div className="relative">
                    <select
                      id="language-select"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as SourceLanguage)}
                      className="w-full appearance-none rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-3 pr-8 min-h-[44px] text-[13px] font-medium text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 transition-colors cursor-pointer"
                    >
                      <option value="auto">Auto-detect</option>
                      <option value="hinglish">Hinglish</option>
                      <option value="hindi">Hindi</option>
                      <option value="english">English</option>
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="script-select"
                    className="block text-xs font-semibold text-[var(--fz-ink)] mb-1.5"
                  >
                    Caption script
                  </label>
                  <div className="relative">
                    <select
                      id="script-select"
                      value={scriptPreference}
                      onChange={(e) => setScriptPreference(e.target.value as ScriptPreference)}
                      className="w-full appearance-none rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-3 pr-8 min-h-[44px] text-[13px] font-medium text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 transition-colors cursor-pointer"
                    >
                      <option value="romanized">Hinglish (Roman)</option>
                      <option value="devanagari">हिन्दी (Devanagari)</option>
                      <option value="english">English</option>
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ratio-select"
                    className="block text-xs font-semibold text-[var(--fz-ink)] mb-1.5"
                  >
                    Export format
                  </label>
                  <div className="relative">
                    <select
                      id="ratio-select"
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                      className="w-full appearance-none rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-3 pr-8 min-h-[44px] text-[13px] font-medium text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 transition-colors cursor-pointer"
                    >
                      <option value="9:16">9:16 · Vertical</option>
                      <option value="1:1">1:1 · Square</option>
                      <option value="16:9">16:9 · Landscape</option>
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="tx-mode-select"
                    className="block text-xs font-semibold text-[var(--fz-ink)] mb-1.5"
                  >
                    Transcription
                  </label>
                  <div className="relative">
                    <select
                      id="tx-mode-select"
                      value={transcriptionMode}
                      onChange={(e) => setTranscriptionMode(e.target.value as 'cloud' | 'local')}
                      className="w-full appearance-none rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-3 pr-8 min-h-[44px] text-[13px] font-medium text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 transition-colors cursor-pointer"
                    >
                      <option value="cloud">Cloud (fast)</option>
                      <option value="local">Local browser (free)</option>
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
                    />
                  </div>
                </div>
              </div>

              <p className="text-xs text-[var(--fz-ink-muted)] leading-relaxed">
                {transcriptionMode === 'local'
                  ? 'Runs Whisper privately on your device with zero API quota.'
                  : 'Bilingual filler detection with natural sentence snapping.'}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunPipeline}
                  disabled={isProcessing}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-5 min-h-[48px] text-[15px] font-semibold text-[var(--fz-accent-ink)] active:scale-[0.99] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <span>Get clips for free</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setBrandKitOpen(true)}
                  aria-label="Open brand kits"
                  title="Brand kits"
                  className="inline-flex h-12 items-center justify-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3.5 text-xs font-semibold text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 hover:bg-[var(--fz-surface-subtle)] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bookmark className="h-4 w-4 text-[var(--fz-accent)]" aria-hidden="true" />
                  <span className="hidden sm:inline">Brand kits</span>
                </button>
              </div>
              <p className="text-xs text-[var(--fz-ink-muted)] text-center leading-relaxed">
                Ranked best-first · Up to 90s each · Cached locally
              </p>
            </div>
          </div>
        </div>

        {/* Instant Local Cache Restore Banner */}
        {cachedMatch && !showResults && !isProcessing && (
          <div className="mt-5 rounded-xl border border-[var(--fz-accent)]/35 bg-[var(--fz-accent-soft)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <History className="h-4 w-4 text-[var(--fz-accent)] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
              <p className="text-xs sm:text-sm text-[var(--fz-ink)] min-w-0">
                <strong className="font-semibold">Previous analysis found on this device</strong>
                <span className="text-[var(--fz-ink-body)]">
                  {' '}— {cachedMatch.rankedClips.length} clips saved ({cachedMatch.stats.words.toLocaleString()} words).
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRestoreCached}
                className="inline-flex items-center justify-center rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-3.5 min-h-[38px] text-xs font-semibold text-[var(--fz-accent-ink)] cursor-pointer whitespace-nowrap"
              >
                Restore instantly
              </button>
              <button
                type="button"
                onClick={() => setCachedMatch(null)}
                aria-label="Dismiss cached analysis notice"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Live Processing Step Tracker */}
        {isProcessing && (
          <div
            role="status"
            aria-live="polite"
            className="mt-6 border-t border-[var(--fz-border)] pt-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--fz-ink)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--fz-accent)] shrink-0" aria-hidden="true" />
                <span>{statusMessage || 'Starting pipeline...'}</span>
              </span>
              <span className="font-mono text-xs text-[var(--fz-ink-muted)] tabular-nums">
                Step {activeStageIndex + 1} of {PIPELINE_STAGES.length}
              </span>
            </div>
            <ol className="grid grid-cols-5 gap-2" aria-label="Pipeline progress">
              {PIPELINE_STAGES.map((stage, idx) => {
                const done = idx < activeStageIndex;
                const current = idx === activeStageIndex;
                return (
                  <li key={stage.id} className="space-y-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-colors duration-200 ${
                        done
                          ? 'bg-[var(--fz-accent)]'
                          : current
                            ? 'bg-[var(--fz-accent)]/60'
                            : 'bg-[var(--fz-border)]'
                      }`}
                    />
                    <span
                      className={`block text-[11px] font-medium truncate ${
                        done || current ? 'text-[var(--fz-ink)]' : 'text-[var(--fz-ink-muted)]'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Error Banner with Dismiss & Retry */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[var(--fz-danger)]/35 bg-[var(--fz-danger-soft)] p-4 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--fz-danger)]" aria-hidden="true" />
              <div className="space-y-2 min-w-0">
                <p className="text-sm font-medium text-[var(--fz-ink)] break-words leading-relaxed">
                  {errorMessage}
                </p>
                {selectedFile && !isProcessing && (
                  <button
                    type="button"
                    onClick={handleRunPipeline}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3.5 min-h-[40px] text-xs font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Try again</span>
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error message"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] hover:bg-[var(--fz-surface)]/70 transition-colors cursor-pointer -mr-2 -mt-2"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Degraded Scoring Notice */}
        {scoringNotice && !errorMessage && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-[var(--fz-warning)]/35 bg-[var(--fz-warning-soft)] p-4 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--fz-warning)]" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-medium text-[var(--fz-ink)] leading-relaxed">
              <strong className="font-semibold">Fallback scoring active: </strong>
              {scoringNotice}
            </p>
          </div>
        )}

        {/* Inline Confirmation Toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-lg border border-[var(--fz-accent)]/35 bg-[var(--fz-accent-soft)] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--fz-ink)]"
          >
            <Check className="h-3.5 w-3.5 text-[var(--fz-accent)] shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Quiet Stats Strip when Results Are Shown */}
        {showResults && !isProcessing && (
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--fz-border)] pt-4 text-xs text-[var(--fz-ink-muted)] font-mono tabular-nums">
            <span className="font-semibold text-[var(--fz-ink)]">{rankedClips.length} clips ranked</span>
            <span aria-hidden="true">·</span>
            <span>{stats.words.toLocaleString()} words</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(stats.duration)} total</span>
            <span aria-hidden="true">·</span>
            <span>{stats.fillersCount} fillers flagged</span>
            <span aria-hidden="true">·</span>
            <span>{stats.dedupedCount} overlaps removed</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">via {providerLabel(transcriptionProvider)}</span>
          </div>
        )}

        {/* Results Workspace */}
        {showResults && (
          <div className="mt-6 border-t border-[var(--fz-border)] pt-7">
            <div className="mb-5 flex flex-col gap-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--fz-ink)]">
                    Extracted highlights
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--fz-ink-muted)] mt-0.5">
                    Review ranked cuts, edit the full transcript, or batch-export captions and MP4s.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBrandKitOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[38px] text-xs font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] cursor-pointer whitespace-nowrap"
                  >
                    <Bookmark className="h-3.5 w-3.5 text-[var(--fz-accent)]" aria-hidden="true" />
                    <span>Brand kits</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAllSrt}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[38px] text-xs font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] cursor-pointer whitespace-nowrap"
                  >
                    <FileCode className="h-3.5 w-3.5 text-[var(--fz-ink-muted)]" aria-hidden="true" />
                    <span>Export all SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAllMp4}
                    disabled={isExportingAll}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[38px] text-xs font-semibold text-[var(--fz-ink)] hover:border-[var(--fz-accent)] hover:text-[var(--fz-accent)] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {isExportingAll ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--fz-accent)]" aria-hidden="true" />
                        <span>{batchStatus || 'Exporting...'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5 text-[var(--fz-ink-muted)]" aria-hidden="true" />
                        <span>Export all MP4</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Clip workspace view"
                className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[var(--fz-surface-subtle)] p-1 border border-[var(--fz-border)] w-full sm:w-fit"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'flowzora'}
                  onClick={() => setViewMode('flowzora')}
                  className={`flex-1 sm:flex-initial rounded-md px-3.5 min-h-[40px] text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    viewMode === 'flowzora'
                      ? 'bg-[var(--fz-surface)] text-[var(--fz-ink)] shadow-sm border border-[var(--fz-border)]'
                      : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] border border-transparent'
                  }`}
                >
                  Semantic ranked
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'transcript'}
                  onClick={() => setViewMode('transcript')}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 min-h-[40px] text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    viewMode === 'transcript'
                      ? 'bg-[var(--fz-surface)] text-[var(--fz-ink)] shadow-sm border border-[var(--fz-border)]'
                      : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] border border-transparent'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Transcript Studio</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'naive'}
                  onClick={() => setViewMode('naive')}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 min-h-[40px] text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    viewMode === 'naive'
                      ? 'bg-[var(--fz-surface)] text-[var(--fz-ink)] shadow-sm border border-[var(--fz-border)]'
                      : 'text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] border border-transparent'
                  }`}
                >
                  <SplitSquareVertical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Fixed 60s cuts</span>
                </button>
              </div>
            </div>

            {viewMode === 'flowzora' && (
              <div>
                {/* Interactive Episode Timeline */}
                <div className="mb-7 rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)] p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs mb-3">
                    <span className="font-semibold text-[var(--fz-ink)] tabular-nums">
                      Episode timeline ({formatDuration(stats.duration)})
                    </span>
                    <span className="text-[var(--fz-ink-muted)]">
                      Select a marker to jump to that clip
                    </span>
                  </div>

                  <div className="relative h-12 w-full rounded-lg bg-[var(--fz-surface)] border border-[var(--fz-border)] overflow-hidden flex items-center px-1">
                    <div aria-hidden="true" className="flex items-center gap-0.5 w-full h-7 opacity-25">
                      {Array.from({ length: 96 }).map((_, i) => (
                        <div
                          key={i}
                          className="flex-1 bg-[var(--fz-ink-muted)] rounded-sm"
                          style={{ height: `${20 + ((i * 19) % 80)}%` }}
                        />
                      ))}
                    </div>

                    {rankedClips.map((clip, i) => {
                      const leftPercent = Math.min(92, Math.max(0.5, (clip.startTime / Math.max(1, stats.duration)) * 100));
                      const widthPercent = Math.min(28, Math.max(5.5, (clip.duration / Math.max(1, stats.duration)) * 100));
                      const isTop = i === 0;
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          onClick={() => jumpToClip(clip.id)}
                          className={`absolute h-9 rounded-md flex items-center justify-center text-[11px] font-semibold font-mono tabular-nums transition-transform hover:scale-[1.03] active:scale-95 cursor-pointer ${
                            isTop
                              ? 'bg-[var(--fz-accent)] text-[var(--fz-accent-ink)]'
                              : 'bg-[var(--fz-ink)]/85 text-[var(--fz-canvas)] hover:bg-[var(--fz-accent)] hover:text-[var(--fz-accent-ink)]'
                          }`}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          aria-label={`Jump to Rank ${clip.rank}, ${formatDuration(clip.startTime)} to ${formatDuration(clip.endTime)}, score ${clip.score.compositeScore} out of 100`}
                          title={`#${clip.rank} (${formatDuration(clip.startTime)}–${formatDuration(clip.endTime)}) · Score ${clip.score.compositeScore}`}
                        >
                          #{clip.rank}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--fz-ink-muted)] font-mono tabular-nums">
                    <span>0:00</span>
                    <span className="hidden sm:inline font-sans">Snapped to natural sentence boundaries</span>
                    <span>{formatDuration(stats.duration)}</span>
                  </div>
                </div>

                {/* Ranked Clip Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {rankedClips.map((clip) => {
                    const isHighlighted = highlightedClipId === clip.id;
                    const dims = [
                      { label: 'Hook', val: clip.score.dimensions.hookStrength },
                      { label: 'Coherence', val: clip.score.dimensions.standaloneCoherence },
                      { label: 'Emotion', val: clip.score.dimensions.emotionalPayoff },
                      { label: 'Trend', val: clip.score.dimensions.topicTrendAlignment },
                    ];
                    return (
                      <article
                        key={clip.id}
                        id={`clip-card-${clip.id}`}
                        className={`flex flex-col justify-between rounded-xl border p-5 transition-colors duration-200 bg-[var(--fz-canvas)] ${
                          isHighlighted
                            ? 'border-[var(--fz-accent)] ring-2 ring-[var(--fz-accent)]/30'
                            : 'border-[var(--fz-border)] hover:border-[var(--fz-border-strong)]'
                        }`}
                      >
                        <div>
                          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--fz-border)]">
                            <span className="font-mono text-xs font-semibold text-[var(--fz-ink)] tabular-nums">
                              Rank #{clip.rank}
                              <span className="text-[var(--fz-ink-muted)] font-normal">
                                {' · '}
                                {formatDuration(clip.startTime)}–{formatDuration(clip.endTime)} ({clip.duration}s)
                              </span>
                            </span>
                            <span className="font-mono text-base font-bold text-[var(--fz-accent)] tabular-nums">
                              {clip.score.compositeScore}/100
                            </span>
                          </div>

                          {/* 4-Dimension Score Breakdown (hairline rows, zero nested card) */}
                          <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2.5 text-xs">
                            {dims.map((d) => (
                              <div key={d.label} className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <dt className="text-[var(--fz-ink-muted)]">{d.label}</dt>
                                  <dd className="font-mono font-semibold text-[var(--fz-ink)] tabular-nums">
                                    {d.val}/10
                                  </dd>
                                </div>
                                <div className="h-1 w-full rounded-full bg-[var(--fz-border)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[var(--fz-accent)]"
                                    style={{ width: `${Math.min(100, Math.max(0, d.val * 10))}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </dl>

                          <p className="mt-4 text-xs sm:text-[13px] text-[var(--fz-ink)] leading-relaxed font-medium">
                            {clip.score.reasoning}
                          </p>

                          <p className="mt-2 text-xs text-[var(--fz-ink-body)] leading-relaxed line-clamp-3 italic">
                            &ldquo;{clip.transcriptSnippet}&rdquo;
                          </p>
                        </div>

                        <div className="mt-4 pt-3.5 border-t border-[var(--fz-border)] space-y-3">
                          {/* Accessible Trim Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--fz-ink-muted)]">Trim bounds</span>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                              <button
                                type="button"
                                onClick={() => handleNudge(clip.id, 'start', -1)}
                                aria-label={`Move start of clip ${clip.rank} back 1 second`}
                                className="rounded-md border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-2.5 min-h-[36px] text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-95 transition-all cursor-pointer"
                              >
                                Start -1s
                              </button>
                              <button
                                type="button"
                                onClick={() => handleNudge(clip.id, 'start', 1)}
                                aria-label={`Move start of clip ${clip.rank} forward 1 second`}
                                className="rounded-md border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-2.5 min-h-[36px] text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-95 transition-all cursor-pointer"
                              >
                                Start +1s
                              </button>
                              <button
                                type="button"
                                onClick={() => handleNudge(clip.id, 'end', -1)}
                                aria-label={`Move end of clip ${clip.rank} back 1 second`}
                                className="rounded-md border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-2.5 min-h-[36px] text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-95 transition-all cursor-pointer"
                              >
                                End -1s
                              </button>
                              <button
                                type="button"
                                onClick={() => handleNudge(clip.id, 'end', 1)}
                                aria-label={`Move end of clip ${clip.rank} forward 1 second`}
                                className="rounded-md border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-2.5 min-h-[36px] text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-95 transition-all cursor-pointer"
                              >
                                End +1s
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewClip(clip)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-3 min-h-[44px] text-xs font-semibold text-[var(--fz-accent-ink)] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                              <span>Preview {aspectRatio}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSocialCopyClip(clip)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3.5 min-h-[44px] text-xs font-semibold text-[var(--fz-ink)] hover:bg-[var(--fz-surface-subtle)] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                              aria-label={`Generate social copy for clip ${clip.rank}`}
                            >
                              <FileText className="h-3.5 w-3.5 text-[var(--fz-ink-muted)]" aria-hidden="true" />
                              <span>Copy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportClip(clip)}
                              disabled={exportingClipId === clip.id}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-surface)] px-3.5 min-h-[44px] text-xs font-semibold text-[var(--fz-ink)] hover:border-[var(--fz-accent)] hover:text-[var(--fz-accent)] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
                              aria-label={`Export clip ${clip.rank} as MP4`}
                            >
                              {exportingClipId === clip.id ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--fz-accent)]" aria-hidden="true" />
                                  <span className="font-mono text-[11px] tabular-nums">
                                    {exportProgress !== null ? `${exportProgress}%` : '...'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Export</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {viewMode === 'transcript' && (
              <TranscriptStudio
                words={fullTranscriptWords}
                scriptPreference={scriptPreference}
                onCreateClip={handleCreateCustomClip}
                onGlobalReplace={handleGlobalWordReplace}
              />
            )}

            {viewMode === 'naive' && (
              <div className="rounded-xl border border-[var(--fz-danger)]/30 bg-[var(--fz-danger-soft)] p-5 sm:p-6">
                <div className="flex items-start gap-3 mb-5">
                  <AlertTriangle className="h-5 w-5 text-[var(--fz-danger)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--fz-ink)]">
                      Why rigid 60-second timer slicing falls short
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--fz-ink-body)] mt-1 leading-relaxed">
                      Basic clippers cut recordings at fixed timestamps without checking sentences or pauses, chopping words in half and leaving thoughts unfinished.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {naiveClips.map((nc) => (
                    <div
                      key={nc.id}
                      className="rounded-lg border border-[var(--fz-danger)]/20 bg-[var(--fz-surface)] p-4 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-[var(--fz-danger)] tabular-nums mb-1.5">
                        <span>Fixed 60s</span>
                        <span>{formatDuration(nc.startTime)}–{formatDuration(nc.endTime)}</span>
                      </div>
                      <p className="text-[var(--fz-ink-body)] line-clamp-3 italic leading-relaxed">
                        &ldquo;{nc.textSnippet}&rdquo;
                      </p>
                      {nc.cutMidSentence && (
                        <p className="mt-2 text-[11px] font-semibold text-[var(--fz-danger)]">
                          Cut mid-sentence
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {previewClip && (
        <ClipVideoPreview
          clip={previewClip}
          scriptPreference={scriptPreference}
          initialAspectRatio={aspectRatio}
          onScriptChange={setScriptPreference}
          onClose={() => setPreviewClip(null)}
          sourceMediaUrl={sourceMediaUrl}
          sourceMediaType={sourceMediaType}
          sourceVideoKey={sourceVideoKey}
          editSettings={editSettings}
          onEditSettingsChange={updateEditSettings}
          onOpenBrandKits={() => setBrandKitOpen(true)}
          onGlobalWordReplace={handleGlobalWordReplace}
        />
      )}

      <SocialCopyModal
        isOpen={!!socialCopyClip}
        onClose={() => setSocialCopyClip(null)}
        clip={socialCopyClip}
        defaultScriptPreference={scriptPreference}
      />

      <BrandKitDrawer
        isOpen={brandKitOpen}
        onClose={() => setBrandKitOpen(false)}
        settings={editSettings}
        scriptPreference={scriptPreference}
        onApply={(kitSettings, kitScript) => {
          updateEditSettings(kitSettings);
          setScriptPreference(kitScript);
          flashToast('Brand kit applied to preview & exports.');
        }}
      />
    </div>
  );
}
