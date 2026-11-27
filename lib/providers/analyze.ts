import { ANALYSIS_JSON_SCHEMA, parseAnalysis } from '../schema';
import type { RawPost } from '../types';
import { buildSystemPrompt, buildUserPrompt, type PromptProfile } from './prompt';
import type { AiProvider, AnalyzeResult } from './types';

/** Analisi di un batch costruita sopra la richiesta JSON generica del provider. */
export async function analyzeViaJson(
  provider: Pick<AiProvider, 'generateJson'>,
  posts: RawPost[],
  profile: PromptProfile,
  signal?: AbortSignal,
): Promise<AnalyzeResult> {
  const { text, idToUrn } = buildUserPrompt(posts, profile);
  const { data, model } = await provider.generateJson(
    { system: buildSystemPrompt(profile), user: text, schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown>, name: 'analysis', images: profile.attachedImages },
    signal,
  );
  const suggestions = parseAnalysis(data, new Set(idToUrn.keys())).map((s) => ({ ...s, postId: idToUrn.get(s.postId)! }));
  return { suggestions, model };
}
