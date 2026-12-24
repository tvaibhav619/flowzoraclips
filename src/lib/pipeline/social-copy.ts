import { GoogleGenAI } from '@google/genai';
import { ScriptPreference } from './types';
import { getRealEnv } from '@/lib/config/env';

export interface SocialCopyRequest {
  clipId: string;
  transcriptSnippet: string;
  hookStrength?: number;
  reasoning?: string;
  scriptPreference?: ScriptPreference;
  durationSec?: number;
  fillerCount?: number;
}

export interface SocialCopyResult {
  clipId: string;
  title: string;
  hook: string;
  hookVariants: string[];
  coachTips: string[];
  caption: string;
  hashtags: string[];
  pinnedComment: string;
  scriptPreference: ScriptPreference;
  platformRecommendations: {
    instagramReels: string;
    youtubeShorts: string;
    tiktok: string;
    linkedInPost: string;
    xPost: string;
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY');
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const DEFAULT_GEMINI_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];

const socialCopyJsonSchema = {
  type: 'object' as const,
  properties: {
    title: {
      type: 'string' as const,
      description: 'Ultra-catchy, high-CTR headline (under 60 chars).',
    },
    hook: {
      type: 'string' as const,
      description: 'Opening 1-2 sentence hook designed to stop the scroll in the first 3 seconds.',
    },
    hookVariants: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: 'Exactly 3 distinct A/B opening hook rewrites (contrarian, curiosity loop, direct value).',
    },
    coachTips: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: '2 to 3 concise, actionable editing/pacing tips to raise retention on this specific clip.',
    },
    caption: {
      type: 'string' as const,
      description: 'Engaging 3-4 sentence video context explaining key takeaway with call to action.',
    },
    hashtags: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: '5 to 8 high-relevance hashtags tailored for Indian & Hinglish creator audiences when applicable.',
    },
    pinnedComment: {
      type: 'string' as const,
      description: 'Thought-provoking question to spark audience debate and comments.',
    },
  },
  required: ['title', 'hook', 'hookVariants', 'coachTips', 'caption', 'hashtags', 'pinnedComment'],
};

/**
 * Generates AI Clip Coach tips, A/B hook rewrites, and platform-ready social copy
 * across English, Romanized Hinglish, and Hindi Devanagari.
 */
