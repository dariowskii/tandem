import { z } from 'zod';

export const ACTIONS = ['comment', 'repost', 'react', 'skip'] as const;
/** Chi è l'autore rispetto all'utente, secondo il modello. */
export const AUDIENCES = ['colleague', 'competitor', 'lead', 'peer', 'other'] as const;
/** Stile della risposta proposta: alimenta il modello di preferenze. */
export const STYLES = ['question', 'insight', 'praise', 'story', 'humor', 'support'] as const;
export type ReplyStyle = (typeof STYLES)[number];
export const REACTIONS = ['like', 'celebrate', 'support', 'love', 'insightful', 'funny'] as const;

export type Action = (typeof ACTIONS)[number];
export type Reaction = (typeof REACTIONS)[number];

/**
 * Schema dell'output del modello. Tutti i campi sono obbligatori (nullable dove
 * opzionali) perché gli output strutturati dei provider lo richiedono.
 */
export const SuggestionSchema = z.object({
  postId: z.string(),
  relevance: z.number(),
  action: z.enum(ACTIONS),
  reaction: z.enum(REACTIONS).nullable(),
  commentDraft: z.string().nullable(),
  repostText: z.string().nullable(),
  reason: z.string(),
  audience: z.enum(AUDIENCES).catch('other').default('other'),
  /** Perché l'autore (o la sua azienda) potrebbe diventare cliente. Solo per i lead. */
  leadSignal: z.string().nullable().catch(null).default(null),
  /** Temi del post (max 4, brevi): alimentano il profilo "Tu". */
  postTopics: z.array(z.string()).catch([]).default([]),
  /** Tono del post: -1 critico/negativo … 1 positivo. */
  postSentiment: z.number().nullable().catch(null).default(null),
  style: z.enum(STYLES).nullable().catch(null).default(null),
});

export const AnalysisSchema = z.object({
  suggestions: z.array(SuggestionSchema),
});

export type Suggestion = z.infer<typeof SuggestionSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;

/** JSON Schema condiviso da tutti i provider. */
export const ANALYSIS_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['suggestions'],
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['postId', 'relevance', 'action', 'reaction', 'commentDraft', 'repostText', 'reason', 'audience', 'leadSignal', 'postTopics', 'postSentiment', 'style'],
        properties: {
          postId: { type: 'string', description: 'The id attribute of the <post> element' },
          relevance: { type: 'integer', description: '0-100 relevance for the profile' },
          action: { type: 'string', enum: [...ACTIONS] },
          reaction: { anyOf: [{ type: 'string', enum: [...REACTIONS] }, { type: 'null' }] },
          commentDraft: { anyOf: [{ type: 'string' }, { type: 'null' }] },
          repostText: { anyOf: [{ type: 'string' }, { type: 'null' }] },
          reason: { type: 'string', description: 'One short sentence explaining the choice' },
          audience: { type: 'string', enum: [...AUDIENCES], description: "Who the author is relative to the user" },
          leadSignal: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
            description: 'For potential clients only: one short sentence on the buying signal; null otherwise',
          },
          postTopics: { type: 'array', items: { type: 'string' }, description: 'Up to 4 short topic labels of the post, in the drafts language' },
          postSentiment: { anyOf: [{ type: 'number' }, { type: 'null' }], description: 'Tone of the post from -1 (critical) to 1 (positive)' },
          style: { anyOf: [{ type: 'string', enum: [...STYLES] }, { type: 'null' }], description: 'Style of the proposed draft; null for react or skip' },
        },
      },
    },
  },
} as const;

/**
 * Valida e normalizza la risposta grezza del modello. Scarta i suggerimenti
 * che non corrispondono a un post del batch e corregge i campi incoerenti.
 */
