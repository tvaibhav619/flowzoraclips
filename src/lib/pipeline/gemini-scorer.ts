import { GoogleGenAI } from '@google/genai';
import { CandidateScore, ScoreDimensions, ScoringEngine, ScoringFallbackReason, ScoringReport } from './types';
import { CandidateWindow } from './candidate-generator';
import { recordApiUsage, estimateTokens } from '@/lib/usage/usage-tracker';
import { getRealEnv } from '@/lib/config/env';

const SCORING_SYSTEM_INSTRUCTION = `You are an elite short-form video editor and algorithmic viral strategist specializing in Hindi, Hinglish, and English creator content (YouTube Shorts, Instagram Reels, TikTok).
Your job is to evaluate candidate audio/video segments from long-form podcasts (each clip runs 15 to 90 seconds — long enough to carry the full context of one complete thought) and assign rigorous, explainable scores from 0.0 to 10.0 across 4 specific dimensions:

1. hookStrength (0.0 to 10.0):
   - How compelling are the first 3-5 seconds?
   - Does it begin with a counter-intuitive statement, a high-stakes question, an emotional outburst, or an unresolved curiosity loop?
   - Low score if it starts with rambling, polite throat-clearing, or mid-sentence filler.

2. standaloneCoherence (0.0 to 10.0):
   - Can a complete stranger understand this clip without having watched the rest of the 45-minute podcast?
   - Does it have a self-contained beginning, middle, and end without dangling pronouns or unreferenced names?

3. emotionalPayoff (0.0 to 10.0):
   - Does the clip deliver on the promise of the hook?
   - Does it provide an actionable "aha!" takeaway, an inspirational punchline, a hilarious laugh, or raw vulnerability?

4. topicTrendAlignment (0.0 to 10.0):
   - How strongly does this topic resonate with Indian and global digital creators and Gen-Z/Millennial audiences?
   - High scoring topics: founder discipline, financial independence, career pivots, creator burnout, relationship realities, tech & AI.

Output strict JSON with exact numerical floats and a 1-line transparent reasoning explanation.`;

/**
 * Score a single candidate segment. Strict order — never reversed:
 *   1. Gemini first (primary).
 *   2. Groq LLM backup ONLY when Gemini hits its limit or errors.
 *   3. Offline heuristic last resort.
 * Groq reuses the existing GROQ_API_KEY (free tier, OpenAI-compatible chat
 * endpoint) — no new key needed.
 */
export interface ScoringCircuitHints {
  geminiDisabled?: boolean;
  geminiDisabledModels?: string[];
  geminiTransientFailures?: Record<string, number>;
  geminiReason?: ScoringFallbackReason;
  groqDisabled?: boolean;
  groqDisabledModels?: string[];
  groqTransientFailures?: Record<string, number>;
}

interface BatchCircuitState {
  geminiDisabled: boolean;
  geminiDisabledModels: Set<string>;
  geminiTransientFailures: Record<string, number>;
  geminiReason?: ScoringFallbackReason;
  groqDisabled: boolean;
  groqDisabledModels: Set<string>;
  groqTransientFailures: Record<string, number>;
}

const GEMINI_CALL_TIMEOUT_MS = 12_000;
const GEMINI_BATCH_TIMEOUT_MS = 25_000;
const GEMINI_TRANSIENT_RETRIES = 1; // initial attempt + 1 retry per batch call on 503/504/timeout
const GEMINI_TRANSIENT_BASE_DELAY_MS = 1_600;
// Only permanently disable a Gemini model after consecutive transient failures across batches.
const GEMINI_TRANSIENT_DISABLE_THRESHOLD = 3;

const GROQ_CALL_TIMEOUT_MS = 12_000;
const GROQ_BATCH_TIMEOUT_MS = 20_000;
// Keep Groq sub-batches small so reasoning models stay safely under free-tier 8,000 TPM limits.
const GROQ_MAX_BATCH_SIZE = 3;
const GROQ_CANDIDATE_TEXT_LIMIT = 320;
const GROQ_INTER_SUBBATCH_DELAY_MS = 1_200;
const GROQ_MAX_RATE_LIMIT_WAIT_MS = 8_000;
const GROQ_TRANSIENT_DISABLE_THRESHOLD = 3;

// Keep multi-candidate prompts compact so Gemini stays fast and Groq free-tier TPM limits don't trip.
const MULTI_CANDIDATE_TEXT_LIMIT = 450;
// Use gemini-3.5-flash-lite first for fast, low-latency bulk JSON scoring (minimal thinking default).
const DEFAULT_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-helium'];
const DEFAULT_GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createCircuitState(hints?: ScoringCircuitHints): BatchCircuitState {
  return {
    geminiDisabled: Boolean(hints?.geminiDisabled),
    geminiDisabledModels: new Set<string>(hints?.geminiDisabledModels || []),
    geminiTransientFailures: { ...(hints?.geminiTransientFailures || {}) },
    geminiReason: hints?.geminiReason,
    groqDisabled: Boolean(hints?.groqDisabled),
    groqDisabledModels: new Set<string>(hints?.groqDisabledModels || []),
    groqTransientFailures: { ...(hints?.groqTransientFailures || {}) },
  };
}

function serializeCircuitHints(circuit: BatchCircuitState): ScoringCircuitHints {
  return {
    geminiDisabled: circuit.geminiDisabled,
    geminiDisabledModels: [...circuit.geminiDisabledModels],
    geminiTransientFailures: { ...circuit.geminiTransientFailures },
    geminiReason: circuit.geminiReason,
    groqDisabled: circuit.groqDisabled,
    groqDisabledModels: [...circuit.groqDisabledModels],
    groqTransientFailures: { ...circuit.groqTransientFailures },
  };
}

