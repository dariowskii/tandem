import type { Profile, Relations } from './profiles';
import type { RawPost } from './types';
import { t } from './i18n';

export type Relationship = 'colleague' | 'competitor' | 'watch' | 'lead' | 'other';

export interface RelationTag {
  kind: Exclude<Relationship, 'other'>;
  /** Cosa ha fatto scattare la regola (mostrato all'utente e passato al modello). */
  match: string;
}

/** Etichette tradotte (getter: seguono la lingua corrente). */
export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  get colleague() {
    return t('common.relation.colleague');
  },
  get competitor() {
    return t('common.relation.competitor');
  },
  get watch() {
    return t('common.relation.watch');
  },
  get lead() {
    return t('common.relation.lead');
  },
  get other() {
    return t('common.relation.other');
  },
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Cerca un termine come parola intera (evita "AI" dentro "retail", "Acme" dentro "Acmeo"). */
function findTerm(haystack: string, terms: string[]): string | null {
  const h = ` ${norm(haystack)} `;
  for (const term of terms) {
    const t = norm(term);
    if (!t) continue;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u');
    if (re.test(h)) return term.trim();
  }
  return null;
}

export type PersonKind = Relations['people'][string]['kind'];

/** Chiave stabile di un profilo LinkedIn: percorso dell'URL, minuscolo e senza barra finale. */
export function personKey(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const path = decodeURIComponent(new URL(url, 'https://www.linkedin.com').pathname).toLowerCase().replace(/\/+$/, '');
    return /^\/(in|company|showcase|school)\/[^/]+$/.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** Etichetta data a mano dall'utente a questa persona, se c'è. */
export function manualRelation(post: Pick<RawPost, 'authorUrl'>, relations: Relations): PersonKind | null {
  const key = personKey(post.authorUrl);
  return (key && relations.people?.[key]?.kind) || null;
}

/**
 * Classificazione deterministica dell'autore dal nome e dalla headline, prima
 * di qualsiasi chiamata AI: utile per scegliere cosa analizzare e passata al
 * modello come contesto. Priorità: etichetta a mano > collega > competitor > da seguire > lead.
 */
export function classifyAuthor(post: Pick<RawPost, 'authorName' | 'authorHeadline' | 'authorUrl'>, relations: Relations): RelationTag | null {
  // Etichetta data a mano: vince sulle regole («none» le spegne).
  const manual = manualRelation(post, relations);
  if (manual) return manual === 'none' ? null : { kind: manual, match: post.authorName };

  const name = post.authorName ?? '';
  const headline = post.authorHeadline ?? '';
  const both = `${name} | ${headline}`;

  const colleagueByName = findTerm(name, relations.colleagues);
  if (colleagueByName) return { kind: 'colleague', match: colleagueByName };
  const myCompany = findTerm(both, relations.myCompany);
  if (myCompany) return { kind: 'colleague', match: myCompany };

  const competitor = findTerm(both, relations.competitors);
  if (competitor) return { kind: 'competitor', match: competitor };

  const watched = findTerm(name, relations.watchlist);
  if (watched) return { kind: 'watch', match: watched };

  const company = findTerm(both, relations.targetCompanies);
  if (company) return { kind: 'lead', match: company };
  const role = findTerm(headline, relations.targetRoles);
  const industry = findTerm(headline, relations.targetIndustries);
  // Un ruolo da solo basta (es. "CTO"); un settore da solo è un segnale debole ma utile.
  if (role || industry) return { kind: 'lead', match: [role, industry].filter(Boolean).join(' · ') };

  return null;
}

export function hasRelations(profile: Profile): boolean {
  const r = profile.relations;
  return Object.keys(r.people ?? {}).length > 0 || [r.myCompany, r.colleagues, r.competitors, r.targetCompanies, r.targetRoles, r.targetIndustries, r.watchlist].some((l) => l.some((x) => x.trim()));
}
