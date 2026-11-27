import { t } from '@/lib/i18n';
import type { Reaction } from '@/lib/schema';

const EMOJI: Record<Reaction, string> = { like: '👍', celebrate: '👏', support: '🤝', love: '❤️', insightful: '💡', funny: '😄' };

/** Emoji e nome della reazione nella lingua corrente (getter: si rivalutano a ogni lettura). */
export const REACTION_LABELS = Object.fromEntries(
  (Object.keys(EMOJI) as Reaction[]).map((r) => [
    r,
    {
      emoji: EMOJI[r],
      get label() {
        return t(`common.reaction.${r}`);
      },
    },
  ]),
) as Record<Reaction, { emoji: string; label: string }>;