function formatApiError(err: any): string {
  const status = err?.status ?? err?.error?.code ?? err?.code ?? '';
  const msg = String(err?.message || err || '').slice(0, 260);
  return status ? `[${status}] ${msg}` : msg;
}

function isTimeoutError(err: any): boolean {
  const name = String(err?.name || '');
  const msg = String(err?.message || err || '');
  return /TimeoutError|AbortError/i.test(name) || /timed out|timeout/i.test(msg);
}

function isAuthGeminiError(err: any): boolean {
  const status = Number(err?.status ?? err?.error?.code ?? err?.code ?? 0);
  const text = `${err?.message ?? ''} ${JSON.stringify(err?.error ?? '')}`;
  return [401, 403].includes(status) || /API_KEY_INVALID|PERMISSION_DENIED|invalid.*api.*key/i.test(text);
}

/** True for errors where retrying this exact Gemini model later in the same job is pointless. */
export function isPermanentGeminiModelError(err: any): boolean {
  const status = Number(err?.status ?? err?.error?.code ?? err?.code ?? 0);
  const text = `${err?.message ?? ''} ${JSON.stringify(err?.error ?? '')}`;
  if (status === 404 || /NOT_FOUND|no longer available|model.*not found/i.test(text)) {
    return true;
  }
  return isDailyQuotaGeminiError(err);
}

/** Detects hard daily/free-tier quota exhaustion (vs. short per-minute 429 bursts). */
export function isDailyQuotaGeminiError(err: any): boolean {
  const status = Number(err?.status ?? err?.error?.code ?? err?.code ?? 0);
  const text = `${err?.message ?? ''} ${JSON.stringify(err?.error ?? '')}`;
  if (status !== 429 && !/RESOURCE_EXHAUSTED|quota/i.test(text)) return false;
  return /per\s*day|daily|requests\s+per\s+day|retry\s+in\s+\d+\s*(h|m)\b|limit:\s*0\b/i.test(text);
}

/** Detects temporary capacity spikes, timeouts, and short per-minute rate limits. */
export function isTransientGeminiError(err: any): boolean {
  if (isAuthGeminiError(err) || isPermanentGeminiModelError(err)) return false;
  const status = Number(err?.status ?? err?.error?.code ?? err?.code ?? 0);
  const text = `${err?.message ?? ''} ${JSON.stringify(err?.error ?? '')}`;
  return (
    isTimeoutError(err) ||
    [429, 500, 502, 503, 504].includes(status) ||
    /UNAVAILABLE|DEADLINE_EXCEEDED|high demand|overloaded|try again later|temporar/i.test(text)
  );
}

