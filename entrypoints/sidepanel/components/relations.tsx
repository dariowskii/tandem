import { createContext, useContext } from 'react';
import type { PostRecord } from '@/lib/db';
import { t } from '@/lib/i18n';
import { RelationsSchema, type Relations } from '@/lib/profiles';
import { classifyAuthor, RELATIONSHIP_LABELS, type Relationship } from '@/lib/relationships';
import { cx } from '@/lib/ui';

export const RelationsContext = createContext<Relations>(RelationsSchema.parse({}));

export interface ResolvedRelation {
  kind: Relationship;
  /** Regola che ha fatto scattare il tag, oppure null se l'ha dedotto il modello. */
  match: string | null;
}

/** Regole del profilo prima di tutto; altrimenti il giudizio del modello (se significativo). */
export function resolveRelation(rec: PostRecord, relations: Relations): ResolvedRelation {
  const tag = classifyAuthor(rec.post, relations);
  if (tag) return { kind: tag.kind, match: tag.match };
  const audience = rec.suggestion?.audience;
  if (audience === 'colleague' || audience === 'competitor' || audience === 'lead') return { kind: audience, match: null };
  return { kind: 'other', match: null };
}

export function useRelation(rec: PostRecord): ResolvedRelation {
  return resolveRelation(rec, useContext(RelationsContext));
}

const STYLE: Record<Relationship, string> = {
  colleague: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  competitor: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  lead: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  watch: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  other: '',
};

export function RelationBadge({ relation, className }: { relation: ResolvedRelation; className?: string }) {
  if (relation.kind === 'other') return null;
  return (
    <span
      className={cx('inline-flex shrink-0 items-center rounded px-1.5 py-px text-[10px] font-medium', STYLE[relation.kind], className)}
      title={relation.match ? t('panel.relation.ruleTitle', { rule: relation.match }) : t('panel.relation.inferredTitle')}
    >
      {RELATIONSHIP_LABELS[relation.kind]}
      {!relation.match && <span className="ml-0.5 opacity-60">?</span>}
    </span>
  );
}

export type RelationFilter = 'all' | Exclude<Relationship, 'other'> | 'other';

export const RELATION_FILTERS: { id: RelationFilter; labelKey: string }[] = [
  { id: 'all', labelKey: 'panel.relationFilters.all' },
  { id: 'lead', labelKey: 'common.relation.lead' },
  { id: 'colleague', labelKey: 'panel.relationFilters.colleague' },
  { id: 'competitor', labelKey: 'common.relation.competitor' },
  { id: 'watch', labelKey: 'common.relation.watch' },
  { id: 'other', labelKey: 'panel.relationFilters.other' },
];

/** Chip di filtro con conteggi; nasconde le categorie vuote. */
export function RelationFilterBar({
  value,
  onChange,
  counts,
}: {
  value: RelationFilter;
  onChange: (f: RelationFilter) => void;
  counts: Record<RelationFilter, number>;
}) {
  const visible = RELATION_FILTERS.filter((f) => f.id === 'all' || counts[f.id] > 0);
  if (visible.length <= 2) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((f) => (
        <button
          key={f.id}
          onClick={() => onChange(f.id)}
          className={cx(
            'rounded-full border px-2 py-0.5 text-[11px]',
            value === f.id
              ? 'border-green-600 bg-green-600 text-white'
              : 'border-neutral-200 text-neutral-600 hover:border-neutral-300 dark:border-neutral-800 dark:text-neutral-400',
          )}
        >
          {t(f.labelKey)} <span className="opacity-70">{counts[f.id]}</span>
        </button>
      ))}
    </div>
  );
}

export function countRelations(records: PostRecord[], relations: Relations): Record<RelationFilter, number> {
  const counts: Record<RelationFilter, number> = { all: records.length, lead: 0, colleague: 0, competitor: 0, watch: 0, other: 0 };
  for (const r of records) counts[resolveRelation(r, relations).kind]++;
  return counts;
}

export function filterByRelation(records: PostRecord[], relations: Relations, filter: RelationFilter): PostRecord[] {
  return filter === 'all' ? records : records.filter((r) => resolveRelation(r, relations).kind === filter);
}