export function parseAnalysis(raw: unknown, allowedIds: ReadonlySet<string>): Suggestion[] {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const parsed = AnalysisSchema.parse(data);
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const s of parsed.suggestions) {
    if (!allowedIds.has(s.postId) || seen.has(s.postId)) continue;
    seen.add(s.postId);
    const relevance = Math.max(0, Math.min(100, Math.round(s.relevance)));
    out.push({
      ...s,
      relevance,
      reaction: s.action === 'skip' ? null : (s.reaction ?? 'like'),
      commentDraft: s.action === 'comment' ? (s.commentDraft?.trim() || null) : null,
      repostText: s.action === 'repost' ? (s.repostText?.trim() || null) : null,
      leadSignal: s.audience === 'lead' ? (s.leadSignal?.trim() || null) : null,
      postTopics: [...new Set(s.postTopics.map((t) => t.trim()).filter(Boolean))].slice(0, 4),
      postSentiment: s.postSentiment == null ? null : Math.max(-1, Math.min(1, s.postSentiment)),
      style: s.action === 'comment' || s.action === 'repost' ? s.style : null,
    });
  }
  return out;
}

/** Varianti per l'allenamento a swipe: 3 risposte con stili diversi per ogni post. */
export const VariantsSchema = z.object({
  posts: z.array(
    z.object({
      postId: z.string(),
      variants: z.array(z.object({ text: z.string(), style: z.enum(STYLES).nullable().catch(null) })),
    }),
  ),
});

export const VARIANTS_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['posts'],
  properties: {
    posts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['postId', 'variants'],
        properties: {
          postId: { type: 'string' },
          variants: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['text', 'style'],
              properties: {
                text: { type: 'string' },
                style: { anyOf: [{ type: 'string', enum: [...STYLES] }, { type: 'null' }] },
              },
            },
          },
        },
      },
    },
  },
} as const;

export function parseVariants(raw: unknown, allowedIds: ReadonlySet<string>): Map<string, { text: string; style: ReplyStyle | null }[]> {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const out = new Map<string, { text: string; style: ReplyStyle | null }[]>();
  for (const p of VariantsSchema.parse(data).posts) {
    if (!allowedIds.has(p.postId)) continue;
    const seen = new Set<string>();
    const list = p.variants
      .map((v) => ({ text: v.text.trim(), style: v.style }))
      .filter((v) => {
        const key = v.text.toLowerCase().replace(/\s+/g, ' ');
        if (v.text.length <= 2 || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 3);
    if (list.length) out.set(p.postId, list);
  }
  return out;
}

/** Sintesi AI del profilo dell'utente (tab "Tu"). */
const axis = z.number().catch(0.5).transform((n) => Math.max(0, Math.min(1, n)));
export const ProfileSynthesisSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  toneAxes: z.object({ technical: axis, curious: axis, ironic: axis, empathetic: axis, concise: axis }),
  rules: z.array(z.string()).catch([]),
  avoid: z.array(z.string()).catch([]),
});
export type ProfileSynthesis = z.infer<typeof ProfileSynthesisSchema>;

export const PROFILE_SYNTHESIS_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'summary', 'toneAxes', 'rules', 'avoid'],
  properties: {
    headline: { type: 'string' },
    summary: { type: 'string' },
    toneAxes: {
      type: 'object',
      additionalProperties: false,
      required: ['technical', 'curious', 'ironic', 'empathetic', 'concise'],
      properties: {
        technical: { type: 'number' },
        curious: { type: 'number' },
        ironic: { type: 'number' },
        empathetic: { type: 'number' },
        concise: { type: 'number' },
      },
    },
    rules: { type: 'array', items: { type: 'string' } },
    avoid: { type: 'array', items: { type: 'string' } },
  },
} as const;

export function parseProfileSynthesis(raw: unknown): ProfileSynthesis {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const s = ProfileSynthesisSchema.parse(data);
  const clean = (list: string[]) => [...new Set(list.map((r) => r.trim()).filter(Boolean))].slice(0, 5);
  return { ...s, headline: s.headline.trim(), summary: s.summary.trim(), rules: clean(s.rules), avoid: clean(s.avoid) };
}
