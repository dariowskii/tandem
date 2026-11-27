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
import type { Interaction } from './types';
import { t } from '@/lib/i18n';

/** Regole di stile apprese, pronte per il prompt di sistema. */
export async function styleRulesFor(profileId: string): Promise<string[]> {
  return rulesFrom(await getModel(profileId)).map((r) => r.prompt);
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
