import { storage } from 'wxt/utils/storage';
import { bump, db, type PostRecord } from '../db';
import type { Profile } from '../profiles';
import { classifyAuthor, type Relationship } from '../relationships';
import type { Reaction } from '../schema';
import { editRatio, normalize } from '../text';
import { interactionWeight, originFor } from './score';
import type { Interaction, InteractionType, Origin, PostContext } from './types';

const MAX_TEXT = 5_000;
const MAX_REACTIONS = 20_000;

/** Snapshot del contesto di un post per la memoria. */
export function contextOf(rec: PostRecord, profile: Profile): PostContext {
  const tag = classifyAuthor(rec.post, profile.relations);
  const audience = rec.suggestion?.audience;
  const relation: Relationship = tag?.kind ?? (audience === 'lead' || audience === 'colleague' || audience === 'competitor' ? audience : 'other');
  return {
    author: rec.post.authorName,
    headline: rec.post.authorHeadline,
    relation,
    topics: rec.suggestion?.postTopics ?? [],
    sentiment: rec.suggestion?.postSentiment ?? undefined,
    excerpt: [rec.post.text, rec.post.reshare?.text].filter(Boolean).join(' — ').slice(0, 400),
    reshareOf: rec.post.reshare?.authorName,
  };
}

export async function listInteractions(profileId?: string, types?: InteractionType[]): Promise<Interaction[]> {
  const d = await db();
  const all = profileId
    ? await d.getAllFromIndex('interactions', 'byProfile', IDBKeyRange.bound([profileId, 0], [profileId, Infinity]))
    : await d.getAll('interactions');
  return (types ? all.filter((i) => types.includes(i.type)) : all).sort((a, b) => b.at - a.at);
}

export async function getInteraction(id: string): Promise<Interaction | undefined> {
  return (await db()).get('interactions', id);
}

export async function putInteraction(i: Interaction): Promise<void> {
  await (await db()).put('interactions', i);
  await bump();
}

export async function deleteInteraction(id: string): Promise<void> {
  const d = await db();
  await Promise.all([d.delete('interactions', id), d.delete('embeddings', id)]);
  await bump();
}

/** Origine "più forte" tra due (per i duplicati dello stesso testo). */
function strongerOrigin(a: Origin | undefined, b: Origin | undefined): Origin | undefined {
  const rank: Record<Origin, number> = { curated: 3, handwritten: 2, ai_edited: 1, ai_used: 0 };
  if (!a) return b;
  if (!b) return a;
  return rank[a] >= rank[b] ? a : b;
}

/**
 * Registra un testo usato (copiato o pubblicato) o salvato come esempio.
 * Lo stesso testo per lo stesso profilo non si duplica: si contano gli usi e si tiene l'origine più forte.
 */
export async function recordText(params: {
  rec: PostRecord;
  text: string;
  profile: Profile;
  curated: boolean;
  via: 'panel' | 'linkedin';
  /** Altre bozze AI da considerare (es. risposte consigliate ai commenti del post). */
  extraDrafts?: string[];
  now?: number;
}): Promise<Interaction | null> {
  const text = params.text.trim();
  if (text.length < 3) return null;
  const now = params.now ?? Date.now();
  const s = params.rec.suggestion;
  // La bozza di riferimento è l'originale o la sua traduzione nella lingua del post, quella più vicina al testo usato.
  const original = (s?.action === 'repost' ? s.repostText : s?.commentDraft) ?? null;
  const candidates = [original, params.rec.translation?.text ?? null, ...(params.extraDrafts ?? [])].filter((d): d is string => !!d?.trim());
  const aiDraft = candidates.sort((a, b) => editRatio(a, text) - editRatio(b, text))[0] ?? original;
  const ratio = editRatio(aiDraft, text);
  const origin = originFor({ curated: params.curated, via: params.via, ratio, hadDraft: !!aiDraft?.trim() });
  const type: InteractionType = s?.action === 'repost' ? 'repost' : 'comment';

  const existing = (await listInteractions(params.profile.id, ['comment', 'repost'])).find((i) => normalize(i.text ?? '') === normalize(text));
  const interaction: Interaction = existing
    ? {
        ...existing,
        usedCount: existing.usedCount + (params.curated ? 0 : 1),
        origin: strongerOrigin(existing.origin, origin),
        updatedAt: now,
      }
    : {
        id: crypto.randomUUID(),
        urn: params.rec.urn,
        profileId: params.profile.id,
        type,
        at: now,
        updatedAt: now,
        usedCount: params.curated ? 0 : 1,
        context: contextOf(params.rec, params.profile),
        text,
        origin,
        editRatio: ratio,
        aiDraft,
        style: s?.style ?? undefined,
        action: s?.action === 'repost' ? 'repost' : 'comment',
      };
  await putInteraction(interaction);
  await prune(params.profile.id, now);
  return interaction;
}

