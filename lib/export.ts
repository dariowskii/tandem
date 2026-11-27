import type { PostRecord } from './db';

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
  const headers = Object.keys(data[0]!);
  const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  return [headers.join(','), ...data.map((r) => headers.map((h) => esc(r[h as keyof typeof r])).join(','))].join('\n');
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
  if (format === 'csv') download(`interactor-${stamp}.csv`, toCsv(records), 'text/csv');
  else download(`interactor-${stamp}.json`, JSON.stringify(rows(records), null, 2), 'application/json');
}
