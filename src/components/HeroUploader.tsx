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
} from 'lucide-react';
import { CandidateClip, AspectRatio, SourceLanguage } from '@/lib/pipeline/types';
import ClipVideoPreview from '@/components/ClipVideoPreview';
import SocialCopyModal from '@/components/SocialCopyModal';
import { exportClipInBrowser, isBrowserMp4RecordingSupported } from '@/lib/pipeline/client-video-exporter';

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
  if (provider === 'cloudflare') return 'Cloudflare Workers AI';
  if (provider === 'openai') return 'OpenAI Whisper';
  if (provider === 'mixed') return 'Cloudflare + Groq fallback';
  return 'Groq Whisper';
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
  const scriptPreference = 'english';
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceMediaUrl, setSourceMediaUrl] = useState<string>('');
  const [sourceMediaType, setSourceMediaType] = useState<'video' | 'audio'>('video');
  const [sourceVideoKey, setSourceVideoKey] = useState<string>('');
  const MAX_VIDEO_DURATION_SEC = 10800;
  const [sourceDurationSec, setSourceDurationSec] = useState<number | null>(null);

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
    }
  }, [selectedFile]);

  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [viewMode, setViewMode] = useState<'flowzora' | 'naive'>('flowzora');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [, setRequiresTopup] = useState(false);

  const [rankedClips, setRankedClips] = useState<CandidateClip[]>([]);
  const [naiveClips, setNaiveClips] = useState<NaiveClip[]>([]);
  const [highlightedClipId, setHighlightedClipId] = useState<string | null>(null);
  const [previewClip, setPreviewClip] = useState<CandidateClip | null>(null);
  const [socialCopyClip, setSocialCopyClip] = useState<CandidateClip | null>(null);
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

        setRankedClips(sanitizeClips(d.rankedResult.rankedClips || []));
        setNaiveClips(d.rankedResult.comparisonWithNaiveChunking?.naiveClips || []);
        setStats({
          duration: d.duration,
          words: d.transcription.words.length,
          fillersCount: d.fillerReport.fillerCount,
          dedupedCount: d.rankedResult.dedupedCount,
        });
        setTranscriptionProvider(
          d.transcriptionProvider || d.transcription?.provider || 'cloudflare'
        );
        const scoring = json.scoring || d.scoring;
        setScoringNotice(scoring?.degraded && scoring?.message ? scoring.message : null);
        setShowResults(true);
        setViewMode('flowzora');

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
          fitMode: 'fit',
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
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-6 lg:gap-8 items-stretch">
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
            <div className="space-y-4">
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
                    className="w-full appearance-none rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-3.5 pr-10 min-h-[44px] text-sm font-medium text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 transition-colors cursor-pointer"
                  >
                    <option value="auto">Auto-detect language</option>
                    <option value="english">English</option>
                    <option value="hinglish">Hinglish (code-switched)</option>
                    <option value="hindi">Hindi</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
                  />
                </div>
                <p className="mt-1 text-xs text-[var(--fz-ink-muted)]">
                  Word-level timestamps with bilingual filler detection.
                </p>
              </div>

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
                    className="w-full appearance-none rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] pl-3.5 pr-10 min-h-[44px] text-sm font-medium text-[var(--fz-ink)] hover:border-[var(--fz-accent)]/60 transition-colors cursor-pointer"
                  >
                    <option value="9:16">9:16 · Reels, Shorts &amp; TikTok</option>
                    <option value="1:1">1:1 · Square Feed Post</option>
                    <option value="16:9">16:9 · Landscape YouTube</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--fz-ink-muted)]"
                  />
                </div>
                <p className="mt-1 text-xs text-[var(--fz-ink-muted)]">
                  Active speaker tracking with clean slide fallback.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleRunPipeline}
                disabled={isProcessing}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-6 min-h-[48px] text-[15px] font-semibold text-[var(--fz-accent-ink)] active:scale-[0.99] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Processing episode...</span>
                  </>
                ) : (
                  <span>Get clips for free</span>
                )}
              </button>
              <p className="text-xs text-[var(--fz-ink-muted)] text-center leading-relaxed text-balance">
                Ranked best-first · Up to 90s each · No card required
              </p>
            </div>
          </div>
        </div>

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
            <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--fz-ink)]">
                  Extracted highlights
                </h2>
                <p className="text-xs sm:text-sm text-[var(--fz-ink-muted)] mt-0.5">
                  Compare sentence-snapped clips against rigid 60-second timer cuts.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Clip comparison view"
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--fz-surface-subtle)] p-1 border border-[var(--fz-border)] w-full sm:w-auto"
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
          onScriptChange={() => {}}
          onClose={() => setPreviewClip(null)}
          sourceMediaUrl={sourceMediaUrl}
          sourceMediaType={sourceMediaType}
          sourceVideoKey={sourceVideoKey}
        />
      )}

      <SocialCopyModal
        isOpen={!!socialCopyClip}
        onClose={() => setSocialCopyClip(null)}
        clip={socialCopyClip}
        defaultScriptPreference={scriptPreference}
      />
    </div>
  );
}