/** Reazione lasciata su LinkedIn. Una sola per post: l'ultima vince. */
export async function recordReaction(rec: PostRecord, reaction: Reaction, profile: Profile, now = Date.now()): Promise<Interaction> {
  const d = await db();
  const previous = (await d.getAllFromIndex('interactions', 'urn', rec.urn)).find((i) => i.type === 'reaction' && i.profileId === profile.id);
  const interaction: Interaction = {
    id: previous?.id ?? crypto.randomUUID(),
    urn: rec.urn,
    profileId: profile.id,
    type: 'reaction',
    at: previous?.at ?? now,
    updatedAt: now,
    usedCount: 1,
    context: contextOf(rec, profile),
    reaction,
  };
  await putInteraction(interaction);
  return interaction;
}

/** Reazione tolta su LinkedIn poco dopo: si cancella. */
export async function removeReaction(urn: string, profileId: string): Promise<void> {
  const d = await db();
  const r = (await d.getAllFromIndex('interactions', 'urn', urn)).find((i) => i.type === 'reaction' && i.profileId === profileId);
  if (r) await deleteInteraction(r.id);
}

/** Oltre i limiti si elimina chi vale meno; mai gli esempi salvati a mano o da 5 stelle. */
export async function prune(profileId: string, now = Date.now()): Promise<number> {
  const all = await listInteractions(profileId);
  const reactions = all.filter((i) => i.type === 'reaction');
  const texts = all.filter((i) => i.type !== 'reaction');
  const protectedOf = (i: Interaction) => i.origin === 'curated' || i.rating?.stars === 5;
  const victims: Interaction[] = [];
  if (texts.length > MAX_TEXT) {
    const sorted = texts.filter((i) => !protectedOf(i)).sort((a, b) => interactionWeight(a, now) - interactionWeight(b, now));
    victims.push(...sorted.slice(0, texts.length - MAX_TEXT));
  }
  if (reactions.length > MAX_REACTIONS) victims.push(...reactions.sort((a, b) => a.at - b.at).slice(0, reactions.length - MAX_REACTIONS));
  for (const v of victims) await deleteInteraction(v.id);
  return victims.length;
}

/** Vecchia libreria in storage.local (prima della memoria personale). */
interface LegacyAnswer {
  id: string;
  text: string;
  kind: 'comment' | 'repost';
  source: 'used' | 'curated';
  edited: boolean;
  usedCount: number;
  createdAt: number;
  updatedAt: number;
  profileId: string;
  context: { author: string; headline?: string; relation: Relationship; excerpt: string; reshareOf?: string };
}
const legacyAnswersItem = storage.defineItem<LegacyAnswer[]>('local:answers', { fallback: [] });

/** Migrazione una tantum da `local:answers` all'archivio IndexedDB. */
export async function migrateLegacyAnswers(): Promise<number> {
  const legacy = await legacyAnswersItem.getValue();
  if (!legacy.length) return 0;
  const d = await db();
  const tx = d.transaction('interactions', 'readwrite');
  for (const a of legacy) {
    const origin: Origin = a.source === 'curated' ? 'curated' : a.edited ? 'ai_edited' : 'ai_used';
    await tx.store.put({
      id: a.id,
      urn: '',
      profileId: a.profileId,
      type: a.kind,
      at: a.createdAt,
      updatedAt: a.updatedAt,
      usedCount: a.usedCount,
      context: { author: a.context.author, headline: a.context.headline, relation: a.context.relation, topics: [], excerpt: a.context.excerpt, reshareOf: a.context.reshareOf },
      text: a.text,
      origin,
      editRatio: a.edited ? 0.5 : 0,
      action: a.kind,
    });
  }
  await tx.done;
  await legacyAnswersItem.setValue([]);
  await bump();
  return legacy.length;
}

/** «Com'è andata?»: esito reale di un commento pubblicato (null lo toglie). */
export async function setOutcome(profileId: string, id: string, outcome: Interaction['outcome'] | null): Promise<Interaction | null> {
  const found = (await listInteractions(profileId, ['comment', 'repost'])).find((i) => i.id === id);
  if (!found) return null;
  const next: Interaction = { ...found, outcome: outcome ?? undefined, outcomeAt: outcome ? Date.now() : undefined, updatedAt: Date.now() };
  await putInteraction(next);
  return next;
}

/** Commenti pubblicati da almeno `minAgeMs` senza esito, i più recenti prima. */
export function pendingOutcomes(list: Interaction[], now = Date.now(), minAgeMs = 12 * 3_600_000, maxAgeMs = 21 * 86_400_000): Interaction[] {
  return list
    .filter((i) => (i.type === 'comment' || i.type === 'repost') && i.origin !== 'curated' && !i.outcome && i.text && now - i.at >= minAgeMs && now - i.at <= maxAgeMs)
    .sort((a, b) => b.at - a.at);
}
