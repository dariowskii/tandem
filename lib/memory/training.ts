import { getPost, getSnapshot, listPosts, updatePosts } from '../db';
import { createProvider } from '../providers';
import { buildSystemPrompt, buildVariantsPrompt } from '../providers/prompt';
import { logEvent } from '../queue';
import { VARIANTS_JSON_SCHEMA, parseVariants, type ReplyStyle } from '../schema';
import { getActiveProfile, getProviderConfig, settingsItem } from '../settings';
import { getModel, ratingSampleWeight, rulesFrom, saveModel, update } from './preference';
import { contextOf, listInteractions, putInteraction } from './store';
import { styleFeatures } from './style';
import { ratingKey } from './trainer-queue';
import { editRatio } from '../text';
import type { Interaction } from './types';
import { t } from '@/lib/i18n';

/** Motivi di uno scarto («Perché no?»): ognuno diventa una regola quando si ripete. */
export const REJECT_REASONS = ['long', 'short', 'formal', 'generic', 'offTopic', 'enthusiastic', 'salesy', 'notMe'] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

const REASON_PROMPTS: Record<RejectReason, string> = {
  long: 'Keep replies shorter and tighter.',
  short: 'Replies can be a bit fuller: avoid one-liners.',
  formal: 'Use a natural, conversational tone: less formal.',
  generic: 'Avoid generic remarks: always reference a specific detail of the post.',
  offTopic: "Stay strictly on the post's topic.",
  enthusiastic: 'Tone down enthusiasm: no hype, no exclamation marks.',
  salesy: 'Never sound promotional or pitch products or services.',
  notMe: "Match the user's own voice in their past replies more closely.",
};

/** Caratteristiche del modello di preferenze che un motivo conferma (un «no» mirato). */
const REASON_FEATURES: Partial<Record<RejectReason, Record<string, number>>> = {
  long: { len_long: 1 },
  short: { len_short: 1 },
  enthusiastic: { exclamation: 1 },
  generic: { style_praise: 1 },
};