/** Parse a short retry delay hint (in ms) from an API error message or Retry-After header. */
export function parseRetryDelayMs(text: string, fallbackMs: number, maxMs: number): number {
  const hmMatch = text.match(/retry\s+(?:after|in)\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (hmMatch && (hmMatch[1] || hmMatch[2] || hmMatch[3])) {
    const hours = Number(hmMatch[1] || 0);
    const mins = Number(hmMatch[2] || 0);
    const secs = Number(hmMatch[3] || 0);
    if (hours > 0 || mins >= 2) return Number.POSITIVE_INFINITY;
    const ms = Math.round((mins * 60 + secs) * 1000);
    if (ms > 0) return Math.min(maxMs, ms + 250);
  }
  const msMatch = text.match(/try again in\s+(\d+(?:\.\d+)?)ms/i);
  if (msMatch) {
    return Math.min(maxMs, Math.round(Number(msMatch[1])) + 200);
  }
  return Math.min(maxMs, fallbackMs);
}

function recordGeminiFailure(
  circuit: BatchCircuitState,
  model: string,
  allModels: string[],
  err: any,
  reason: ScoringFallbackReason
): void {
  circuit.geminiReason = circuit.geminiReason ?? reason;
  if (isAuthGeminiError(err)) {
    if (!circuit.geminiDisabled) {
      console.warn('[Scoring] Circuit breaker opened for Gemini (auth error) — skipping remaining Gemini calls.');
    }
    circuit.geminiDisabled = true;
    return;
  }
  if (isPermanentGeminiModelError(err)) {
    circuit.geminiDisabledModels.add(model);
  } else if (isTransientGeminiError(err)) {
    const count = (circuit.geminiTransientFailures[model] || 0) + 1;
    circuit.geminiTransientFailures[model] = count;
    if (count >= GEMINI_TRANSIENT_DISABLE_THRESHOLD) {
      circuit.geminiDisabledModels.add(model);
      console.warn(
        `[Scoring] Gemini model "${model}" hit ${count} consecutive transient failures — disabling for remaining batches.`
      );
    }
  } else {
    // Non-transient unexpected error (e.g. schema 400): disable this model only.
    circuit.geminiDisabledModels.add(model);
  }

  if (allModels.every((m) => circuit.geminiDisabledModels.has(m))) {
    if (!circuit.geminiDisabled) {
      console.warn('[Scoring] Circuit breaker opened for all Gemini models — using Groq backup.');
    }
    circuit.geminiDisabled = true;
  }
}

function recordGeminiSuccess(circuit: BatchCircuitState, model: string): void {
  circuit.geminiTransientFailures[model] = 0;
}

function isAuthGroqError(err: any): boolean {
  const status = Number(err?.status ?? 0);
  const text = String(err?.message || '');
  return [401, 403].includes(status) || /invalid_api_key/i.test(text);
}

function isRateLimitGroqError(err: any): boolean {
  const status = Number(err?.status ?? 0);
  const text = String(err?.message || '');
  return isTimeoutError(err) || status === 429 || /rate_limit|quota/i.test(text);
}

export function isGroqJsonValidationError(status: number, body: string): boolean {
  return status === 400 && /json_validate_failed|Failed to validate JSON/i.test(body);
}

function recordGroqTransientFailure(
  circuit: BatchCircuitState,
  model: string,
  allModels: string[]
): void {
  const count = (circuit.groqTransientFailures[model] || 0) + 1;
  circuit.groqTransientFailures[model] = count;
  if (count >= GROQ_TRANSIENT_DISABLE_THRESHOLD) {
    circuit.groqDisabledModels.add(model);
    if (allModels.every((m) => circuit.groqDisabledModels.has(m))) {
      circuit.groqDisabled = true;
    }
  }
}

function recordGroqSuccess(circuit: BatchCircuitState, model: string): void {
  circuit.groqTransientFailures[model] = 0;
}

export function chunkCandidates<T>(items: T[], size: number): T[][] {
  const safeSize = Math.max(1, size);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

function getGeminiModels(): string[] {
  const configuredModel = getRealEnv('GEMINI_MODEL');
  return configuredModel
    ? [configuredModel, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== configuredModel)]
    : DEFAULT_GEMINI_MODELS;
}

function getGroqModels(): string[] {
  const configured = (process.env.GROQ_SCORING_MODEL || '').trim();
  return configured
    ? [configured, ...DEFAULT_GROQ_MODELS.filter((m) => m !== configured)]
    : DEFAULT_GROQ_MODELS;
}

function truncateForBatch(text: string, limit: number = MULTI_CANDIDATE_TEXT_LIMIT): string {
  const compact = (text || '').replace(/\s+/g, ' ').trim();
  if (compact.length <= limit) return compact;
  return `${compact.slice(0, limit)}…`;
}

function buildMultiCandidatePrompt(
  candidates: CandidateWindow[],
  contextLanguage: string,
  textLimit: number = MULTI_CANDIDATE_TEXT_LIMIT
): string {
  const items = candidates.map((c) => ({
    id: c.id,
    durationSec: c.duration,
    startSec: c.startTime,
    endSec: c.endTime,
    openingLine: c.firstSentence.slice(0, 140),
    closingLine: c.lastSentence.slice(0, 140),
    transcript: truncateForBatch(c.text, textLimit),
  }));

  return `Language context: ${contextLanguage}
Evaluate EVERY candidate clip below and return ONLY valid JSON (no markdown, no extra prose) with a "scores" array containing exactly one object per candidate id (use the exact "id" string provided).

Each item in "scores" must have:
- id (exact matching string)
- hookStrength (float 0.0 to 10.0)
- standaloneCoherence (float 0.0 to 10.0)
- emotionalPayoff (float 0.0 to 10.0)
- topicTrendAlignment (float 0.0 to 10.0)
- reasoning (1 short sentence)

Candidates JSON:
${JSON.stringify(items)}`;
}

export function extractJsonFromModelText(rawText: string): any {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    // Recover JSON object/array if a reasoning model emits brief surrounding prose.
    const objStart = cleaned.indexOf('{');
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(cleaned.slice(objStart, objEnd + 1));
    }
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
    }
    throw new Error('Could not extract valid JSON from model response.');
  }
}

function parseMultiCandidateJson(
  rawText: string,
  expectedIds: Set<string>,
  engine: ScoringEngine
): Map<string, CandidateScore> {
  const out = new Map<string, CandidateScore>();
  if (!rawText || !rawText.trim()) return out;
  const parsed = extractJsonFromModelText(rawText);
  if (!parsed) return out;
  const arr: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.scores)
      ? parsed.scores
      : Array.isArray(parsed?.results)
        ? parsed.results
        : [];
  for (const item of arr) {
    const id = typeof item?.id === 'string' ? item.id : '';
    if (!id || !expectedIds.has(id) || out.has(id)) continue;
    const dimensions: ScoreDimensions = {
      hookStrength: clampScore(item.hookStrength),
      standaloneCoherence: clampScore(item.standaloneCoherence),
      emotionalPayoff: clampScore(item.emotionalPayoff),
      topicTrendAlignment: clampScore(item.topicTrendAlignment),
    };
    out.set(id, {
      dimensions,
      compositeScore: calculateCompositeScore(dimensions),
      reasoning: typeof item.reasoning === 'string' && item.reasoning.trim()
        ? item.reasoning.trim()
        : 'Strong contextual engagement and topic alignment.',
      scoringEngine: engine,
    });
  }
  return out;
}