export async function generateSocialCopy(req: SocialCopyRequest): Promise<SocialCopyResult> {
  const scriptPref = req.scriptPreference || 'romanized';
  const ai = getGeminiClient();

  if (ai) {
    try {
      const scriptDirective =
        scriptPref === 'devanagari'
          ? 'Write title, hook, hookVariants, coachTips, caption, and pinnedComment in natural, engaging Hindi using Devanagari script (देवनागरी).'
          : scriptPref === 'english'
          ? 'Write title, hook, hookVariants, coachTips, caption, and pinnedComment in crisp, punchy, high-converting English.'
          : 'Write title, hook, hookVariants, coachTips, caption, and pinnedComment in natural conversational Romanized Hindi (Hinglish: Hindi written in Latin script with natural English keywords, like Indian podcast creators speak).';

      const durationNote = req.durationSec ? `Clip duration: ${Math.round(req.durationSec)}s.` : '';
      const fillerNote =
        typeof req.fillerCount === 'number' && req.fillerCount > 0
          ? `Detected filler words in clip: ${req.fillerCount}.`
          : '';

      const prompt = `You are a sharp short-form video editor and growth strategist for top Indian podcasters, founders, and creators.
Review this extracted clip and return an actionable AI Coach critique plus viral social copy.

[CLIP TRANSCRIPT]:
"${req.transcriptSnippet}"

[CURATOR REASONING]:
"${req.reasoning || 'Strong standalone insight and emotional payoff'}"
${durationNote} ${fillerNote}

[LANGUAGE / SCRIPT INSTRUCTION]:
${scriptDirective}

Return a clean JSON object matching the schema.`;

      const configuredModel = getRealEnv('GEMINI_MODEL');
      const models = configuredModel
        ? [configuredModel, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== configuredModel)]
        : DEFAULT_GEMINI_MODELS;

      let parsed: any = null;
      let lastErr: any = null;
      for (const model of models) {
        try {
          const interaction = await ai.interactions.create(
            {
              model,
              input: prompt,
              store: false,
              generation_config: {
                thinking_level: 'minimal',
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: socialCopyJsonSchema,
              },
            },
            { maxRetries: 0, timeout: 15_000 }
          );
          const text = interaction.output_text?.trim();
          if (text) {
            parsed = JSON.parse(text);
            break;
          }
        } catch (err) {
          lastErr = err;
          console.warn(`[Gemini Social Copy] Model "${model}" failed, trying next:`, err);
        }
      }

      if (!parsed) throw lastErr || new Error('Empty response from Gemini social copy generator');

      const tags = Array.isArray(parsed.hashtags) ? parsed.hashtags : [];
      const hookVariants = Array.isArray(parsed.hookVariants) && parsed.hookVariants.length > 0
        ? parsed.hookVariants.slice(0, 3)
        : [parsed.hook];
      const coachTips = Array.isArray(parsed.coachTips) && parsed.coachTips.length > 0
        ? parsed.coachTips.slice(0, 3)
        : buildDefaultCoachTips(req, scriptPref);

      const xBody = `${parsed.hook}\n\n${parsed.title}\n\n${tags.slice(0, 3).join(' ')}`;

      return {
        clipId: req.clipId,
        title: parsed.title,
        hook: parsed.hook,
        hookVariants,
        coachTips,
        caption: parsed.caption,
        hashtags: tags,
        pinnedComment: parsed.pinnedComment,
        scriptPreference: scriptPref,
        platformRecommendations: {
          youtubeShorts: `${parsed.title}\n\n${parsed.hook}\n\n${tags.join(' ')}`,
          instagramReels: `${parsed.hook}\n\n${parsed.caption}\n.\n.\n${tags.join(' ')}`,
          tiktok: `${parsed.hook}\n\n${tags.slice(0, 5).join(' ')}`,
          linkedInPost: `Key takeaway:\n\n${parsed.caption}\n\n${parsed.pinnedComment}\n\n${tags.slice(0, 4).join(' ')}`,
          xPost: xBody.slice(0, 280),
        },
      };
    } catch (err) {
      console.warn('[Gemini Social Copy] API generation failed, using rule-based generator:', err);
    }
  }

  return generateRuleBasedCopy(req);
}

function buildDefaultCoachTips(req: SocialCopyRequest, scriptPref: ScriptPreference): string[] {
  const isDev = scriptPref === 'devanagari';
  const tips: string[] = [];
  if (typeof req.durationSec === 'number' && req.durationSec > 55) {
    tips.push(
      isDev
        ? 'क्लिप 55 सेकंड से लंबी है — पहले 2-3 सेकंड ट्रिम करें या "Remove pauses" चालू करके पेसिंग तेज़ करें।'
        : 'This clip runs over 55s — enable Remove pauses or trim the opening 2s to sharpen Shorts retention.'
    );
  } else {
    tips.push(
      isDev
        ? 'पहली फ्रेम पर 3-4 शब्दों का छोटा हुक टाइटल बैनर लगाएं ताकि साउंड-ऑफ दर्शक रुकें।'
        : 'Add a 3–4 word Hook Title banner for the opening 4 seconds to stop muted-scroll viewers.'
    );
  }
  if (typeof req.fillerCount === 'number' && req.fillerCount >= 3) {
    tips.push(
      isDev
        ? `${req.fillerCount} फिलर शब्द मिले हैं — "Skip fillers" टॉगल चालू करने से बोलचाल ज़्यादा क्रिस्प लगेगी।`
        : `${req.fillerCount} filler words were flagged — toggle Skip fillers in Edits to tighten delivery.`
    );
  } else {
    tips.push(
      isDev
        ? 'हर 5-6 सेकंड पर हल्का Punch-in ज़ूम इस्तेमाल करें ताकि सिंगल-कैमरा फ्रेम में गति बनी रहे।'
        : 'Enable Punch-in zoom so single-camera framing shifts energy every ~5.5 seconds.'
    );
  }
  return tips;
}

