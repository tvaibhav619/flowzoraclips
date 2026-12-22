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
  Sparkles,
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

function providerLabel(provider: string): string {
  if (provider === 'cloudflare') return 'Cloudflare Workers AI';
  if (provider === 'openai') return 'OpenAI Whisper';
  if (provider === 'mixed') return 'Cloudflare + Groq fallback';
  return 'Groq Whisper';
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
        setErrorMessage('Please select a video or audio file to upload before extracting clips.');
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
                setStatusMessage(`Uploading media (${fileSizeMB.toFixed(1)} MB): ${pct}%...`);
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
        setStatusMessage('Starting background processing job…');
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
            setStatusMessage(`${job.stageDetail || 'Processing in background…'}${pct}`);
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

  return (
    <div id="app" className="w-full max-w-4xl mx-auto">
      {/* Vizard-inspired elevated composer card */}
      <div className="studio-composer-shadow rounded-[28px] border border-[#141416]/[0.08] bg-white/95 dark:border-white/[0.1] dark:bg-[#13131a]/92 backdrop-blur-md p-4 sm:p-6 transition-colors duration-200">
        {/* Top Row: Clean Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-4 border-b border-[#141416]/[0.08] dark:border-white/[0.08]">
          <div className="flex items-center gap-2 text-[#141416] dark:text-white">
            <Upload className="h-4 w-4 text-[#4822a5] dark:text-[#a78bfa]" />
            <span className="text-sm font-semibold tracking-[-0.01em]">
              Upload a podcast or video
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <label htmlFor="language-select" className="sr-only">
                Source Language
              </label>
              <select
                id="language-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SourceLanguage)}
                className="w-full appearance-none rounded-full border border-[#141416]/[0.12] bg-[#f4f4f3]/70 pl-3.5 pr-8 py-1.5 text-xs font-medium text-[#141416] hover:border-[#4822a5]/40 focus:border-[#4822a5] focus:outline-none dark:border-white/[0.12] dark:bg-[#1b1b26] dark:text-[#f4f4f5] dark:hover:border-[#a78bfa]/50 dark:focus:border-[#a78bfa] transition-colors cursor-pointer min-h-[36px]"
              >
                <option value="auto">Language: Auto-detect</option>
                <option value="english">Language: English</option>
                <option value="hinglish">Language: Hinglish</option>
                <option value="hindi">Language: Hindi</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6b6e75] dark:text-[#8b91a1]" />
            </div>

            <div className="relative">
              <label htmlFor="ratio-select" className="sr-only">
                Aspect Ratio
              </label>
              <select
                id="ratio-select"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full appearance-none rounded-full border border-[#141416]/[0.12] bg-[#f4f4f3]/70 pl-3.5 pr-8 py-1.5 text-xs font-medium text-[#141416] hover:border-[#4822a5]/40 focus:border-[#4822a5] focus:outline-none dark:border-white/[0.12] dark:bg-[#1b1b26] dark:text-[#f4f4f5] dark:hover:border-[#a78bfa]/50 dark:focus:border-[#a78bfa] transition-colors cursor-pointer min-h-[36px]"
              >
                <option value="9:16">9:16 · Reels &amp; Shorts</option>
                <option value="1:1">1:1 · Square Post</option>
                <option value="16:9">16:9 · Landscape</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6b6e75] dark:text-[#8b91a1]" />
            </div>
          </div>
        </div>

        {/* Dropzone */}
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
          onClick={() => fileInputRef.current?.click()}
          className={`relative mt-4 rounded-2xl border border-dashed transition-all duration-150 px-5 py-8 sm:py-10 text-center cursor-pointer group ${
            isDragging
              ? 'border-[#4822a5] bg-[#f2edff] scale-[1.005] dark:border-[#a78bfa] dark:bg-[#231942]'
              : selectedFile
                ? 'border-[#4822a5]/40 bg-[#f9f7ff] dark:border-[#a78bfa]/45 dark:bg-[#1a1628]'
                : 'border-[#4822a5]/25 bg-[#fbfaff] hover:border-[#4822a5]/50 hover:bg-[#f5f1ff] dark:border-[#a78bfa]/25 dark:bg-[#171722] dark:hover:border-[#a78bfa]/55 dark:hover:bg-[#1e1a2e]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/x-msvideo,audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/x-m4a,audio/ogg,audio/flac,.mp4,.mov,.m4v,.webm,.mkv,.avi,.mp3,.wav,.m4a,.ogg,.flac"
            onChange={(e) => {
              if (e.target.files?.[0]) setSelectedFile(e.target.files[0]);
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
            aria-label="Choose video or audio file"
          />
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#4822a5]/[0.08] text-[#4822a5] dark:bg-[#7c5cfa]/20 dark:text-[#c4b5fd] group-hover:scale-105 transition-transform pointer-events-none">
            {selectedFile ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <Upload className="h-5 w-5" />
            )}
          </div>
          <p className="mt-3.5 text-sm font-medium text-[#141416] dark:text-[#f4f4f5] pointer-events-none">
            {selectedFile ? (
              <span>
                {selectedFile.name}{' '}
                <span className="font-mono text-xs text-[#6b6e75] dark:text-[#8b91a1] tabular-nums">
                  ({(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
                  {sourceDurationSec !== null && (
                    <> · {(sourceDurationSec / 60).toFixed(1)} min</>
                  )}
                  )
                </span>
              </span>
            ) : (
              <>
                Drop your video or audio file here, or{' '}
                <span className="text-[#4822a5] dark:text-[#a78bfa] underline underline-offset-4">
                  browse files
                </span>
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-[#6b6e75] dark:text-[#8b91a1] pointer-events-none">
            MP4, MOV, WebM, MKV, MP3, WAV, M4A · Up to 3 hours
          </p>

          {selectedFile && (
            <div
              className="mt-4 flex items-center justify-center gap-2 z-30 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full border border-[#141416]/15 bg-white px-4 py-1.5 text-xs font-medium text-[#141416] hover:bg-[#f4f4f3] dark:border-white/[0.14] dark:bg-[#232330] dark:text-white dark:hover:bg-[#2c2c3c] transition-colors cursor-pointer"
              >
                Change file
              </button>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#141416]/15 bg-white text-[#6b6e75] hover:text-[#141416] hover:bg-[#f4f4f3] dark:border-white/[0.14] dark:bg-[#232330] dark:text-[#b4b9c7] dark:hover:text-white dark:hover:bg-[#2c2c3c] transition-colors cursor-pointer"
                aria-label="Remove selected file"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {uploadProgress !== null && (
            <div className="mt-4 w-full max-w-md mx-auto pointer-events-none">
              <div className="flex justify-between text-xs text-[#3c4659] dark:text-[#b4b9c7] mb-1 font-mono tabular-nums">
                <span>Uploading…</span>
                <span className="font-semibold text-[#141416] dark:text-white">{uploadProgress}%</span>
              </div>
              <div className="w-full bg-[#4822a5]/10 dark:bg-white/[0.1] rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-[#4822a5] dark:bg-[#7c5cfa] h-1.5 transition-all duration-150 rounded-full"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-[#b91c1c]/20 bg-[#fef2f2] dark:border-[#ef4444]/30 dark:bg-[#2a1215] p-4 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#b91c1c] dark:text-[#f87171]" />
            <p className="text-xs font-medium text-[#7f1d1d] dark:text-[#fecaca] break-words leading-relaxed">
              {errorMessage}
            </p>
          </div>
        )}

        {/* Degraded Scoring Notice */}
        {scoringNotice && !errorMessage && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-50 dark:border-amber-400/30 dark:bg-amber-950/40 p-3.5 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <p className="text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed">
              {scoringNotice}
            </p>
          </div>
        )}

        {/* Action Row */}
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-[#6b6e75] dark:text-[#8b91a1] text-center sm:text-left">
            {statusMessage ? (
              <span className="inline-flex items-center gap-2 font-medium text-[#4822a5] dark:text-[#a78bfa]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{statusMessage}</span>
              </span>
            ) : showResults ? (
              <span className="tabular-nums">
                {stats.words} words · {stats.duration}s · {stats.fillersCount} fillers flagged · {stats.dedupedCount} overlaps removed · via {providerLabel(transcriptionProvider)}
              </span>
            ) : (
              <span>Every qualifying clip ranked best-first · AI subtitles · Scene-aware 9:16 crop</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleRunPipeline}
            disabled={isProcessing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#4822a5] hover:bg-[#3a1a87] dark:bg-[#6d4aff] dark:hover:bg-[#7c5cfa] px-7 py-3 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4822a5]/50 dark:focus-visible:ring-[#a78bfa]/60 disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing…</span>
              </>
            ) : (
              <span>Get clips for free</span>
            )}
          </button>
        </div>

        {/* Results Workspace */}
        {showResults && (
          <div className="mt-8 border-t border-[#141416]/[0.08] dark:border-white/[0.08] pt-8">
            <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#141416] dark:text-white">
                  Extracted Highlights
                </h2>
                <p className="text-xs text-[#6b6e75] dark:text-[#8b91a1] mt-0.5">
                  Compare semantic sentence-snapped clips against fixed 60-second timer cuts
                </p>
              </div>

              <div className="inline-flex items-center rounded-full bg-[#f4f4f3] dark:bg-[#1b1b26] p-1 border border-[#141416]/[0.08] dark:border-white/[0.09]">
                <button
                  type="button"
                  onClick={() => setViewMode('flowzora')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    viewMode === 'flowzora'
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0b0b10]'
                      : 'text-[#3c4659] hover:text-[#141416] dark:text-[#b4b9c7] dark:hover:text-white'
                  }`}
                >
                  FLOWZORA (Semantic)
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('naive')}
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    viewMode === 'naive'
                      ? 'bg-[#141416] text-white dark:bg-white dark:text-[#0b0b10]'
                      : 'text-[#3c4659] hover:text-[#141416] dark:text-[#b4b9c7] dark:hover:text-white'
                  }`}
                >
                  <SplitSquareVertical className="h-3 w-3" />
                  Fixed 60s cuts
                </button>
              </div>
            </div>

            {viewMode === 'flowzora' && (
              <div>
                {/* Waveform Timeline */}
                <div className="mb-6 rounded-2xl border border-[#141416]/[0.08] bg-[#f8f7fc] dark:border-white/[0.08] dark:bg-[#181824] p-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1 text-xs mb-2.5">
                    <span className="font-semibold text-[#141416] dark:text-white tabular-nums">
                      Full Source Audio ({stats.duration}s)
                    </span>
                    <span className="font-medium text-[#4822a5] dark:text-[#a78bfa] tabular-nums">
                      {rankedClips.length} quality-gated highlights
                    </span>
                  </div>

                  <div className="relative h-10 w-full rounded-xl bg-white dark:bg-[#101018] border border-[#141416]/[0.06] dark:border-white/[0.08] overflow-hidden flex items-center px-1">
                    <div className="flex items-center gap-0.5 w-full h-6 opacity-35 dark:opacity-45">
                      {Array.from({ length: 90 }).map((_, i) => (
                        <div
                          key={i}
                          className="w-1 bg-[#9b6ef3] rounded-full"
                          style={{ height: `${20 + ((i * 17) % 80)}%` }}
                        />
                      ))}
                    </div>

                    {rankedClips.map((clip, i) => {
                      const leftPercent = Math.min(90, Math.max(2, (clip.startTime / Math.max(1, stats.duration)) * 100));
                      const widthPercent = Math.min(30, Math.max(8, (clip.duration / Math.max(1, stats.duration)) * 100));
                      const colors = [
                        'bg-[#4822a5] text-white',
                        'bg-[#6d44cf] text-white',
                        'bg-[#8b5cf6] text-white',
                        'bg-[#a78bfa] text-[#141416]',
                      ];
                      return (
                        <div
                          key={clip.id}
                          className={`absolute h-7 rounded-md flex items-center justify-center text-[10px] font-semibold font-mono tabular-nums ${colors[i % colors.length]}`}
                          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                          title={`Rank #${clip.rank}: ${clip.startTime}s - ${clip.endTime}s (Score: ${clip.score.compositeScore})`}
                        >
                          #{clip.rank}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#6b6e75] dark:text-[#8b91a1] font-mono tabular-nums">
                    <span>00:00</span>
                    <span className="hidden sm:inline font-sans">Snapped to natural sentence boundaries</span>
                    <span>{stats.duration}s</span>
                  </div>
                </div>

                {/* Ranked Clip Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {rankedClips.map((clip) => (
                    <article
                      key={clip.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#141416]/[0.08] bg-[#fbfbfa] dark:border-white/[0.09] dark:bg-[#181822] p-5 transition-colors hover:border-[#4822a5]/30 dark:hover:border-[#a78bfa]/40"
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2 mb-2">
                          <span className="font-mono text-xs font-semibold text-[#4822a5] dark:text-[#a78bfa] tabular-nums">
                            Rank #{clip.rank} · {clip.startTime}s–{clip.endTime}s ({clip.duration}s)
                          </span>
                          <span className="font-mono text-sm font-semibold text-[#141416] dark:text-white tabular-nums">
                            {clip.score.compositeScore}/100
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-white dark:bg-[#12121a] border border-[#141416]/[0.06] dark:border-white/[0.07] p-3 text-xs font-mono tabular-nums">
                          <div className="flex justify-between">
                            <span className="text-[#6b6e75] dark:text-[#8b91a1]">Hook</span>
                            <span className="font-semibold text-[#141416] dark:text-white">{clip.score.dimensions.hookStrength}/10</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#6b6e75] dark:text-[#8b91a1]">Coherence</span>
                            <span className="font-semibold text-[#141416] dark:text-white">{clip.score.dimensions.standaloneCoherence}/10</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#6b6e75] dark:text-[#8b91a1]">Emotion</span>
                            <span className="font-semibold text-[#141416] dark:text-white">{clip.score.dimensions.emotionalPayoff}/10</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#6b6e75] dark:text-[#8b91a1]">Trend</span>
                            <span className="font-semibold text-[#141416] dark:text-white">{clip.score.dimensions.topicTrendAlignment}/10</span>
                          </div>
                        </div>

                        <p className="mt-3 text-xs italic text-[#4822a5] bg-[#f2edff]/60 dark:text-[#d8b4fe] dark:bg-[#6d28d9]/20 rounded-lg px-3 py-2">
                          “{clip.score.reasoning}”
                        </p>

                        <p className="mt-2.5 text-xs text-[#3c4659] dark:text-[#b4b9c7] leading-relaxed line-clamp-3">
                          “{clip.transcriptSnippet}”
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#141416]/[0.08] dark:border-white/[0.08]">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-3">
                          <span className="text-[#6b6e75] dark:text-[#8b91a1]">Trim</span>
                          <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleNudge(clip.id, 'start', -1)}
                              className="rounded-full border border-[#141416]/[0.12] bg-white px-2.5 py-1 hover:bg-[#f4f4f3] text-[#141416] dark:border-white/[0.12] dark:bg-[#22222f] dark:text-[#e4e6ed] dark:hover:bg-[#2c2c3d] cursor-pointer"
                            >
                              -1s
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudge(clip.id, 'start', 1)}
                              className="rounded-full border border-[#141416]/[0.12] bg-white px-2.5 py-1 hover:bg-[#f4f4f3] text-[#141416] dark:border-white/[0.12] dark:bg-[#22222f] dark:text-[#e4e6ed] dark:hover:bg-[#2c2c3d] cursor-pointer"
                            >
                              +1s
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudge(clip.id, 'end', -1)}
                              className="rounded-full border border-[#141416]/[0.12] bg-white px-2.5 py-1 hover:bg-[#f4f4f3] text-[#141416] dark:border-white/[0.12] dark:bg-[#22222f] dark:text-[#e4e6ed] dark:hover:bg-[#2c2c3d] cursor-pointer"
                            >
                              End -1s
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudge(clip.id, 'end', 1)}
                              className="rounded-full border border-[#141416]/[0.12] bg-white px-2.5 py-1 hover:bg-[#f4f4f3] text-[#141416] dark:border-white/[0.12] dark:bg-[#22222f] dark:text-[#e4e6ed] dark:hover:bg-[#2c2c3d] cursor-pointer"
                            >
                              End +1s
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewClip(clip)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#4822a5] py-2 text-xs font-medium text-white hover:bg-[#3a1a87] dark:bg-[#6d4aff] dark:hover:bg-[#7c5cfa] transition-colors cursor-pointer min-h-[38px]"
                          >
                            <Play className="h-3 w-3 fill-white" />
                            <span>Preview ({aspectRatio})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSocialCopyClip(clip)}
                            className="inline-flex items-center justify-center gap-1 rounded-full border border-[#141416]/[0.14] bg-white px-3.5 py-2 text-xs font-medium text-[#141416] hover:bg-[#f4f4f3] dark:border-white/[0.14] dark:bg-[#22222f] dark:text-white dark:hover:bg-[#2c2c3d] transition-colors cursor-pointer min-h-[38px]"
                            title="Generate social copy"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#4822a5] dark:text-[#a78bfa]" />
                            <span className="hidden xs:inline">Copy</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportClip(clip)}
                            disabled={exportingClipId === clip.id}
                            className="inline-flex items-center justify-center gap-1 rounded-full border border-[#141416]/[0.14] bg-white px-3.5 py-2 text-xs font-medium text-[#141416] hover:border-[#4822a5] hover:text-[#4822a5] dark:border-white/[0.14] dark:bg-[#22222f] dark:text-white dark:hover:border-[#a78bfa] dark:hover:text-[#c4b5fd] transition-colors min-h-[38px] cursor-pointer disabled:opacity-60"
                            title="Download 9:16 vertical MP4"
                          >
                            {exportingClipId === clip.id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4822a5] dark:text-[#a78bfa]" />
                                <span className="font-mono text-[11px] tabular-nums">
                                  {exportProgress !== null ? `${exportProgress}%` : '…'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3.5 w-3.5" />
                                <span className="hidden xs:inline">Export</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {viewMode === 'naive' && (
              <div className="rounded-2xl border border-[#b91c1c]/20 bg-[#fef2f2]/60 dark:border-[#ef4444]/30 dark:bg-[#241215] p-6">
                <div className="flex items-start gap-3 mb-5">
                  <AlertTriangle className="h-5 w-5 text-[#b91c1c] dark:text-[#f87171] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#141416] dark:text-white">
                      The problem with fixed 60-second chunking
                    </h3>
                    <p className="text-xs text-[#3c4659] dark:text-[#cbd5e1] mt-1 leading-relaxed">
                      Basic tools slice recordings on strict timer intervals without analyzing sentences or pauses, chopping words in half and leaving thoughts unfinished.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {naiveClips.map((nc) => (
                    <div
                      key={nc.id}
                      className="rounded-xl border border-[#b91c1c]/15 bg-white dark:border-[#ef4444]/25 dark:bg-[#181014] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#b91c1c] dark:text-[#f87171] tabular-nums mb-1.5">
                        <span>Fixed 60s</span>
                        <span>{nc.startTime}s–{nc.endTime}s</span>
                      </div>
                      <p className="text-[#3c4659] dark:text-[#cbd5e1] line-clamp-3 italic">
                        “{nc.textSnippet}”
                      </p>
                      {nc.cutMidSentence && (
                        <p className="mt-2 text-[11px] font-medium text-[#b91c1c] dark:text-[#f87171]">
                          Cuts mid-sentence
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