export async function scoreCandidateWithGemini(
  candidate: CandidateWindow,
  contextLanguage: string = 'hinglish',
  circuit?: BatchCircuitState
): Promise<CandidateScore> {
  const apiKey = getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY');
  // Defaults to no_api_key; overwritten if a call is attempted and fails.
  let fallbackReason: ScoringFallbackReason = circuit?.geminiReason || 'no_api_key';

  if (apiKey && !circuit?.geminiDisabled) {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const prompt = `Candidate Segment (${candidate.duration}s):
Duration: ${candidate.startTime}s to ${candidate.endTime}s
Opening Hook Line: "${candidate.firstSentence}"
Closing Payoff Line: "${candidate.lastSentence}"
Full Transcript:
"""
${candidate.text}
"""

Evaluate this candidate and respond with structured JSON.`;

    const models = getGeminiModels();

    for (const model of models) {
      if (circuit?.geminiDisabled || circuit?.geminiDisabledModels.has(model)) continue;

      let lastErr: any = null;
      for (let attempt = 0; attempt <= GEMINI_TRANSIENT_RETRIES; attempt++) {
        try {
          const interaction = await ai.interactions.create(
            {
              model,
              input: prompt,
              system_instruction: SCORING_SYSTEM_INSTRUCTION,
              store: false,
              generation_config: {
                thinking_level: 'minimal',
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    hookStrength: { type: 'number', description: 'Score 0 to 10 for hook impact' },
                    standaloneCoherence: { type: 'number', description: 'Score 0 to 10 for self-contained coherence' },
                    emotionalPayoff: { type: 'number', description: 'Score 0 to 10 for satisfying conclusion or punchline' },
                    topicTrendAlignment: { type: 'number', description: 'Score 0 to 10 for topic virality and trend resonance' },
                    reasoning: { type: 'string', description: '1-sentence transparent explanation of why this moment works or fails' },
                  },
                  required: ['hookStrength', 'standaloneCoherence', 'emotionalPayoff', 'topicTrendAlignment', 'reasoning'],
                },
              },
            },
            { maxRetries: 0, timeout: GEMINI_CALL_TIMEOUT_MS }
          );

          const responseText = interaction.output_text?.trim();
          if (responseText) {
            const parsed = extractJsonFromModelText(responseText);
            const dimensions: ScoreDimensions = {
              hookStrength: clampScore(parsed.hookStrength),
              standaloneCoherence: clampScore(parsed.standaloneCoherence),
              emotionalPayoff: clampScore(parsed.emotionalPayoff),
              topicTrendAlignment: clampScore(parsed.topicTrendAlignment),
            };

            const compositeScore = calculateCompositeScore(dimensions);
            if (circuit) recordGeminiSuccess(circuit, model);

            // Usage ledger (estimate-based, never throws — see usage-tracker).
            await recordApiUsage({ provider: 'gemini', kind: 'request', amount: 1 });
            return {
              dimensions,
              compositeScore,
              reasoning: parsed.reasoning || 'Strong contextual engagement and topic alignment.',
              scoringEngine: 'gemini',
            };
          }
          fallbackReason = 'empty_response';
          lastErr = null;
          break;
        } catch (err: any) {
          lastErr = err;
          fallbackReason = classifyScoringError(err);
          const canRetry = attempt < GEMINI_TRANSIENT_RETRIES && isTransientGeminiError(err);
          if (canRetry) {
            const waitMs = parseRetryDelayMs(
              formatApiError(err),
              GEMINI_TRANSIENT_BASE_DELAY_MS + Math.floor(Math.random() * 400),
              5_000
            );
            if (Number.isFinite(waitMs)) {
              console.warn(
                `Gemini live scoring transient failure (${model}), retrying in ${waitMs}ms: ${formatApiError(err)}`
              );
              await sleep(waitMs);
              continue;
            }
          }
          break;
        }
      }

      if (lastErr) {
        console.warn(
          `Gemini live scoring failed (${fallbackReason}) using model "${model}": ${formatApiError(lastErr)}`
        );
        if (circuit) {
          recordGeminiFailure(circuit, model, models, lastErr, fallbackReason);
          if (circuit.geminiDisabled) break;
        }
      }
    }
  }

  // Deterministic heuristic scoring fallback when offline or without API key.
  // Tagged so a degraded run is never mistaken for a real AI ranking.
  // Backup: Groq LLM (same free GROQ_API_KEY as the transcription backup)
  // before giving up on AI ranking entirely.
  if (!circuit?.groqDisabled) {
    const groqScore = await scoreCandidateWithGroq(candidate, contextLanguage, circuit);
    if (groqScore) return groqScore;
  }
  return { ...calculateHeuristicScore(candidate), fallbackReason };
}

/**
 * Backup scorer via Groq's free chat-completions endpoint (OpenAI-compatible).
 * Tries models in order — if Groq retires an id (404 model_not_found, as
 * happened to llama-3.3-70b-versatile in Aug 2026) the next one is tried.
 * Returns null (never throws) so the caller falls through to heuristics.
 */
async function scoreCandidateWithGroq(
  candidate: CandidateWindow,
  contextLanguage: string = 'hinglish',
  circuit?: BatchCircuitState
): Promise<CandidateScore | null> {
  const apiKey = getRealEnv('GROQ_API_KEY');
  if (!apiKey) return null;
  // Groq's recommended replacement for the retired llama-3.3-70b-versatile.
  const configured = (process.env.GROQ_SCORING_MODEL || '').trim();
  const models = configured
    ? [configured, ...DEFAULT_GROQ_MODELS.filter((m) => m !== configured)]
    : DEFAULT_GROQ_MODELS;
  let lastError = '';
  for (const model of models) {
    if (circuit?.groqDisabled || circuit?.groqDisabledModels.has(model)) continue;
    try {
      const score = await scoreCandidateWithGroqModel(candidate, contextLanguage, apiKey, model, circuit);
      if (score) return score;
      if (circuit?.groqDisabled) return null;
      // Try next Groq model if this one returned empty/invalid output or failed.
      continue;
    } catch (err: any) {
      if (isGroqModelNotFound(err)) {
        lastError = err.message;
        circuit?.groqDisabledModels.add(model);
        if (circuit && models.every((m) => circuit.groqDisabledModels.has(m))) {
          if (!circuit.groqDisabled) {
            console.warn('[Scoring] Circuit breaker opened for all Groq models in this batch — falling back to heuristic scoring.');
          }
          circuit.groqDisabled = true;
          return null;
        }
        console.warn(`[Scoring] Groq model "${model}" not found, trying next…`);
        continue;
      }
      if (isRateLimitGroqError(err)) {
        lastError = err.message;
        if (circuit) recordGroqTransientFailure(circuit, model, models);
        if (circuit?.groqDisabled) {
          console.warn('[Scoring] Circuit breaker opened for all Groq models after repeated rate limits — falling back to heuristic scoring.');
          return null;
        }
        console.warn(`[Scoring] Groq model "${model}" rate-limited, trying next…`);
        continue;
      }
      if (circuit && isAuthGroqError(err)) {
        if (!circuit.groqDisabled) {
          console.warn('[Scoring] Circuit breaker opened for Groq (auth error) — falling back to heuristic scoring.');
        }
        circuit.groqDisabled = true;
      }
      console.warn('[Scoring] Groq backup error, falling back to heuristic scoring:', err?.message || err);
      return null;
    }
  }
  if (lastError) {
    console.warn('[Scoring] All Groq backup models unavailable, falling back to heuristic scoring:', lastError);
  }
  return null;
}

