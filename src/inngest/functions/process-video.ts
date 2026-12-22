import { inngest, PROCESS_VIDEO_EVENT, ProcessVideoEventData } from '../client';
import { getJob, updateJob } from '@/lib/jobs/store';
import { getBufferFromR2, uploadBufferToR2 } from '@/lib/storage/r2';
import {
  extractAudioBuffer,
  isVideoFile,
  normalizeAudioToMp3IfNeeded,
  probeMediaDurationSec,
  splitAudioBufferIntoChunks,
} from '@/lib/pipeline/audio-extractor';
import {
  transcribeSingleChunk,
  resolveTranscriptionConfig,
  TranscriptionProvider,
  WhisperTranscriptionResult,
} from '@/lib/pipeline/whisper';
import { isCloudflareWhisperConfigured } from '@/lib/pipeline/cloudflare-whisper';
import { detectAndAnnotateFillers } from '@/lib/pipeline/filler-detect';
import { generateCandidateSegments, CandidateWindow } from '@/lib/pipeline/candidate-generator';
import {
  scoreCandidatesBatchWithHints,
  ScoringCircuitHints,
  buildScoringReport,
  calculateHeuristicScore,
} from '@/lib/pipeline/gemini-scorer';
import { dedupeAndRankCandidates } from '@/lib/pipeline/ranker';
import { applySignalBonuses } from '@/lib/pipeline/signal-analyzer';
import { refundCreditOnFailure } from '@/lib/billing/credits';
import { recordApiSpend } from '@/lib/billing/kill-switch';
import { inMemoryClips } from '@/lib/pipeline/video-exporter';
import { CandidateScore, SourceLanguage, ScriptPreference } from '@/lib/pipeline/types';
import { getRealEnv } from '@/lib/config/env';

const CHUNK_TARGET_BYTES = 8 * 1024 * 1024;
const MAX_CHUNKS = 30; // 30 × 8 MB ≈ 500 min at 64kbps — well past the 180-min limit
const SCORE_BATCH_SIZE = 8;
/** Group up to 6 LLM batches (48 candidates) per Inngest step to avoid cold-start and R2 overhead. */
const SCORE_STEP_SIZE = 48;

/**
 * Background pipeline for long videos (up to ~3 hours). Heavy stages are
 * durable Inngest steps sized for speed without compromising quality:
 * audio extraction/chunking, transcription (6x parallel sub-chunks),
 * batched scoring (48 candidates per step, single LLM call per 8 candidates),
 * and finalize. Large intermediates ride in R2 — never in step payloads.
 */
export const processVideo = inngest.createFunction(
  { id: 'process-video', triggers: [{ event: PROCESS_VIDEO_EVENT }], retries: 2 },
  async ({ event, step }) => {
    const data = event.data as ProcessVideoEventData;
    const { jobId, userId, fileKey, filename } = data;
    const language = (data.language || 'auto') as SourceLanguage;
    const scriptPreference = (data.scriptPreference || 'romanized') as ScriptPreference;

    try {
      return await runProcessVideo(data, language, scriptPreference, step);
    } catch (err: any) {
      // Final attempt failed (retries exhausted): mark the job and refund.
      await updateJob(jobId, {
        status: 'failed',
        progress: 100,
        stageDetail: '',
        error: err?.message || 'Background processing failed. Your credit was refunded — please try again.',
      }).catch(() => {});
      await refundCreditOnFailure(userId, data.billingJobId).catch(() => {});
      throw err;
    }
  }
);

