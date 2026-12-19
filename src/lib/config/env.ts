/**
 * Shared environment-variable validation helpers.
 *
 * Prevents placeholder values from `.env.example` (e.g. `your_cloudflare_account_id`,
 * `sk-proj-YourOpenAiKeyHere`, `gsk_YourGroqApiKeyHere`) from masquerading as
 * live credentials — which previously caused every provider client (R2, Supabase,
 * Cloudflare Whisper, OpenAI, Groq, Gemini, Inngest) to believe it was configured
 * and fail with DNS/401/routing errors instead of surfacing a clean setup error
 * or using the local fallback.
 */

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^your[_-]/i,
  /\/\/your[_-]/i,
  /your[_-]?(project|account|supabase|r2|cloudflare|bucket|domain|openai|groq|gemini|google|stripe|inngest|api)?[_-]?(api)?[_-]?(key|token|secret|id|url|project)/i,
  /^sk-proj-.*here$/i,
  /^gsk_.*here$/i,
  /^placeholder/i,
  /^changeme/i,
  /^replace[_-]?me/i,
  /^todo/i,
  /^<.*>$/,
  /example\.com/i,
  /xxxx+/i,
  /^\*+$/,
];

export function isRealEnvValue(raw: string | undefined | null): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

export function getRealEnv(name: string): string | undefined {
  const val = process.env[name];
  return isRealEnvValue(val) ? val!.trim() : undefined;
}

export function isRealHttpUrl(raw: string | undefined | null): boolean {
  if (!isRealEnvValue(raw)) return false;
  const trimmed = raw!.trim();
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getMissingPipelineProviders(): string[] {
  const missing: string[] = [];
  const hasCf = Boolean(getRealEnv('CLOUDFLARE_ACCOUNT_ID') && getRealEnv('CLOUDFLARE_API_TOKEN'));
  const hasGroq = Boolean(getRealEnv('GROQ_API_KEY'));
  const hasOpenAi = Boolean(getRealEnv('OPENAI_API_KEY'));
  if (!hasCf && !hasGroq && !hasOpenAi) {
    missing.push('Transcription (CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN, GROQ_API_KEY, or OPENAI_API_KEY)');
  }
  const hasGemini = Boolean(getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY'));
  if (!hasGemini && !hasGroq) {
    missing.push('AI scoring (GEMINI_API_KEY or GROQ_API_KEY)');
  }
  return missing;
}
