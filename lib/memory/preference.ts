import { storage } from 'wxt/utils/storage';
import { t } from '../i18n';
import type { Features } from './style';

/** Regressione logistica online: pochi numeri, aggiornata a ogni swipe. */
export interface PreferenceModel {
  bias: number;
  weights: Record<string, number>;
  samples: number;
  likes: number;
  updatedAt: number;
}

export const emptyModel = (): PreferenceModel => ({ bias: 0, weights: {}, samples: 0, likes: 0, updatedAt: 0 });

export const preferenceItem = storage.defineItem<Record<string, PreferenceModel>>('local:preferences', { fallback: {} });

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Probabilità che all'utente piaccia una risposta con queste caratteristiche. */
export function predict(model: PreferenceModel, f: Features): number {
  let z = model.bias;
  for (const [k, v] of Object.entries(f)) z += (model.weights[k] ?? 0) * v;
  return sigmoid(z);
}

/**
 * Un passo di discesa del gradiente. `sampleWeight` porta le stelle nel
 * modello (5★ pesa più di 2★); L2 leggera per non inseguire il rumore.
 */
export function update(model: PreferenceModel, f: Features, liked: boolean, sampleWeight = 1, lr = 0.15, l2 = 0.002): PreferenceModel {
  const y = liked ? 1 : 0;
  const err = (y - predict(model, f)) * sampleWeight;
  const weights = { ...model.weights };
  for (const [k, v] of Object.entries(f)) weights[k] = (weights[k] ?? 0) * (1 - lr * l2) + lr * err * v;
  return { bias: model.bias + lr * err * 0.5, weights, samples: model.samples + 1, likes: model.likes + (liked ? 1 : 0), updatedAt: Date.now() };
}

/** Peso del campione da stelle (un "sì" senza stelle vale 1). */
export function ratingSampleWeight(liked: boolean, stars?: number): number {
  if (!liked) return 1;
  return stars ? 0.6 + stars * 0.3 : 1;
}

/** Istruzioni per il prompt (in inglese); le etichette per l’utente stanno in locales/<lingua>/rules.json. */
const RULES: Record<string, [promptPositive: string, promptNegative: string]> = {
  len_short: ['Keep replies short (under ~120 characters).', 'Avoid replies that are too short.'],
  len_long: ['Longer, well-argued replies are welcome.', 'Avoid long replies (over ~280 characters).'],
  question: ['End with a genuine question when it fits.', 'Avoid ending with questions.'],
  emoji: ['An emoji is fine when the tone allows it.', 'Never use emojis.'],
  exclamation: ['An enthusiastic tone is fine.', 'Avoid exclamation marks.'],
  first_person: ['Bring in first-hand experience ("we did…").', 'Do not talk about yourself or your company.'],
  style_praise: ['Sincere praise is welcome.', 'Never write generic praise or compliments.'],
  style_insight: ['Add a concrete expert insight.', 'Keep it light, not too technical.'],
  style_humor: ['A light touch of humor is welcome.', 'Avoid humor and irony.'],
  style_story: ['Short anecdotes are welcome.', 'Avoid anecdotes.'],
  'lead:question': ['With leads, prefer a specific technical question.', 'With leads, avoid questions.'],
  'colleague:praise': ['With colleagues, warm praise is welcome.', 'Even with colleagues, avoid plain praise.'],
  'competitor:insight': ['With competitors, only add technical substance.', 'With competitors, stay out of the discussion.'],
};

export interface StyleRule {
  feature: string;
  weight: number;
  label: string;
  prompt: string;
  positive: boolean;
}

/** Le caratteristiche più influenti, tradotte in regole leggibili (UI) e istruzioni (prompt). */
export function rulesFrom(model: PreferenceModel, max = 5, minSamples = 8, threshold = 0.35): StyleRule[] {
  if (model.samples < minSamples) return [];
  return Object.entries(model.weights)
    .filter(([k, w]) => RULES[k] && Math.abs(w) >= threshold)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, max)
    .map(([k, w]) => {
      const [pPos, pNeg] = RULES[k]!;
      return { feature: k, weight: w, positive: w > 0, label: t(`rules.${k}.${w > 0 ? 'positive' : 'negative'}`), prompt: w > 0 ? pPos : pNeg };
    });
}

export async function getModel(profileId: string): Promise<PreferenceModel> {
  return (await preferenceItem.getValue())[profileId] ?? emptyModel();
}

export async function saveModel(profileId: string, model: PreferenceModel): Promise<void> {
  const all = await preferenceItem.getValue();
  await preferenceItem.setValue({ ...all, [profileId]: model });
}
