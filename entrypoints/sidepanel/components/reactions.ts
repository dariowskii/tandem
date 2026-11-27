import type { Reaction } from '@/lib/schema';

export const REACTION_LABELS: Record<Reaction, { emoji: string; label: string }> = {
  like: { emoji: '👍', label: 'Consiglia' },
  celebrate: { emoji: '👏', label: 'Celebra' },
  support: { emoji: '🤝', label: 'Supporto' },
  love: { emoji: '❤️', label: 'Amore' },
  insightful: { emoji: '💡', label: 'Interessante' },
  funny: { emoji: '😄', label: 'Divertente' },
};
