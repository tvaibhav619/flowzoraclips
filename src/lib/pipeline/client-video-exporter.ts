import { WordTimestamp, ScriptPreference, AspectRatio } from './types';
import {
  DEFAULT_EDIT_SETTINGS,
  FramingLayout,
  SmartEditSettings,
  buildJumpCutPlan,
  formatCaptionWord,
  getCaptionPreset,
} from './caption-presets';

export interface ClientExportOptions {
  sourceMedia: File | string;
  clipId: string;
  startTime: number;
  endTime: number;
  words?: WordTimestamp[];
  transcriptSnippet?: string;
  scriptPreference?: ScriptPreference;
  format?: AspectRatio;
  fitMode?: FramingLayout;
  editSettings?: Partial<SmartEditSettings>;
  onProgress?: (percent: number) => void;
}

export interface ClientExportResult {
  blob: Blob;
  downloadUrl: string;
  filename: string;
  extension: 'mp4' | 'webm';
}

export function isBrowserMp4RecordingSupported(): boolean {
  if (typeof MediaRecorder === 'undefined') return false;
  return (
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2') ||
    MediaRecorder.isTypeSupported('video/mp4;codecs=avc1') ||
    MediaRecorder.isTypeSupported('video/mp4')
  );
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom: number = 1,
  srcRegion?: { sx: number; sy: number; sw: number; sh: number }
) {
  const vw = srcRegion ? srcRegion.sw : video.videoWidth || 1920;
  const vh = srcRegion ? srcRegion.sh : video.videoHeight || 1080;
  const sx0 = srcRegion ? srcRegion.sx : 0;
  const sy0 = srcRegion ? srcRegion.sy : 0;

  const srcAspect = vw / vh;
  const dstAspect = dw / dh;
  let sw = vw;
  let sh = vh;
  let sx = sx0;
  let sy = sy0;

  if (srcAspect > dstAspect) {
    sw = vh * dstAspect;
    sx = sx0 + (vw - sw) / 2;
  } else {
    sh = vw / dstAspect;
    sy = sy0 + (vh - sh) / 2;
  }

  if (zoom > 1.001) {
    const zW = sw / zoom;
    const zH = sh / zoom;
    sx += (sw - zW) / 2;
    sy += (sh - zH) / 2;
    sw = zW;
    sh = zH;
  }

  ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
}

/**
 * High-performance in-browser video renderer supporting 6 caption presets,
 * Devanagari/Romanized Hinglish typography, jump-cut pause & filler removal,
 * punch-in zoom, 2-speaker split screen, hook title, progress bar, watermark & end card.
 */