/** Groq returns 404 model_not_found for retired/unknown ids. */
function isGroqModelNotFound(err: any): boolean {
  const status = err?.status;
  const text = `${err?.message || ''}`;
  return status === 404 || /model_not_found|model.*decommissioned|model.*not exist|does not exist/i.test(text);
}

async function scoreCandidateWithGroqModel(
  candidate: CandidateWindow,
  contextLanguage: string,
  apiKey: string,
  model: string,
  circuit?: BatchCircuitState
): Promise<CandidateScore | null> {
  let useJsonMode = true;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const payload: Record<string, any> = {
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: SCORING_SYSTEM_INSTRUCTION },
          {
            role: 'user',
            content: `Candidate Segment (${candidate.duration}s, language: ${contextLanguage}):
Duration: ${candidate.startTime}s to ${candidate.endTime}s
Opening Hook Line: "${candidate.firstSentence}"
Closing Payoff Line: "${candidate.lastSentence}"
Full Transcript:
"""
${truncateForBatch(candidate.text, GROQ_CANDIDATE_TEXT_LIMIT)}
"""
Evaluate this candidate and respond with ONLY a raw JSON object (no markdown fences) with keys: hookStrength, standaloneCoherence, emotionalPayoff, topicTrendAlignment (numbers 0-10) and reasoning (1 sentence).`,
          },
        ],
      };
      if (useJsonMode) payload.response_format = { type: 'json_object' };

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(GROQ_CALL_TIMEOUT_MS),
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        // Retry once without strict json_object mode if Groq rejected the generated JSON format.
        if (useJsonMode && isGroqJsonValidationError(res.status, errText)) {
          useJsonMode = false;
          console.warn(`[Scoring] Groq model "${model}" returned json_validate_failed — retrying in plain JSON prompt mode.`);
          continue;
        }
        const err: any = new Error(
          `Groq backup failed (${res.status}): ${errText.slice(0, 200)}`
        );
        err.status = res.status;
        if (isAuthGroqError(err)) {
          if (circuit && !circuit.groqDisabled) {
            console.warn('[Scoring] Circuit breaker opened for Groq (auth error) — falling back to heuristic scoring.');
          }
          if (circuit) circuit.groqDisabled = true;
          console.warn(`[Scoring] ${err.message}`);
          return null;
        }
        if (isGroqModelNotFound(err) || isRateLimitGroqError(err)) {
          console.warn(`[Scoring] ${err.message}`);
          throw err;
        }
        console.warn(`[Scoring] ${err.message}`);
        return null;
      }
      const data: any = await res.json();
      const content: string = data?.choices?.[0]?.message?.content?.trim() || '';
      if (!content) return null;
      const parsed = extractJsonFromModelText(content);
      if (!parsed) return null;
      const dimensions: ScoreDimensions = {
        hookStrength: clampScore(parsed.hookStrength),
        standaloneCoherence: clampScore(parsed.standaloneCoherence),
        emotionalPayoff: clampScore(parsed.emotionalPayoff),
        topicTrendAlignment: clampScore(parsed.topicTrendAlignment),
      };
      if (circuit) recordGroqSuccess(circuit, model);
      // Usage ledger: estimated prompt+response tokens (never throws).
      await recordApiUsage({
        provider: 'groq-scoring',
        kind: 'token',
        amount: estimateTokens(candidate.text + candidate.firstSentence + candidate.lastSentence + content) + 500,
      });
      return {
        dimensions,
        compositeScore: calculateCompositeScore(dimensions),
        reasoning: parsed.reasoning || 'Strong contextual engagement and topic alignment.',
        scoringEngine: 'groq',
      };
    } catch (err: any) {
      if (isGroqModelNotFound(err) || isRateLimitGroqError(err)) throw err;
      console.warn('[Scoring] Groq backup error, falling back to heuristic scoring:', err?.message || err);
      return null;
    }
  }
  return null;
}

/** Maps an SDK error onto a stable reason code. */
function classifyScoringError(err: any): ScoringFallbackReason {
  const status = err?.status ?? err?.error?.code ?? err?.code;
  const text = `${err?.message ?? ''} ${JSON.stringify(err?.error ?? '')}`;
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(text)) return 'quota_exceeded';
  return 'api_error';
}