function generateRuleBasedCopy(req: SocialCopyRequest): SocialCopyResult {
  const scriptPref = req.scriptPreference || 'romanized';
  const isDevanagari = scriptPref === 'devanagari';
  const cleaned = (req.transcriptSnippet || '').replace(/\s+/g, ' ').trim();
  const sentences = cleaned.split(/(?<=[.?!।॥])\s+/).filter(Boolean);
  const firstSentence = sentences[0] || cleaned || 'Key insight from this episode';
  const title =
    firstSentence.length > 56
      ? `${firstSentence.slice(0, 53).replace(/\s+\S*$/, '')}…`
      : firstSentence;

  const hook =
    req.reasoning && req.reasoning.trim()
      ? `${firstSentence} — ${req.reasoning.trim()}`
      : firstSentence;
  const hookVariants = isDevanagari
    ? [
        `ज़्यादातर लोग यह बात नज़रअंदाज़ करते हैं: ${title}`,
        `असली सच्चाई सुनिए — ${firstSentence}`,
        `अगर आप यह गलती कर रहे हैं, तो 30 सेकंड इसे देखें।`,
      ]
    : scriptPref === 'romanized'
    ? [
        `Zyada log yeh mistake repeat karte hain: ${title}`,
        `Asli sach suno — ${firstSentence}`,
        `Agar aap start kar rahe ho, yeh 30 seconds zaroor dekho.`,
      ]
    : [
        `Most creators miss this: ${title}`,
        `Here is the unfiltered takeaway — ${firstSentence}`,
        `Before you spend another week guessing, watch this clip.`,
      ];

  const caption = cleaned
    ? `${cleaned}${isDevanagari ? ' — अपनी राय कमेंट्स में बताएं!' : ' — What is your take? Drop your thoughts in the comments.'}`
    : isDevanagari
      ? 'इस क्लिप का पूरा संदेश देखें और अपनी राय कमेंट्स में बताएं!'
      : 'Watch the full clip and share your thoughts in the comments.';
  const hashtags = isDevanagari
    ? ['#HindiPodcast', '#Shorts', '#Reels', '#CreatorClips', '#PodcastHighlights']
    : scriptPref === 'romanized'
    ? ['#HinglishPodcast', '#IndianCreators', '#Shorts', '#Reels', '#PodcastClips']
    : ['#PodcastClip', '#Shorts', '#Reels', '#CreatorEconomy', '#PodcastHighlights'];
  const pinnedComment = isDevanagari
    ? 'इस बात पर आपकी क्या राय है? कमेंट्स में बताएं।'
    : 'Agree or disagree with this takeaway? Share your perspective below.';

  return {
    clipId: req.clipId,
    title,
    hook,
    hookVariants,
    coachTips: buildDefaultCoachTips(req, scriptPref),
    caption,
    hashtags,
    pinnedComment,
    scriptPreference: scriptPref,
    platformRecommendations: {
      youtubeShorts: `${title}\n\n${hook}\n\n${hashtags.join(' ')}`,
      instagramReels: `${hook}\n\n${caption}\n.\n.\n${hashtags.join(' ')}`,
      tiktok: `${hook}\n\n${hashtags.slice(0, 5).join(' ')}`,
      linkedInPost: `Key Takeaway:\n\n${caption}\n\nWhat has your experience been? Let's discuss below.\n\n${hashtags.slice(0, 4).join(' ')}`,
      xPost: `${hook}\n\n${hashtags.slice(0, 3).join(' ')}`.slice(0, 280),
    },
  };
}