export async function exportClipInBrowser(
  options: ClientExportOptions
): Promise<ClientExportResult> {
  const {
    sourceMedia,
    clipId,
    startTime = 0,
    endTime = 30,
    words = [],
    transcriptSnippet = '',
    scriptPreference = 'romanized',
    format = '9:16',
    fitMode,
    editSettings,
    onProgress,
  } = options;

  const settings: SmartEditSettings = {
    ...DEFAULT_EDIT_SETTINGS,
    ...(editSettings || {}),
    framingLayout: fitMode || editSettings?.framingLayout || DEFAULT_EDIT_SETTINGS.framingLayout,
  };
  const preset = getCaptionPreset(settings.captionPresetId);
  const highlightColor = settings.highlightHex || preset.highlightHex;

  const duration = Math.max(1, Math.min(90, endTime - startTime));
  const safeEndTime = startTime + duration;

  // Build jump-cut plan (dead air + bilingual filler cutouts)
  const jumpPlan = buildJumpCutPlan(startTime, safeEndTime, words, {
    tightenPauses: settings.tightenPauses,
    pauseThresholdSec: settings.pauseThresholdSec,
    skipFillers: settings.skipFillers,
  });
  const keptSegments = jumpPlan.keptSegments;
  const totalOutputDuration = Math.max(
    1,
    keptSegments.reduce((sum, seg) => sum + (seg.end - seg.start), 0)
  );
  const endCardExtraSec = settings.endCardCta.trim() ? 2.2 : 0;

  // 1. Prepare video element
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.preload = 'auto';
  video.muted = false;
  video.volume = 1.0;
  video.style.position = 'fixed';
  video.style.top = '-9999px';
  video.style.left = '-9999px';
  video.style.width = '2px';
  video.style.height = '2px';
  video.style.opacity = '0';
  video.style.pointerEvents = 'none';
  document.body.appendChild(video);

  let objectUrlToRevoke: string | null = null;
  if (typeof sourceMedia === 'string') {
    video.src = sourceMedia;
  } else {
    objectUrlToRevoke = URL.createObjectURL(sourceMedia);
    video.src = objectUrlToRevoke;
  }

  await new Promise<void>((resolve, reject) => {
    if (video.readyState >= 1) return resolve();
    const timer = setTimeout(() => reject(new Error('Timeout loading video metadata in browser')), 15000);
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Failed to load video media in browser'));
    };
  });

  // 2. Prepare canvas dimensions
  const isVertical = format === '9:16';
  const isSquare = format === '1:1';
  const targetW = isVertical ? 1080 : isSquare ? 1080 : 1920;
  const targetH = isVertical ? 1920 : isSquare ? 1080 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    video.remove();
    if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    throw new Error('Could not initialize canvas 2D rendering context');
  }
  const renderCtx: CanvasRenderingContext2D = ctx;

  // Quarter-res scratch canvas for smooth blurred ambient background
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = Math.max(160, Math.round(targetW / 4));
  bgCanvas.height = Math.max(160, Math.round(targetH / 4));
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });

  // 3. Prepare subtitle word list (relative to clip startTime)
  const cleanWords = (words || [])
    .map((w: any) => {
      let s = Number(w.start ?? w.relStart ?? NaN);
      let e = Number(w.end ?? w.relEnd ?? NaN);
      if (!Number.isFinite(s) && Number.isFinite(e)) s = Math.max(0, e - 0.3);
      if (!Number.isFinite(e) && Number.isFinite(s)) e = s + 0.3;
      return {
        word: String(w.word || ''),
        devanagari: String(w.devanagari || w.word || ''),
        start: s,
        end: e,
        isFiller: Boolean(w.isFiller),
      };
    })
    .filter((w) => w.word.length > 0 && Number.isFinite(w.start) && Number.isFinite(w.end));

  const firstStart = Number(cleanWords[0]?.start ?? 0);
  const isAbsolute = startTime > 0.5 && (firstStart >= startTime - 3.0 || firstStart > duration);
  const offset = isAbsolute ? startTime : 0;

  let mappedWords = cleanWords
    .map((w) => ({
      word: w.word,
      devanagari: w.devanagari,
      relStart: Math.max(0, Number((w.start - offset).toFixed(2))),
      relEnd: Math.max(0.12, Number((w.end - offset).toFixed(2))),
      isFiller: w.isFiller,
      _relEnd: Number((w.end - offset).toFixed(2)),
    }))
    .filter((w) => w._relEnd > 0.15 && w.relStart <= duration + 0.5 && !(settings.skipFillers && w.isFiller))
    .map(({ _relEnd, ...rest }) => rest);

  if (mappedWords.length === 0 && cleanWords.length > 0) {
    mappedWords = cleanWords.map((w, i) => ({
      word: w.word,
      devanagari: w.devanagari,
      relStart: Number(((i / cleanWords.length) * duration).toFixed(2)),
      relEnd: Number((((i + 0.9) / cleanWords.length) * duration).toFixed(2)),
      isFiller: w.isFiller,
    }));
  }

  if (mappedWords.length === 0 && transcriptSnippet) {
    const parts = transcriptSnippet.split(/\s+/).filter(Boolean);
    if (parts.length > 0) {
      const step = duration / parts.length;
      mappedWords = parts.map((part, i) => ({
        word: part,
        devanagari: part,
        relStart: Number((i * step).toFixed(2)),
        relEnd: Number(((i + 0.9) * step).toFixed(2)),
        isFiller: false,
      }));
    }
  }

  // Group into natural 3–4 word vertical subtitle phrases
  const isDevanagari = scriptPreference === 'devanagari';
  const phrases: Array<{
    start: number;
    speechEnd: number;
    displayEnd: number;
    words: typeof mappedWords;
  }> = [];

  let chunk: typeof mappedWords = [];
  for (let i = 0; i < mappedWords.length; i++) {
    const w = mappedWords[i];
    chunk.push(w);
    const wordText = isDevanagari && w.devanagari ? w.devanagari : w.word;
    const isSentenceEnd = /[.?!|।॥\u0964\u0965]\s*$/.test(wordText) || /[.?!]\s*$/.test(w.word);
    const isClauseEnd = /[,;:…\u2026\-]\s*$/.test(wordText) || /[,;:]\s*$/.test(w.word);
    const nextWord = mappedWords[i + 1];
    const hasLongPause = nextWord && nextWord.relStart - w.relEnd >= 0.55;
    const hasBreathPause = nextWord && nextWord.relStart - w.relEnd >= 0.28;
    const shouldSplit =
      (isSentenceEnd && chunk.length >= 2) ||
      (isClauseEnd && chunk.length >= 3) ||
      (hasLongPause && chunk.length >= 2) ||
      (hasBreathPause && chunk.length >= 3) ||
      chunk.length >= 4 ||
      i === mappedWords.length - 1;

    if (shouldSplit) {
      phrases.push({
        start: chunk[0].relStart,
        speechEnd: chunk[chunk.length - 1].relEnd,
        displayEnd: chunk[chunk.length - 1].relEnd + 0.8,
        words: chunk,
      });
      chunk = [];
    }
  }

  for (let i = 0; i < phrases.length; i++) {
    const next = phrases[i + 1];
    if (next) {
      const pauseGap = next.start - phrases[i].speechEnd;
      phrases[i].displayEnd =
        pauseGap <= 1.5 ? next.start : Math.min(next.start, phrases[i].speechEnd + 1.0);
    } else {
      phrases[i].displayEnd = Math.min(duration, phrases[i].speechEnd + 1.2);
    }
  }

  // 4. Capture canvas + audio stream
  const canvasStream = canvas.captureStream(30);
  let audioTrack: MediaStreamTrack | null = null;
  let audioCtx: AudioContext | null = null;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
      const sourceNode = audioCtx.createMediaElementSource(video);
      const destNode = audioCtx.createMediaStreamDestination();
      sourceNode.connect(destNode);
      const tracks = destNode.stream.getAudioTracks();
      if (tracks.length > 0) audioTrack = tracks[0];
    }
  } catch {
    try {
      // @ts-ignore
      const vs = typeof video.captureStream === 'function' ? video.captureStream() : null;
      const tracks = vs?.getAudioTracks();
      if (tracks && tracks.length > 0) audioTrack = tracks[0];
    } catch {}
  }

  const outputStream = new MediaStream(
    audioTrack ? [...canvasStream.getVideoTracks(), audioTrack] : canvasStream.getVideoTracks()
  );

  let mimeType = 'video/webm';
  let extension: 'mp4' | 'webm' = 'mp4';
  const candidateTypes: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];

  for (const c of candidateTypes) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
      mimeType = c.mime;
      extension = c.ext;
      break;
    }
  }

  const recordedChunks: Blob[] = [];
  const recorder = new MediaRecorder(outputStream, {
    mimeType,
    videoBitsPerSecond: 5_000_000,
  });

  recorder.ondataavailable = (evt) => {
    if (evt.data && evt.data.size > 0) recordedChunks.push(evt.data);
  };

  // Seek to first kept segment
  let segIndex = 0;
  let elapsedBeforeSeg = 0;
  let isJumping = false;
  let renderingEndCard = false;
  let endCardStartMs = 0;

  video.currentTime = keptSegments[0].start;
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
    setTimeout(() => resolve(), 3500);
  });

  const fontFamily = isDevanagari
    ? '"Nirmala UI", "Noto Sans Devanagari", sans-serif'
    : '"Plus Jakarta Sans", Arial, sans-serif';
  const fontSize = Math.round((isVertical ? 54 : 44) * Math.max(0.8, Math.min(1.35, settings.fontScale)));
  const subtitleY = isVertical ? targetH - 360 : targetH - 160;

  return new Promise<ClientExportResult>(async (resolve, reject) => {
    let animId = 0;
    let isFinished = false;

    const cleanup = () => {
      isFinished = true;
      cancelAnimationFrame(animId);
      try {
        video.pause();
      } catch {}
      video.remove();
      if (audioCtx && audioCtx.state !== 'closed') {
        try {
          audioCtx.close();
        } catch {}
      }
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };

    const fail = (err: unknown) => {
      if (isFinished) return;
      cleanup();
      reject(err instanceof Error ? err : new Error('Browser export failed'));
    };

    recorder.onstop = () => {
      cleanup();
      const blob = new Blob(recordedChunks, { type: mimeType });
      const downloadUrl = URL.createObjectURL(blob);
      const filename = `flowzora_${clipId}_${format.replace(':', 'x')}.${extension}`;
      onProgress?.(100);
      resolve({ blob, downloadUrl, filename, extension });
    };

    recorder.onerror = (err) => {
      cleanup();
      reject(err);
    };

    const safetyTimeout = setTimeout(() => {
      if (!isFinished) {
        try {
          recorder.stop();
        } catch {}
      }
    }, (totalOutputDuration + endCardExtraSec + 10) * 1000);

    try {
      await video.play();
    } catch {
      try {
        video.muted = true;
        await video.play();
      } catch {}
    }

    await new Promise<void>((res) => {
      const deadline = Date.now() + 4000;
      const check = () => {
        if (isFinished) return res();
        if ((!video.paused && video.currentTime >= keptSegments[0].start + 0.04) || Date.now() > deadline) {
          return res();
        }
        setTimeout(check, 60);
      };
      check();
    });

    if (isFinished) return;
    try {
      recorder.start(100);
    } catch (err) {
      clearTimeout(safetyTimeout);
      fail(err);
      return;
    }

    function drawEndCard(progress: number) {
      renderCtx.fillStyle = '#0A0B10';
      renderCtx.fillRect(0, 0, targetW, targetH);

      // Subtle ambient glow band
      const grad = renderCtx.createRadialGradient(
        targetW / 2,
        targetH / 2,
        40,
        targetW / 2,
        targetH / 2,
        targetW * 0.65
      );
      grad.addColorStop(0, `${highlightColor}40`);
      grad.addColorStop(1, 'rgba(10, 11, 16, 0)');
      renderCtx.fillStyle = grad;
      renderCtx.fillRect(0, 0, targetW, targetH);

      const alpha = Math.min(1, progress * 3);
      renderCtx.save();
      renderCtx.globalAlpha = alpha;
      renderCtx.textAlign = 'center';
      renderCtx.textBaseline = 'middle';

      const ctaText = settings.endCardCta.trim();
      renderCtx.font = `700 ${Math.round(isVertical ? 58 : 48)}px ${fontFamily}`;
      renderCtx.fillStyle = '#FFFFFF';
      const maxW = targetW - 140;
      const wordsArr = ctaText.split(/\s+/);
      const lines: string[] = [];
      let line = '';
      for (const word of wordsArr) {
        const test = line ? `${line} ${word}` : word;
        if (renderCtx.measureText(test).width > maxW && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);

      const lineH = Math.round(isVertical ? 76 : 62);
      const startY = targetH / 2 - ((lines.length - 1) * lineH) / 2;
      lines.forEach((l, idx) => renderCtx.fillText(l, targetW / 2, startY + idx * lineH));

      if (settings.watermarkHandle.trim()) {
        renderCtx.font = `600 ${Math.round(isVertical ? 36 : 30)}px ${fontFamily}`;
        renderCtx.fillStyle = highlightColor;
        renderCtx.fillText(settings.watermarkHandle.trim(), targetW / 2, startY + lines.length * lineH + 40);
      }
      renderCtx.restore();
    }

    function renderFrame() {
      if (isFinished) return;

      // Optional end-card CTA segment
      if (renderingEndCard) {
        const elapsed = (Date.now() - endCardStartMs) / 1000;
        const totalDone = totalOutputDuration + Math.min(endCardExtraSec, elapsed);
        onProgress?.(Math.min(99, Math.round((totalDone / (totalOutputDuration + endCardExtraSec)) * 100)));
        drawEndCard(elapsed / Math.max(0.5, endCardExtraSec));
        if (elapsed >= endCardExtraSec) {
          clearTimeout(safetyTimeout);
          isFinished = true;
          try {
            recorder.stop();
          } catch {}
          return;
        }
        animId = requestAnimationFrame(renderFrame);
        return;
      }

      const currentSec = video.currentTime;
      const activeSeg = keptSegments[segIndex];

      // Jump across removed dead-air pauses / filler words
      if (!isJumping && (currentSec >= activeSeg.end || video.ended)) {
        elapsedBeforeSeg += Math.max(0, activeSeg.end - activeSeg.start);
        if (segIndex + 1 < keptSegments.length && !video.ended) {
          segIndex++;
          const nextSeg = keptSegments[segIndex];
          isJumping = true;
          video.currentTime = nextSeg.start;
          const release = () => {
            isJumping = false;
          };
          video.addEventListener('seeked', release, { once: true });
          setTimeout(release, 350);
          animId = requestAnimationFrame(renderFrame);
          return;
        } else if (endCardExtraSec > 0) {
          renderingEndCard = true;
          endCardStartMs = Date.now();
          try {
            video.pause();
          } catch {}
          animId = requestAnimationFrame(renderFrame);
          return;
        } else {
          clearTimeout(safetyTimeout);
          isFinished = true;
          try {
            recorder.stop();
          } catch {}
          return;
        }
      }

      const relSourceTime = Math.max(0, currentSec - startTime);
      const outputElapsed = elapsedBeforeSeg + Math.max(0, currentSec - activeSeg.start);
      onProgress?.(
        Math.min(99, Math.round((outputElapsed / (totalOutputDuration + endCardExtraSec)) * 100))
      );

      // Dynamic subtle punch-in zoom alternating every ~6s when enabled
      const zoomFactor =
        settings.smartZoom && Math.floor(outputElapsed / 5.5) % 2 === 1 ? 1.09 : 1.0;

      // Render video layer
      renderCtx.clearRect(0, 0, targetW, targetH);
      const vw = video.videoWidth || 1920;
      const vh = video.videoHeight || 1080;

      if (isVertical && settings.framingLayout === 'split') {
        // 2-speaker stacked vertical split-screen (left half top, right half bottom)
        const halfH = Math.floor(targetH / 2);
        const halfW = Math.floor(vw / 2);
        drawCoverVideo(renderCtx, video, 0, 0, targetW, halfH, zoomFactor, {
          sx: 0,
          sy: 0,
          sw: halfW,
          sh: vh,
        });
        drawCoverVideo(renderCtx, video, 0, halfH, targetW, targetH - halfH, zoomFactor, {
          sx: halfW,
          sy: 0,
          sw: vw - halfW,
          sh: vh,
        });
        renderCtx.fillStyle = 'rgba(10, 11, 16, 0.9)';
        renderCtx.fillRect(0, halfH - 3, targetW, 6);
      } else if (isVertical && settings.framingLayout === 'fit') {
        if (bgCtx) {
          bgCtx.save();
          bgCtx.filter = 'blur(6px) brightness(0.62)';
          drawCoverVideo(bgCtx, video, 0, 0, bgCanvas.width, bgCanvas.height, 1.0);
          bgCtx.restore();
          renderCtx.drawImage(bgCanvas, 0, 0, targetW, targetH);
        } else {
          renderCtx.fillStyle = '#0A0B10';
          renderCtx.fillRect(0, 0, targetW, targetH);
        }
        const scaleFit = Math.min(targetW / vw, targetH / vh) * zoomFactor;
        const fgW = vw * scaleFit;
        const fgH = vh * scaleFit;
        renderCtx.drawImage(video, (targetW - fgW) / 2, (targetH - fgH) / 2, fgW, fgH);
      } else {
        drawCoverVideo(renderCtx, video, 0, 0, targetW, targetH, zoomFactor);
      }

      // Optional hook title banner (first 4.5s)
      if (settings.showHookTitle && settings.hookTitleText.trim() && outputElapsed < 4.5) {
        const titleStr = settings.hookTitleText.trim();
        renderCtx.save();
        renderCtx.font = `800 ${Math.round(isVertical ? 44 : 36)}px ${fontFamily}`;
        renderCtx.textAlign = 'center';
        renderCtx.textBaseline = 'middle';
        const maxTitleW = targetW - 160;
        const metrics = renderCtx.measureText(titleStr);
        const boxW = Math.min(maxTitleW + 64, metrics.width + 64);
        const boxH = isVertical ? 96 : 78;
        const boxX = (targetW - boxW) / 2;
        const boxY = isVertical ? 140 : 48;
        renderCtx.fillStyle = 'rgba(10, 11, 16, 0.88)';
        drawRoundedRect(renderCtx, boxX, boxY, boxW, boxH, 18);
        renderCtx.fill();
        renderCtx.strokeStyle = highlightColor;
        renderCtx.lineWidth = 3;
        renderCtx.stroke();
        renderCtx.fillStyle = '#FFFFFF';
        renderCtx.fillText(titleStr, targetW / 2, boxY + boxH / 2, maxTitleW);
        renderCtx.restore();
      }

      // Optional watermark handle (top-left or top-right subtle)
      if (settings.watermarkHandle.trim()) {
        renderCtx.save();
        renderCtx.font = `600 ${isVertical ? 28 : 22}px ${fontFamily}`;
        renderCtx.textAlign = 'right';
        renderCtx.textBaseline = 'top';
        renderCtx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        renderCtx.shadowColor = 'rgba(0,0,0,0.75)';
        renderCtx.shadowBlur = 8;
        renderCtx.fillText(settings.watermarkHandle.trim(), targetW - 44, isVertical ? 64 : 32);
        renderCtx.restore();
      }

      // Animated karaoke captions (using chosen preset!)
      const activePhrase = phrases.find(
        (p) => relSourceTime >= p.start - 0.25 && relSourceTime < p.displayEnd
      );
      if (activePhrase && activePhrase.words.length > 0) {
        renderCtx.save();
        renderCtx.font = `800 ${fontSize}px ${fontFamily}`;
        renderCtx.textAlign = 'left';
        renderCtx.textBaseline = 'middle';

        const wordMetrics = activePhrase.words.map((w, idx) => {
          const nextW = activePhrase.words[idx + 1];
          const rawTok = isDevanagari && w.devanagari ? w.devanagari : w.word;
          const displayTok = formatCaptionWord(rawTok, settings.uppercase && !isDevanagari);
          const space = idx < activePhrase.words.length - 1 ? ' ' : '';
          const width = renderCtx.measureText(displayTok + space).width;
          const coreWidth = renderCtx.measureText(displayTok).width;
          const wordEnd = Math.max(w.relEnd, w.relStart + 0.15);
          const activeEnd = nextW ? Math.min(nextW.relStart, wordEnd + 0.35) : wordEnd + 0.35;
          const isCurrent = relSourceTime >= w.relStart && relSourceTime < activeEnd;
          const isPast = relSourceTime >= activeEnd;
          return { text: displayTok + space, coreWidth, width, isCurrent, isPast };
        });

        const totalWidth = wordMetrics.reduce((sum, m) => sum + m.width, 0);
        const startX = (targetW - totalWidth) / 2;

        // Preset container pill
        if (preset.boxBg !== 'transparent') {
          const padX = 32;
          const padY = 18;
          const boxH = fontSize + padY * 2;
          const boxW = Math.min(targetW - 60, totalWidth + padX * 2);
          const boxX = (targetW - boxW) / 2;
          const boxY = subtitleY - boxH / 2;

          renderCtx.fillStyle = preset.boxBg;
          drawRoundedRect(renderCtx, boxX, boxY, boxW, boxH, preset.id === 'minimal_bar' ? 12 : 20);
          renderCtx.fill();
          if (preset.boxBorder !== 'transparent') {
            renderCtx.lineWidth = 2;
            renderCtx.strokeStyle = preset.boxBorder;
            renderCtx.stroke();
          }
        }

        let curX = startX;
        wordMetrics.forEach((m) => {
          if (preset.wordBoxHighlight && m.isCurrent) {
            renderCtx.save();
            renderCtx.fillStyle = highlightColor;
            drawRoundedRect(renderCtx, curX - 10, subtitleY - fontSize * 0.62, m.coreWidth + 20, fontSize * 1.24, 14);
            renderCtx.fill();
            renderCtx.restore();
          }

          renderCtx.lineWidth = preset.strokeWidth;
          renderCtx.strokeStyle = preset.strokeHex;
          renderCtx.lineJoin = 'round';
          renderCtx.strokeText(m.text, curX, subtitleY);

          if (m.isCurrent) {
            renderCtx.fillStyle = preset.wordBoxHighlight ? '#FFFFFF' : highlightColor;
            renderCtx.shadowColor = preset.wordBoxHighlight ? 'transparent' : highlightColor;
            renderCtx.shadowBlur = preset.wordBoxHighlight ? 0 : 10;
          } else if (m.isPast) {
            renderCtx.fillStyle = preset.baseTextHex;
            renderCtx.shadowColor = 'transparent';
            renderCtx.shadowBlur = 0;
          } else {
            renderCtx.fillStyle = preset.upcomingTextHex;
            renderCtx.shadowColor = 'transparent';
            renderCtx.shadowBlur = 0;
          }

          renderCtx.fillText(m.text, curX, subtitleY);
          curX += m.width;
        });

        renderCtx.restore();
      }

      // Optional progress bar at bottom edge
      if (settings.showProgressBar) {
        const pct = Math.min(1, Math.max(0, outputElapsed / totalOutputDuration));
        const barH = isVertical ? 10 : 7;
        renderCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        renderCtx.fillRect(0, targetH - barH, targetW, barH);
        renderCtx.fillStyle = highlightColor;
        renderCtx.fillRect(0, targetH - barH, Math.round(targetW * pct), barH);
      }

      animId = requestAnimationFrame(renderFrame);
    }

    animId = requestAnimationFrame(renderFrame);
  });
}