/** Motivi ricorrenti tra le ultime valutazioni (almeno 2 volte) → istruzioni per il prompt, dal più frequente. */
export function reasonRules(ratings: Pick<Interaction, 'rating' | 'updatedAt' | 'at'>[], recent = 60, min = 2): { reason: RejectReason; count: number; prompt: string }[] {
  const counts = new Map<RejectReason, number>();
  for (const r of [...ratings].sort((a, b) => (b.updatedAt ?? b.at) - (a.updatedAt ?? a.at)).slice(0, recent)) {
    for (const reason of r.rating?.reasons ?? []) if ((REJECT_REASONS as readonly string[]).includes(reason)) counts.set(reason as RejectReason, (counts.get(reason as RejectReason) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => ({ reason, count, prompt: REASON_PROMPTS[reason] }));
}

/** Regole di stile apprese (modello di preferenze e motivi degli scarti), pronte per il prompt di sistema. */
export async function styleRulesFor(profileId: string): Promise<string[]> {
  const fromModel = rulesFrom(await getModel(profileId)).map((r) => r.prompt);
  const fromReasons = reasonRules(await listInteractions(profileId, ['rating'])).map((r) => r.prompt);
  return [...new Set([...fromReasons, ...fromModel])].slice(0, 8);
}

/** «Perché no?»: salva i motivi di uno scarto e li fa pesare sul modello di preferenze. */
export async function setRejectReasons(params: { urn: string; text: string; reasons: string[] }): Promise<void> {
  const profile = await getActiveProfile();
  const reasons = params.reasons.filter((r): r is RejectReason => (REJECT_REASONS as readonly string[]).includes(r));
  const find = async () => (await listInteractions(profile.id, ['rating'])).find((i) => ratingKey(i.urn, i.text ?? '') === ratingKey(params.urn, params.text));
  // Il motivo può arrivare prima che la valutazione sia salvata: un secondo tentativo poco dopo.
  const rating = (await find()) ?? (await new Promise((r) => setTimeout(r, 800)).then(find));
  if (!rating || rating.rating?.liked) return;
  const added = reasons.filter((r) => !rating.rating?.reasons?.includes(r));
  await putInteraction({ ...rating, rating: { ...rating.rating!, reasons }, updatedAt: Date.now() });
  let model = await getModel(profile.id);
  for (const r of added) {
    const f = REASON_FEATURES[r];
    // Un motivo esplicito vale più di un semplice «no».
    if (f) model = update(model, f, false, 1.5);
  }
  if (added.length) await saveModel(profile.id, model);
}

/**
 * Genera varianti per l'allenamento: una sola richiesta per fino a `limit` post
 * già analizzati (con una proposta), 3 risposte con stili diversi per post.
 */
export async function generateVariants(limit = 10): Promise<number> {
  const records = (await listPosts())
    .filter((r) => r.state === 'analyzed' && r.suggestion && r.suggestion.action !== 'skip' && !r.variants?.length)
    .slice(0, limit);
  if (!records.length) return 0;
  const profile = await getActiveProfile();
  const settings = await settingsItem.getValue();
  const provider = createProvider(settings.activeProvider, await getProviderConfig(settings.activeProvider));
  const snapshot = await getSnapshot(profile.id);
  const portrait = snapshot ? { summary: snapshot.data.summary, rules: snapshot.data.rules, avoid: snapshot.data.avoid } : undefined;
  const withRules = { ...profile, styleRules: await styleRulesFor(profile.id), portrait };
  const { text, idToUrn } = buildVariantsPrompt(
    records.map((r) => r.post),
    withRules,
  );
  await logEvent('batch', t('diagnostics.training.variantsBatch', { count: records.length }));
  const { data } = await provider.generateJson({
    system: buildSystemPrompt(withRules),
    user: text,
    schema: VARIANTS_JSON_SCHEMA as unknown as Record<string, unknown>,
    name: 'variants',
  });
  const parsed = parseVariants(data, new Set(idToUrn.keys()));
  const byUrn = new Map([...parsed].map(([id, v]) => [idToUrn.get(id)!, v]));
  await updatePosts([...byUrn.keys()], (rec) => ({ variants: byUrn.get(rec.urn) }));
  await logEvent('ok', t('diagnostics.training.variantsDone', { count: byUrn.size }));
  return byUrn.size;
}

export { ratingKey };

/**
 * Valutazione dall'allenamento a swipe: registra l'interazione (esempio
 * positivo pesato per stelle, o negativo) e aggiorna il modello di preferenze.
 */
export async function rateReply(params: { urn: string; text: string; style?: ReplyStyle | string | null; liked: boolean; stars?: 1 | 2 | 3 | 4 | 5; variant?: boolean }): Promise<Interaction | null> {
  const rec = await getPost(params.urn);
  if (!rec) return null;
  const profile = await getActiveProfile();
  const context = contextOf(rec, profile);
  const action = rec.suggestion?.action === 'repost' ? 'repost' : 'comment';
  const now = Date.now();
  const previous = (await listInteractions(profile.id, ['rating'])).find((i) => ratingKey(i.urn, i.text ?? '') === ratingKey(params.urn, params.text));
  const interaction: Interaction = {
    id: previous?.id ?? crypto.randomUUID(),
    urn: params.urn,
    profileId: profile.id,
    type: 'rating',
    at: previous?.at ?? now,
    updatedAt: now,
    usedCount: 0,
    context,
    text: params.text,
    origin: 'ai_used',
    aiDraft: params.text,
    rating: { liked: params.liked, stars: params.liked ? params.stars : undefined },
    style: params.style ?? undefined,
    action,
    variant: params.variant || undefined,
  };
  await putInteraction(interaction);
  const features = styleFeatures(params.text, { style: params.style, relation: context.relation, action });
  const model = update(await getModel(profile.id), features, params.liked, ratingSampleWeight(params.liked, params.stars));
  await saveModel(profile.id, model);
  return interaction;
}

/**
 * «Correggila tu»: l'utente riscrive la proposta. La sua versione diventa un
 * esempio forte (5 stelle, origine ritoccata o scritta a mano, con la bozza AI
 * di partenza), l'originale conta come un «no»: il modello impara la differenza.
 */
export async function correctReply(params: { urn: string; original: string; text: string; style?: ReplyStyle | string | null; variant?: boolean }): Promise<Interaction | null> {
  const text = params.text.trim();
  if (!text || text === params.original.trim()) return rateReply({ urn: params.urn, text: params.original, style: params.style, liked: true, stars: 5, variant: params.variant });
  await rateReply({ urn: params.urn, text: params.original, style: params.style, liked: false, variant: params.variant });
  const rec = await getPost(params.urn);
  if (!rec) return null;
  const profile = await getActiveProfile();
  const context = contextOf(rec, profile);
  const action = rec.suggestion?.action === 'repost' ? 'repost' : 'comment';
  const ratio = editRatio(params.original, text);
  const now = Date.now();
  const interaction: Interaction = {
    id: crypto.randomUUID(),
    urn: params.urn,
    profileId: profile.id,
    type: 'rating',
    at: now,
    updatedAt: now,
    usedCount: 0,
    context,
    text,
    origin: ratio > 0.6 ? 'handwritten' : 'ai_edited',
    editRatio: ratio,
    aiDraft: params.original,
    rating: { liked: true, stars: 5 },
    action,
  };
  await putInteraction(interaction);
  const model = update(await getModel(profile.id), styleFeatures(text, { relation: context.relation, action }), true, ratingSampleWeight(true, 5) * 1.3);
  await saveModel(profile.id, model);
  return interaction;
}

/**
 * Confronto A/B: tra due risposte allo stesso post l'utente sceglie quella
 * che scriverebbe. La scelta vale come un «sì» con 4 stelle, l'altra come un «no».
 */
export async function compareReplies(params: { urn: string; winner: { text: string; style?: string | null; variant?: boolean }; loser: { text: string; style?: string | null; variant?: boolean } }): Promise<void> {
  await rateReply({ urn: params.urn, text: params.winner.text, style: params.winner.style, liked: true, stars: 4, variant: params.winner.variant });
  await rateReply({ urn: params.urn, text: params.loser.text, style: params.loser.style, liked: false, variant: params.loser.variant });
}