/** Aggregates per-clip engines into one report for the API response. */
export function buildScoringReport(scores: Iterable<CandidateScore>): ScoringReport {
  const list = [...scores];
  let geminiScored = 0;
  let groqScored = 0;
  let heuristicScored = 0;
  let fallbackReason: ScoringFallbackReason | undefined;

  for (const s of list) {
    if (s.scoringEngine === 'gemini') geminiScored++;
    else if (s.scoringEngine === 'groq') groqScored++;
    else {
      heuristicScored++;
      fallbackReason = fallbackReason ?? s.fallbackReason;
    }
  }

  const degraded = heuristicScored > 0;
  const aiEngines = new Set(
    list.map((s) => s.scoringEngine).filter((e) => e !== 'heuristic')
  );
  const engine: ScoringReport['engine'] = degraded
    ? aiEngines.size > 0
      ? 'mixed'
      : 'heuristic'
    : aiEngines.size === 1
      ? ([...aiEngines][0] as ScoringEngine)
      : 'mixed';

  const MESSAGES: Record<ScoringFallbackReason, string> = {
    quota_exceeded:
      'Gemini daily quota exhausted (Groq backup also unavailable) — clips were ranked by the offline heuristic, not the AI model. Quota resets at midnight Pacific.',
    no_api_key:
      'No Gemini API key configured — clips were ranked by the offline heuristic, not the AI model.',
    api_error:
      'Gemini API call failed — clips were ranked by the offline heuristic, not the AI model.',
    empty_response:
      'Gemini returned an empty response — clips were ranked by the offline heuristic, not the AI model.',
  };

  return {
    engine,
    degraded,
    geminiScored,
    groqScored,
    heuristicScored,
    fallbackReason,
    message: degraded && fallbackReason ? MESSAGES[fallbackReason] : undefined,
  };
}

async function scoreMultiWithGemini(
  candidates: CandidateWindow[],
  contextLanguage: string,
  circuit: BatchCircuitState
): Promise<Map<string, CandidateScore>> {
  const out = new Map<string, CandidateScore>();
  const apiKey = getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY');
  if (!apiKey || circuit.geminiDisabled || candidates.length === 0) return out;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const prompt = buildMultiCandidatePrompt(candidates, contextLanguage);
  const expectedIds = new Set(candidates.map((c) => c.id));
  const models = getGeminiModels();

  for (const model of models) {
    if (circuit.geminiDisabled || circuit.geminiDisabledModels.has(model)) continue;
    let lastErr: any = null;
    for (let attempt = 0; attempt <= GEMINI_TRANSIENT_RETRIES; attempt++) {
      try {
        const interaction = await ai.interactions.create(
          {
            model,
            input: prompt,
            system_instruction: SCORING_SYSTEM_INSTRUCTION,
            store: false,
            generation_config: {
              thinking_level: 'minimal',
            },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  scores: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        hookStrength: { type: 'number' },
                        standaloneCoherence: { type: 'number' },
                        emotionalPayoff: { type: 'number' },
                        topicTrendAlignment: { type: 'number' },
                        reasoning: { type: 'string' },
                      },
                      required: [
                        'id',
                        'hookStrength',
                        'standaloneCoherence',
                        'emotionalPayoff',
                        'topicTrendAlignment',
                        'reasoning',
                      ],
                    },
                  },
                },
                required: ['scores'],
              },
            },
          },
          { maxRetries: 0, timeout: GEMINI_BATCH_TIMEOUT_MS }
        );

        const responseText = interaction.output_text?.trim() || '';
        const parsed = parseMultiCandidateJson(responseText, expectedIds, 'gemini');
        if (parsed.size > 0) {
          recordGeminiSuccess(circuit, model);
          await recordApiUsage({ provider: 'gemini', kind: 'request', amount: 1 });
          return parsed;
        }
        circuit.geminiReason = 'empty_response';
        lastErr = null;
        break;
      } catch (err: any) {
        lastErr = err;
        const reason = classifyScoringError(err);
        circuit.geminiReason = circuit.geminiReason ?? reason;
        const canRetry = attempt < GEMINI_TRANSIENT_RETRIES && isTransientGeminiError(err);
        if (canRetry) {
          const waitMs = parseRetryDelayMs(
            formatApiError(err),
            GEMINI_TRANSIENT_BASE_DELAY_MS + Math.floor(Math.random() * 500),
            5_500
          );
          if (Number.isFinite(waitMs)) {
            console.warn(
              `Gemini batch scoring transient failure (${model}), retrying in ${waitMs}ms: ${formatApiError(err)}`
            );
            await sleep(waitMs);
            continue;
          }
        }
        break;
      }
    }

    if (lastErr) {
      const reason = classifyScoringError(lastErr);
      console.warn(
        `Gemini batch scoring failed (${reason}) using model "${model}": ${formatApiError(lastErr)}`
      );
      recordGeminiFailure(circuit, model, models, lastErr, reason);
      if (circuit.geminiDisabled) break;
    }
  }
  return out;
}