async function runProcessVideo(
  data: ProcessVideoEventData,
  language: SourceLanguage,
  scriptPreference: ScriptPreference,
  // Inngest step tools (contextually typed at the call site; kept loose here
  // so this helper stays decoupled from the Inngest generic machinery).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  step: any
): Promise<{ jobId: string; rankedCount: number }> {
  const { jobId, fileKey, filename } = data;

    // ---- Step 1: load media, extract audio, split into R2-backed chunks ----
    const prep = await step.run('load-media', async () => {
      const [, source] = await Promise.all([
        updateJob(jobId, { status: 'extracting', progress: 4, stageDetail: 'Extracting audio…' }),
        getBufferFromR2(fileKey),
      ]);
      if (!source || source.length === 0) {
        throw new Error('Could not retrieve media file from storage. Please re-upload and try again.');
      }

      const [extractedResult, probed] = await Promise.all([
        isVideoFile(filename)
          ? extractAudioBuffer(source, filename).catch((extractErr: any) => {
              throw new Error(`Audio extraction failed: ${extractErr.message}`);
            })
          : normalizeAudioToMp3IfNeeded(source, filename),
        probeMediaDurationSec(source, filename).catch(() => null),
      ]);
      const audioBuffer = extractedResult.audioBuffer;
      const audioFilename = extractedResult.audioFilename;

      const { chunks, estimatedTotalSec } = await splitAudioBufferIntoChunks(audioBuffer, {
        chunkTargetBytes: CHUNK_TARGET_BYTES,
        maxChunks: MAX_CHUNKS,
        knownDurationSec: probed ?? undefined,
        inputFilename: audioFilename,
      });
      const durationSec = probed && probed > 0 ? Math.round(probed) : Math.round(estimatedTotalSec);

      // Persist all chunks to R2 in parallel so later steps can fetch them.
      const chunkKeys = await Promise.all(
        chunks.map(async (chunk, i) => {
          const key = `jobs/${jobId}/chunk-${i}.mp3`;
          await uploadBufferToR2(key, chunk.buffer, 'audio/mpeg');
          return key;
        })
      );
      await updateJob(jobId, {
        durationSec,
        progress: 8,
        stageDetail: `Audio ready — ${chunks.length} part${chunks.length > 1 ? 's' : ''} to transcribe…`,
      });
      return {
        chunkKeys,
        offsets: chunks.map((c) => Number(c.startSec.toFixed(2))),
        extractOffsets: chunks.map((c) => Number(c.extractStartSec.toFixed(2))),
        chunkDurations: chunks.map((c, i) => {
          const nextStart = i + 1 < chunks.length ? chunks[i + 1].startSec : durationSec;
          const extractStart = c.extractStartSec;
          return Math.max(1, Number((nextStart - extractStart).toFixed(2)));
        }),
        durationSec,
        audioFilename,
      };
    });

    // ---- Steps 2..N: transcribe one chunk per step (sequential, durable) ----
    // Strict order: Cloudflare Workers AI first per chunk, Groq/OpenAI only
    // as backup when Cloudflare fails. resolveTranscriptionConfig describes
    // the backup only (null when Cloudflare-only mode).
    const config = resolveTranscriptionConfig();
    if (!config.apiKey && !isCloudflareWhisperConfigured()) {
      throw new Error(
        'Transcription is not configured. Please set CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (primary) and optionally GROQ_API_KEY (free backup) or OPENAI_API_KEY.'
      );
    }
    const numChunks = prep.chunkKeys.length;
    const chunkResults: WhisperTranscriptionResult[] = [];
    for (let i = 0; i < numChunks; i++) {
      const chunkKey = prep.chunkKeys[i];
      const nominalStart = prep.offsets[i];
      const extractStart = prep.extractOffsets?.[i] ?? nominalStart;
      const chunkDurationSec = prep.chunkDurations?.[i] ?? (numChunks === 1 ? prep.durationSec : undefined);
      const part = await step.run(`transcribe-chunk-${i}`, async () => {
        const chunkBuffer = await getBufferFromR2(chunkKey);
        if (!chunkBuffer || chunkBuffer.length === 0) {
          throw new Error(`Missing audio chunk ${i + 1}/${numChunks} in storage.`);
        }
        const result = await transcribeSingleChunk(chunkBuffer, prep.audioFilename, language, config, chunkDurationSec);
        // Re-offset onto the full timeline using extractStart (not nominalStart),
        // then drop words inside the overlap region covered by the previous chunk.
        const words = result.words
          .map((w) => ({
            word: w.word,
            start: Number((w.start + extractStart).toFixed(2)),
            end: Number((w.end + extractStart).toFixed(2)),
          }))
          .filter((w) => i === 0 || w.start >= nominalStart - 0.15);
        const segments = result.segments
          .map((s) => ({
            ...s,
            start: Number((s.start + extractStart).toFixed(2)),
            end: Number((s.end + extractStart).toFixed(2)),
            words: s.words.map((w) => ({
              word: w.word,
              start: Number((w.start + extractStart).toFixed(2)),
              end: Number((w.end + extractStart).toFixed(2)),
            })),
          }))
          .filter((s) => i === 0 || s.end >= nominalStart - 0.15);
        return { ...result, words, segments };
      });
      chunkResults.push(part);
      await updateJob(jobId, {
        status: 'transcribing',
        progress: Math.round(8 + ((i + 1) / numChunks) * 52),
        stageDetail:
          numChunks > 1
            ? `Transcribing part ${i + 1} of ${numChunks}…`
            : 'Transcription complete — finding highlights…',
      });
    }

    // ---- Step: merge transcript, fillers, candidates (+ heuristic prefilter) ----
    const merged = await step.run('merge-transcript', async () => {
      const allWords = chunkResults.flatMap((r) => r.words);
      const allSegments = chunkResults.flatMap((r) => r.segments).map((s, idx) => ({ ...s, id: `seg-${idx}` }));
      const fullText = chunkResults.map((r) => r.text).join(' ').trim();
      const duration =
        allWords.length > 0
          ? Number(allWords[allWords.length - 1].end.toFixed(2))
          : prep.durationSec;
      // Preserve which backend actually ran: unanimous → that provider
      // (usually cloudflare), otherwise the backup fired on some chunks.
      const providerSet = new Set(chunkResults.map((r) => r.provider || 'cloudflare'));
      const provider: TranscriptionProvider =
        providerSet.size === 1 ? ([...providerSet][0] as TranscriptionProvider) : 'mixed';
      const transcription: WhisperTranscriptionResult = {
        text: fullText,
        language: chunkResults[0]?.language || 'en',
        duration,
        segments: allSegments,
        words: allWords,
        provider,
      };

      const fillerReport = detectAndAnnotateFillers(allWords, language);
      const candidates = generateCandidateSegments(allSegments, fillerReport.annotatedWords, duration);
      const prefiltered = false;

      // Stash the merged transcript in R2 — too large for step payloads.
      await uploadBufferToR2(
        `jobs/${jobId}/transcript.json`,
        Buffer.from(JSON.stringify({ transcription, fillerReport, candidates, prefiltered }), 'utf-8'),
        'application/json'
      );
      await updateJob(jobId, {
        status: 'scoring',
        progress: 64,
        stageDetail: `Scoring ${candidates.length} highlight candidates…`,
      });
      return { candidateCount: candidates.length, duration, prefiltered };
    });

    // ---- Steps: score up to 48 candidates per Inngest step (carrying circuit hints) ----
    // Consolidating batches cuts cold-start & R2 round-trips ~6x, and short-circuits
    // straight to finalize the instant all AI providers hit quota/circuit breakers.
    const scoreEntries: Array<[string, CandidateScore]> = [];
    let scoringHints: ScoringCircuitHints | undefined;
    const numSteps = Math.ceil(merged.candidateCount / SCORE_STEP_SIZE);
    for (let s = 0; s < numSteps; s++) {
      const stepIndex = s;
      const incomingHints = scoringHints;
      // If both Gemini and Groq already tripped in an earlier step, score the
      // entire remaining tail in finalize with zero extra Inngest/R2 round-trips.
      if (incomingHints?.geminiDisabled && incomingHints?.groqDisabled) {
        break;
      }
      const stepResult = await step.run(`score-step-${s}`, async () => {
        const stored = await getBufferFromR2(`jobs/${jobId}/transcript.json`);
        if (!stored) throw new Error('Missing transcript in storage.');
        const { candidates } = JSON.parse(stored.toString('utf-8')) as {
          candidates: CandidateWindow[];
        };
        const stepCandidates = candidates.slice(stepIndex * SCORE_STEP_SIZE, (stepIndex + 1) * SCORE_STEP_SIZE);
        const collected: Array<[string, CandidateScore]> = [];
        let hints = incomingHints;
        for (let offset = 0; offset < stepCandidates.length; offset += SCORE_BATCH_SIZE) {
          const slice = stepCandidates.slice(offset, offset + SCORE_BATCH_SIZE);
          if (hints?.geminiDisabled && hints?.groqDisabled) {
            const reason =
              hints.geminiReason ||
              (getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY') ? 'api_error' : 'no_api_key');
            for (const c of slice) {
              collected.push([c.id, { ...calculateHeuristicScore(c), fallbackReason: reason }]);
            }
            continue;
          }
          const { scoreMap, hints: nextHints } = await scoreCandidatesBatchWithHints(slice, language, hints);
          hints = nextHints;
          collected.push(...scoreMap.entries());
        }
        return { entries: collected, hints };
      });
      scoreEntries.push(...stepResult.entries);
      scoringHints = stepResult.hints;
      await updateJob(jobId, {
        status: 'scoring',
        progress: Math.round(64 + ((s + 1) / Math.max(1, numSteps)) * 26),
        stageDetail:
          numSteps > 1
            ? `Scoring highlights (part ${s + 1} of ${numSteps})…`
            : 'Scoring highlights…',
      });
    }

    // ---- Step: rank, persist result, settle billing ----
    const final = await step.run('finalize', async () => {
      const stored = await getBufferFromR2(`jobs/${jobId}/transcript.json`);
      if (!stored) throw new Error('Missing transcript in storage.');
      const { transcription, fillerReport, candidates } = JSON.parse(stored.toString('utf-8')) as {
        transcription: WhisperTranscriptionResult;
        fillerReport: ReturnType<typeof detectAndAnnotateFillers>;
        candidates: CandidateWindow[];
      };
      const scoreMap = new Map<string, CandidateScore>(scoreEntries);
      // Fill any candidates skipped by early circuit-breaker short-circuiting.
      if (scoreMap.size < candidates.length) {
        const reason =
          scoringHints?.geminiReason ||
          (getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY') ? 'api_error' : 'no_api_key');
        for (const c of candidates) {
          if (!scoreMap.has(c.id)) {
            scoreMap.set(c.id, { ...calculateHeuristicScore(c), fallbackReason: reason });
          }
        }
      }
      const scoring = buildScoringReport(scoreMap.values());
      // Zero-cost signal fusion (transcript-only here — full audio isn't
      // paged into this step; loudness peaks apply on the inline path).
      // applySignalBonuses never throws; engines/counts are unaffected.
      const { map: finalScoreMap } = await applySignalBonuses(
        scoreMap,
        candidates,
        transcription.words,
        transcription.duration
      );
      const rankedResult = dedupeAndRankCandidates(candidates, finalScoreMap, transcription.duration, 72);

      for (const c of rankedResult.rankedClips) {
        inMemoryClips.set(c.id, c);
      }

      const result = {
        duration: transcription.duration,
        language,
        scriptPreference,
        transcription,
        transcriptionProvider: transcription.provider || 'cloudflare',
        fillerReport,
        candidatesGenerated: candidates.length,
        rankedResult,
        scoring,
      };
      const resultKey = `jobs/${jobId}/result.json`;
      await uploadBufferToR2(resultKey, Buffer.from(JSON.stringify(result), 'utf-8'), 'application/json');

      // Cloudflare Whisper (primary) and Groq Whisper (backup) are both free
      // ($0.00/min); only the OpenAI backup incurs $0.006/min.
      const usesPaidBackup =
        (transcription.provider === 'openai' || transcription.provider === 'mixed') &&
        !Boolean(getRealEnv('GROQ_API_KEY'));
      const durationMinutes = (transcription.duration || 60) / 60;
      const estimatedCostUsd = Number((durationMinutes * (usesPaidBackup ? 0.006 : 0) + 0.0005).toFixed(4));
      await recordApiSpend(estimatedCostUsd).catch(() => {});

      return { rankedCount: rankedResult.rankedClips.length, resultKey };
    });

    await updateJob(jobId, {
      status: 'completed',
      progress: 100,
      stageDetail: '',
      resultKey: final.resultKey,
    });

    return { jobId, rankedCount: final.rankedCount };
}
