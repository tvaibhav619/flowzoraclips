import { GoogleGenAI, Type, Schema } from '@google/genai';
import { ScriptPreference } from './types';
import { getRealEnv } from '@/lib/config/env';

export interface SocialCopyRequest {
  clipId: string;
  transcriptSnippet: string;
  hookStrength?: number;
  reasoning?: string;
  scriptPreference?: ScriptPreference;
  durationSec?: number;
}

export interface SocialCopyResult {
  clipId: string;
  title: string;
  hook: string;
  caption: string;
  hashtags: string[];
  pinnedComment: string;
  scriptPreference: ScriptPreference;
  platformRecommendations: {
    instagramReels: string;
    youtubeShorts: string;
    linkedInPost: string;
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getRealEnv('GEMINI_API_KEY') || getRealEnv('GOOGLE_API_KEY');
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

const socialCopyJsonSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Ultra-catchy, high-CTR headline with 1-2 relevant emojis (under 60 chars).',
    },
    hook: {
      type: Type.STRING,
      description: 'Opening 1-2 sentence hook designed to stop the scroll in first 3 seconds.',
    },
    caption: {
      type: Type.STRING,
      description: 'Engaging 3-4 sentence video context explaining key takeaway with call to action.',
    },
    hashtags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '5 to 8 high-relevance hashtags tailored for Hinglish/Indian creator community.',
    },
    pinnedComment: {
      type: Type.STRING,
      description: 'Thought-provoking question to spark audience debate and comments.',
    },
  },
  required: ['title', 'hook', 'caption', 'hashtags', 'pinnedComment'],
};

/**
 * Generates viral social media copy using Gemini 2.5 Flash.
 * Optimized for Indian creator culture (Hinglish/Hindi).
 */
export async function generateSocialCopy(req: SocialCopyRequest): Promise<SocialCopyResult> {
  const scriptPref = req.scriptPreference || 'romanized';
  const ai = getGeminiClient();

  if (ai) {
    try {
      const scriptDirective =
        scriptPref === 'devanagari'
          ? 'Write the title, hook, and caption in natural, engaging Hindi using Devanagari script (देवनागरी).'
          : scriptPref === 'english'
          ? 'Write the title, hook, and caption in crisp, punchy, high-converting English.'
          : 'Write the title, hook, and caption in natural, conversational Romanized Hindi (Hinglish: Hindi written in Romanized Latin script with English keywords, as popular Indian creators like Tanmay Bhat, Nikhil Kamath, or Ranveer Allahbadia speak).';

      const prompt = `You are an elite short-form social media strategist for top Indian podcasters and creators.
Generate viral titles, captions, and hashtags for the following highlight clip extracted from a long-form podcast.

[CLIP TRANSCRIPT]:
"${req.transcriptSnippet}"

[CURATOR REASONING]:
"${req.reasoning || 'High emotional payoff and contrarian insight'}"

[LANGUAGE / SCRIPT INSTRUCTION]:
${scriptDirective}

Return a clean, high-impact JSON object matching the requested schema.`;

      const model = getRealEnv('GEMINI_MODEL') || 'gemini-2.5-flash';

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: socialCopyJsonSchema,
          temperature: 0.7,
        },
      });

      const parsed = JSON.parse(response.text || '{}');

      return {
        clipId: req.clipId,
        title: parsed.title,
        hook: parsed.hook,
        caption: parsed.caption,
        hashtags: parsed.hashtags,
        pinnedComment: parsed.pinnedComment,
        scriptPreference: scriptPref,
        platformRecommendations: {
          youtubeShorts: `${parsed.title}\n\n${parsed.hook}\n\n${parsed.hashtags.join(' ')}`,
          instagramReels: `${parsed.hook}\n\n${parsed.caption}\n.\n.\n${parsed.hashtags.join(' ')}`,
          linkedInPost: `💡 Key Takeaway on Founder Mindset:\n\n${parsed.caption}\n\n👉 What is your take on this? Let's discuss in the comments.\n\n${parsed.hashtags.slice(0, 4).join(' ')}`,
        },
      };
    } catch (err) {
      console.warn('[Gemini Social Copy] API generation failed, using intelligent rule-based generator:', err);
    }
  }

  // High-quality rule-based fallback generator
  return generateRuleBasedCopy(req);
}

/**
 * Deterministic, high-quality rule-based generator used during development or when Gemini API key is unset.
 */
function generateRuleBasedCopy(req: SocialCopyRequest): SocialCopyResult {
  const scriptPref = req.scriptPreference || 'romanized';
  const isDevanagari = scriptPref === 'devanagari';
  const cleaned = (req.transcriptSnippet || '').replace(/\s+/g, ' ').trim();
  const sentences = cleaned.split(/(?<=[.?!।॥])\s+/).filter(Boolean);
  const firstSentence = sentences[0] || cleaned || 'Key insight from this episode';
  const shortTitle =
    firstSentence.length > 56
      ? `${firstSentence.slice(0, 53).replace(/\s+\S*$/, '')}…`
      : firstSentence;

  const title = shortTitle;
  const hook =
    req.reasoning && req.reasoning.trim()
      ? `${firstSentence} — ${req.reasoning.trim()}`
      : firstSentence;
  const caption = cleaned
    ? `${cleaned}${isDevanagari ? ' — अपनी राय कमेंट्स में बताएं!' : ' — What is your take? Drop your thoughts in the comments.'}`
    : isDevanagari
      ? 'इस क्लिप का पूरा संदेश देखें और अपनी राय कमेंट्स में बताएं!'
      : 'Watch the full clip and share your thoughts in the comments.';
  const hashtags = isDevanagari
    ? ['#HindiPodcast', '#Shorts', '#Reels', '#CreatorClips', '#PodcastHighlights']
    : ['#PodcastClip', '#Shorts', '#Reels', '#CreatorEconomy', '#PodcastHighlights'];
  const pinnedComment = isDevanagari
    ? 'इस बात पर आपकी क्या राय है? कमेंट्स में बताएं।'
    : 'Agree or disagree with this takeaway? Share your perspective below.';

  return {
    clipId: req.clipId,
    title,
    hook,
    caption,
    hashtags,
    pinnedComment,
    scriptPreference: scriptPref,
    platformRecommendations: {
      youtubeShorts: `${title}\n\n${hook}\n\n${hashtags.join(' ')}`,
      instagramReels: `${hook}\n\n${caption}\n.\n.\n${hashtags.join(' ')}`,
      linkedInPost: `Key Takeaway:\n\n${caption}\n\nWhat has your experience been? Let's discuss below.\n\n${hashtags.slice(0, 4).join(' ')}`,
    },
  };
}