async function scoreGroqSubBatch(
  subBatch: CandidateWindow[],
  contextLanguage: string,
  apiKey: string,
  circuit: BatchCircuitState
): Promise<Map<string, CandidateScore>> {
  const out = new Map<string, CandidateScore>();
  if (subBatch.length === 0 || circuit.groqDisabled) return out;

  const prompt = buildMultiCandidatePrompt(subBatch, contextLanguage, GROQ_CANDIDATE_TEXT_LIMIT);
  const expectedIds = new Set(subBatch.map((c) => c.id));
  const models = getGroqModels();

  for (const model of models) {
    if (circuit.groqDisabled || circuit.groqDisabledModels.has(model)) continue;
    let useJsonMode = true;
    let retriedRateLimit = false;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const body: Record<string, any> = {
          model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: SCORING_SYSTEM_INSTRUCTION },
            { role: 'user', content: prompt },
          ],
        };
        if (useJsonMode) body.response_format = { type: 'json_object' };

        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(GROQ_BATCH_TIMEOUT_MS),
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          // If Groq rejects strict json_object validation, retry once without response_format.
          if (useJsonMode && isGroqJsonValidationError(res.status, errText)) {
            useJsonMode = false;
            console.warn(
              `[Scoring] Groq model "${model}" returned json_validate_failed — retrying without response_format.`
            );
            continue;
          }

          const err: any = new Error(`Groq batch failed (${res.status}): ${errText.slice(0, 220)}`);
          err.status = res.status;
          console.warn(`[Scoring] ${err.message}`);

          if (isAuthGroqError(err)) {
            circuit.groqDisabled = true;
            return out;
          }
          if (isGroqModelNotFound(err)) {
            circuit.groqDisabledModels.add(model);
            if (models.every((m) => circuit.groqDisabledModels.has(m))) {
              circuit.groqDisabled = true;
            }
            break; // try next model
          }
          if (isRateLimitGroqError(err)) {
            if (!retriedRateLimit) {
              const retryAfterHeader = res.headers.get('retry-after');
              const hintText = retryAfterHeader ? `retry after ${retryAfterHeader}s` : errText;
              const waitMs = parseRetryDelayMs(hintText, 3_000, GROQ_MAX_RATE_LIMIT_WAIT_MS);
              if (Number.isFinite(waitMs)) {
                retriedRateLimit = true;
                console.warn(`[Scoring] Groq TPM limit on "${model}" — waiting ${waitMs}ms before retry.`);
                await sleep(waitMs);
                continue;
              }
            }
            recordGroqTransientFailure(circuit, model, models);
            break; // try next Groq model
          }
          // Non-rate-limit 4xx/5xx on this model — move to the next Groq model instead of aborting.
          recordGroqTransientFailure(circuit, model, models);
          break;
        }

        const data: any = await res.json();
        const content: string = data?.choices?.[0]?.message?.content?.trim() || '';
        const parsed = parseMultiCandidateJson(content, expectedIds, 'groq');
        if (parsed.size > 0) {
          recordGroqSuccess(circuit, model);
          await recordApiUsage({
            provider: 'groq-scoring',
            kind: 'token',
            amount: estimateTokens(prompt + content),
          });
          return parsed;
        }
        // Empty or unparseable output — retry without strict json_object if we haven't yet.
        if (useJsonMode) {
          useJsonMode = false;
          continue;
        }
        break;
      } catch (err: any) {
        console.warn(`[Scoring] Groq batch model "${model}" error:`, formatApiError(err));
        if (isGroqModelNotFound(err)) {
          circuit.groqDisabledModels.add(model);
          if (models.every((m) => circuit.groqDisabledModels.has(m))) {
            circuit.groqDisabled = true;
          }
          break;
        }
        if (isRateLimitGroqError(err)) {
          recordGroqTransientFailure(circuit, model, models);
          break;
        }
        break;
      }
    }
  }
  return out;
}

async function scoreMultiWithGroq(
  candidates: CandidateWindow[],
  contextLanguage: string,
  circuit: BatchCircuitState
): Promise<Map<string, CandidateScore>> {
  const out = new Map<string, CandidateScore>();
  const apiKey = getRealEnv('GROQ_API_KEY');
  if (!apiKey || circuit.groqDisabled || candidates.length === 0) return out;

  // Split into compact sub-batches of up to 3 candidates with brief pacing to respect 8,000 TPM limits.
  const subBatches = chunkCandidates(candidates, GROQ_MAX_BATCH_SIZE);
  for (let i = 0; i < subBatches.length; i++) {
    if (circuit.groqDisabled) break;
    if (i > 0) await sleep(GROQ_INTER_SUBBATCH_DELAY_MS);
    const subMap = await scoreGroqSubBatch(subBatches[i], contextLanguage, apiKey, circuit);
    for (const [id, score] of subMap) out.set(id, score);
  }
  return out;
}

/**
 * Score multiple candidate windows efficiently in a single structured batch
 * request (Gemini first → Groq backup → per-candidate fallback for any missed
 * IDs → offline heuristic). Returns updated circuit hints so subsequent Inngest
 * batch steps skip timed-out or rate-limited models immediately.
 */
