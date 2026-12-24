import { SourceLanguage, TranscriptSegment, WordTimestamp } from './types';

export interface LocalWhisperProgress {
  stage: 'audio' | 'model' | 'transcribing' | 'done';
  message: string;
  percent: number;
}

export interface LocalWhisperResult {
  duration: number;
  language: string;
  text: string;
  words: WordTimestamp[];
  segments: TranscriptSegment[];
  provider: 'local-browser';
}

/**
 * Decodes an uploaded audio or video file right in the browser and resamples it
 * to a 16 kHz mono Float32Array for local Whisper inference (zero upload required).
 */
export async function extractAudio16kMono(
  file: File,
  onProgress?: (p: LocalWhisperProgress) => void
): Promise<{ audio: Float32Array; durationSec: number }> {
  onProgress?.({ stage: 'audio', message: 'Reading audio track in your browser...', percent: 10 });

  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Your browser does not support Web Audio decoding for local transcription.');
  }

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    await ctx.close().catch(() => {});
    throw new Error(
      'Could not decode this container locally in the browser. Switch to Cloud (fast) mode for MKV/AVI or large fragmented videos.'
    );
  }
  await ctx.close().catch(() => {});

  const durationSec = decoded.duration;
  const targetSr = 16000;
  const channels = decoded.numberOfChannels;
  const srcLen = decoded.length;
  const srcSr = decoded.sampleRate;

  onProgress?.({ stage: 'audio', message: 'Resampling audio to 16 kHz mono...', percent: 22 });

  // Mix channels to mono first
  const mono = new Float32Array(srcLen);
  for (let ch = 0; ch < channels; ch++) {
    const chData = decoded.getChannelData(ch);
    for (let i = 0; i < srcLen; i++) {
      mono[i] += chData[i] / channels;
    }
  }

  if (srcSr === targetSr) {
    return { audio: mono, durationSec };
  }

  const outLen = Math.max(1, Math.round((srcLen * targetSr) / srcSr));
  const out = new Float32Array(outLen);
  const ratio = srcLen / outLen;
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(srcLen, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += mono[j];
    out[i] = sum / (end - start);
  }

  return { audio: out, durationSec };
}

/**
 * Dynamically loads Transformers.js from CDN only when the user opts into
 * local browser transcription — keeping the app bundle fast and lightweight.
 * Runs Whisper entirely on-device with zero server/API quota usage.
 */
export async function transcribeLocallyInBrowser(
  file: File,
  language: SourceLanguage,
  quality: 'fast' | 'accurate' = 'fast',
  onProgress?: (p: LocalWhisperProgress) => void
): Promise<LocalWhisperResult> {
  const { audio, durationSec } = await extractAudio16kMono(file, onProgress);

  onProgress?.({
    stage: 'model',
    message: quality === 'accurate' ? 'Loading Whisper Base (~80 MB, cached)...' : 'Loading Whisper Tiny (~40 MB, cached)...',
    percent: 30,
  });

  // Dynamic runtime import from jsDelivr CDN (avoids bloating Next.js bundle)
  const cdnUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';
  const transformers: any = await import(/* webpackIgnore: true */ cdnUrl);
  const { pipeline, env } = transformers;
  env.allowLocalModels = false;
  env.useBrowserCache = true;

  const isEnglish = language === 'english';
  const modelId =
    quality === 'accurate'
      ? isEnglish
        ? 'Xenova/whisper-base.en'
        : 'Xenova/whisper-base'
      : isEnglish
        ? 'Xenova/whisper-tiny.en'
        : 'Xenova/whisper-tiny';

  const asr = await pipeline('automatic-speech-recognition', modelId, {
    dtype: 'q8',
    progress_callback: (info: any) => {
      if (info?.status === 'progress' && typeof info.progress === 'number') {
        const mapped = 30 + Math.round(info.progress * 0.35);
        onProgress?.({
          stage: 'model',
          message: `Downloading ${modelId.split('/')[1]} (${Math.round(info.progress)}%)...`,
          percent: Math.min(65, mapped),
        });
      }
    },
  });

  onProgress?.({
    stage: 'transcribing',
    message: 'Transcribing locally on your device (zero quota used)...',
    percent: 70,
  });

  const whisperLang = language === 'hindi' ? 'hindi' : language === 'english' ? 'english' : undefined;
  const output: any = await asr(audio, {
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: 'word',
    ...(whisperLang ? { language: whisperLang, task: 'transcribe' } : {}),
  });

  const rawChunks: any[] = Array.isArray(output?.chunks) ? output.chunks : [];
  const words: WordTimestamp[] = rawChunks
    .map((c, idx) => {
      const text = String(c?.text || '').trim();
      const s = Number(c?.timestamp?.[0] ?? idx * 0.4);
      const rawEnd = c?.timestamp?.[1];
      const e = Number(Number.isFinite(rawEnd) ? rawEnd : s + 0.35);
      return {
        word: text,
        start: Number(Math.max(0, s).toFixed(2)),
        end: Number(Math.max(s + 0.08, e).toFixed(2)),
      };
    })
    .filter((w) => w.word.length > 0);

  // Build sentence-grouped segments from word timestamps
  const segments: TranscriptSegment[] = [];
  let bucket: WordTimestamp[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    bucket.push(w);
    const next = words[i + 1];
    const endsSentence = /[.?!।॥]\s*$/.test(w.word);
    const pause = next ? next.start - w.end >= 0.7 : false;
    const isLast = i === words.length - 1;
    if (endsSentence || pause || bucket.length >= 18 || isLast) {
      segments.push({
        id: `seg-local-${segments.length + 1}`,
        text: bucket.map((x) => x.word).join(' '),
        start: bucket[0].start,
        end: bucket[bucket.length - 1].end,
        words: bucket,
      });
      bucket = [];
    }
  }

  onProgress?.({ stage: 'done', message: 'Local transcription complete!', percent: 100 });

  return {
    duration: Number(durationSec.toFixed(1)),
    language: whisperLang || 'auto',
    text: String(output?.text || words.map((w) => w.word).join(' ')).trim(),
    words,
    segments,
    provider: 'local-browser',
  };
}