/**
 * Generates a crisp 9:16 / 1:1 / 16:9 PNG cover thumbnail from the clip frame + hook headline.
 */
export async function exportClipCoverImage(options: {
  sourceMedia: File | string;
  timestampSec: number;
  title: string;
  highlightHex?: string;
  format?: AspectRatio;
  scriptPreference?: ScriptPreference;
}): Promise<{ blob: Blob; downloadUrl: string; filename: string }> {
  const {
    sourceMedia,
    timestampSec,
    title,
    highlightHex = '#FACC15',
    format = '9:16',
    scriptPreference = 'romanized',
  } = options;

  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  let revokeUrl: string | null = null;
  if (typeof sourceMedia === 'string') {
    video.src = sourceMedia;
  } else {
    revokeUrl = URL.createObjectURL(sourceMedia);
    video.src = revokeUrl;
  }

  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Cover video load timed out')), 10000);
    video.onloadedmetadata = () => {
      clearTimeout(t);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(t);
      reject(new Error('Failed to read frame for cover image'));
    };
  });

  video.currentTime = Math.max(0, Math.min(video.duration || timestampSec, timestampSec));
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
    setTimeout(resolve, 2500);
  });

  const isVertical = format === '9:16';
  const w = isVertical ? 1080 : format === '1:1' ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    throw new Error('Canvas unavailable');
  }

  drawCoverVideo(ctx, video, 0, 0, w, h, 1.04);

  const grad = ctx.createLinearGradient(0, h * 0.45, 0, h);
  grad.addColorStop(0, 'rgba(10,11,16,0)');
  grad.addColorStop(1, 'rgba(10,11,16,0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const fontFam =
    scriptPreference === 'devanagari'
      ? '"Nirmala UI", "Noto Sans Devanagari", sans-serif'
      : '"Plus Jakarta Sans", Arial, sans-serif';
  ctx.font = `800 ${isVertical ? 74 : 60}px ${fontFam}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  const maxW = w - 120;
  const words = title.trim().split(/\s+/).slice(0, 12);
  const lines: string[] = [];
  let line = '';
  for (const tok of words) {
    const next = line ? `${line} ${tok}` : tok;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = tok;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);

  const lineH = isVertical ? 90 : 74;
  const baseY = h - 180;
  // Accent bar above title
  ctx.fillStyle = highlightHex;
  drawRoundedRect(ctx, w / 2 - 64, baseY - lines.length * lineH - 42, 128, 12, 6);
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#0A0B10';
  ctx.fillStyle = '#FFFFFF';
  lines.forEach((l, i) => {
    const y = baseY - (lines.length - 1 - i) * lineH;
    ctx.strokeText(l, w / 2, y);
    ctx.fillText(l, w / 2, y);
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode cover PNG'))), 'image/png');
  });

  if (revokeUrl) URL.revokeObjectURL(revokeUrl);
  return {
    blob,
    downloadUrl: URL.createObjectURL(blob),
    filename: `flowzora_cover_${Date.now()}.png`,
  };
}
