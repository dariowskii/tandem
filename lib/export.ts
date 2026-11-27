import type { PostRecord } from './db';
import { t } from '@/lib/i18n';

function rows(records: PostRecord[]) {
  return records.map((r) => ({
    data: new Date(r.post.capturedAt).toISOString(),
    autore: r.post.authorName,
    link: r.post.url,
    azione: r.suggestion?.action ?? '',
    reazione: r.suggestion?.reaction ?? '',
    relevance: r.suggestion?.relevance ?? '',
    proposta: r.editedText ?? r.suggestion?.commentDraft ?? r.suggestion?.repostText ?? '',
    motivazione: r.suggestion?.reason ?? r.error ?? '',
    stato: r.userState,
    testo: r.post.text,
    ricondiviso_da: r.post.reshare ? r.post.reshare.authorName : '',
    testo_originale: r.post.reshare?.text ?? '',
  }));
}

export function toCsv(records: PostRecord[]): string {
  const data = rows(records);
  if (!data.length) return '';
  const keys = Object.keys(data[0]!) as (keyof (typeof data)[number])[];
  const labels: Record<(typeof keys)[number], string> = {
    data: t('diagnostics.export.date'),
    autore: t('diagnostics.export.author'),
    link: t('diagnostics.export.link'),
    azione: t('diagnostics.export.action'),
    reazione: t('diagnostics.export.reaction'),
    relevance: t('diagnostics.export.relevance'),
    proposta: t('diagnostics.export.proposal'),
    motivazione: t('diagnostics.export.reason'),
    stato: t('diagnostics.export.state'),
    testo: t('diagnostics.export.text'),
    ricondiviso_da: t('diagnostics.export.resharedBy'),
    testo_originale: t('diagnostics.export.originalText'),
  };
  const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  return [keys.map((k) => labels[k]).join(','), ...data.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
}

export function download(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRecords(records: PostRecord[], format: 'csv' | 'json'): void {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'csv') download(`tandem-${stamp}.csv`, toCsv(records), 'text/csv');
  else download(`tandem-${stamp}.json`, JSON.stringify(rows(records), null, 2), 'application/json');
}