export async function scoreCandidatesBatchWithHints(
  candidates: CandidateWindow[],
  contextLanguage: string = 'hinglish',
  hints?: ScoringCircuitHints
): Promise<{ scoreMap: Map<string, CandidateScore>; hints: ScoringCircuitHints }> {
  const scoreMap = new Map<string, CandidateScore>();
  if (candidates.length === 0) {
    return { scoreMap, hints: serializeCircuitHints(createCircuitState(hints)) };
  }

  const circuit = createCircuitState(hints);

  // 1) Try scoring the whole batch in ONE Gemini call.
  const geminiMap = await scoreMultiWithGemini(candidates, contextLanguage, circuit);
  for (const [id, score] of geminiMap) scoreMap.set(id, score);

  // 2) Score any remaining candidates in ONE Groq call.
  let missing = candidates.filter((c) => !scoreMap.has(c.id));
  if (missing.length > 0 && !circuit.groqDisabled) {
    const groqMap = await scoreMultiWithGroq(missing, contextLanguage, circuit);
    for (const [id, score] of groqMap) scoreMap.set(id, score);
  }

  // 3) Only if a few IDs were omitted by a partial JSON response (and at least
  //    one AI model is still healthy), run targeted per-candidate calls.
  missing = candidates.filter((c) => !scoreMap.has(c.id));
  const hasHealthyAi = !circuit.geminiDisabled || !circuit.groqDisabled;
  if (missing.length > 0 && missing.length < candidates.length && hasHealthyAi) {
    const chunkSize = 2;
    for (let i = 0; i < missing.length; i += chunkSize) {
      const chunk = missing.slice(i, i + chunkSize);
      const results = await Promise.all(
        chunk.map(async (c) => ({
          id: c.id,
          score: await scoreCandidateWithGemini(c, contextLanguage, circuit),
        }))
      );
      results.forEach(({ id, score }) => scoreMap.set(id, score));
    }
  }

  // 4) Guarantee every candidate has a score (explicitly tagged heuristic fallback).
  const fallbackReason: ScoringFallbackReason =
    circuit.geminiReason ||
    (getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY') ? 'api_error' : 'no_api_key');
  for (const c of candidates) {
    if (!scoreMap.has(c.id)) {
      scoreMap.set(c.id, { ...calculateHeuristicScore(c), fallbackReason });
    }
  }

  return { scoreMap, hints: serializeCircuitHints(circuit) };
}

/**
 * Score multiple candidate windows (backwards-compatible wrapper).
 */
export async function scoreCandidatesBatch(
  candidates: CandidateWindow[],
  contextLanguage: string = 'hinglish'
): Promise<Map<string, CandidateScore>> {
  const { scoreMap } = await scoreCandidatesBatchWithHints(candidates, contextLanguage);
  return scoreMap;
}

function clampScore(val: any): number {
  const num = typeof val === 'number' ? val : parseFloat(val) || 5;
  return Number(Math.max(0, Math.min(10, num)).toFixed(1));
}

export function calculateCompositeScore(d: ScoreDimensions): number {
  // Weighted virality formula:
  // Hook 35%, Coherence 25%, Emotion 20%, Trend 20% -> scaled to 0-100
  const raw = d.hookStrength * 3.5 + d.standaloneCoherence * 2.5 + d.emotionalPayoff * 2.0 + d.topicTrendAlignment * 2.0;
  return Math.round(Math.min(100, Math.max(0, raw)));
}

/**
 * High-fidelity heuristic scoring engine based on linguistic patterns,
 * question markers, numbers, emotional keywords, and speech pace.
 *
 * Exported so the background job pipeline can pre-filter the hundreds of
 * candidates a multi-hour video produces down to a Gemini-scorable set.
 */
export function calculateHeuristicScore(candidate: CandidateWindow): CandidateScore {
  const text = candidate.text.toLowerCase();
  const first = candidate.firstSentence.toLowerCase();
  const last = candidate.lastSentence.toLowerCase();

  // Hook indicators: contrarian words, questions, numbers, strong assertions
  let hook = 6.5;
  if (/(\?|kyun|why|how|kaise|kya|what|problem|truth|secret|fail|mistake|burnout)/i.test(first)) hook += 2.0;
  if (/(\d+|ninety|percent|crore|lakh|million|zero|ten)/i.test(first)) hook += 1.2;
  if (/^(agar|if|when|jab|actually|reality)/i.test(first.trim())) hook += 0.8;

  // Coherence indicators: has clear sentences, reasonable length (clips run
  // 15-90s; 18-60s is the sweet spot for vertical, longer is fine when the
  // thought needs the room)
  let coherence = 7.0;
  if (candidate.duration >= 18 && candidate.duration <= 60) coherence += 1.5;
  else if (candidate.duration > 60 && candidate.duration <= 90) coherence += 0.5;
  if (candidate.snappedToBoundary) coherence += 1.0;
  if (/^(and|so|but|aur|phir)\s+/i.test(candidate.text.trim())) coherence -= 1.0;

  // Emotional payoff indicators: actionable closure, summary words
  let emotion = 6.5;
  if (/(isliye|conclusion|lesson|saved|growth|trust|game|win|reality|ticking|cash-flow)/i.test(last)) emotion += 2.2;
  if (/(!|important|flywheel|shift)/i.test(last)) emotion += 1.0;

  // Topic trend alignment: startup, creator, monetization, mental health
  let trend = 7.0;
  if (/(creator|content|burnout|algorithm|metrics|customer|startup|funding|product|revenue)/i.test(text)) trend += 2.2;
  if (/(viral|short|reels|flywheel|scale)/i.test(text)) trend += 0.8;

  const dimensions: ScoreDimensions = {
    hookStrength: clampScore(hook),
    standaloneCoherence: clampScore(coherence),
    emotionalPayoff: clampScore(emotion),
    topicTrendAlignment: clampScore(trend),
  };

  const compositeScore = calculateCompositeScore(dimensions);

  let reasoning = 'Strong semantic coherence and clear subject focus.';
  if (dimensions.hookStrength >= 8.5 && dimensions.emotionalPayoff >= 8.0) {
    reasoning = 'Contrarian opening statement paired with a clear, actionable payoff punchline.';
  } else if (dimensions.topicTrendAlignment >= 9.0) {
    reasoning = 'High resonance with current creator economy challenges and founder psychology.';
  } else if (dimensions.standaloneCoherence >= 9.0) {
    reasoning = 'Self-contained thought that delivers complete context within vertical video bounds.';
  }

  return {
    dimensions,
    compositeScore,
    reasoning,
    scoringEngine: 'heuristic',
  };
}
