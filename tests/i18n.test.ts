import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hasKey, keysOf, LANGUAGES, setLanguage, t } from '@/lib/i18n';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

afterEach(() => setLanguage('en'));

describe('i18n', () => {
  it('italiano e inglese hanno le stesse chiavi', () => {
    const it_ = new Set(keysOf('it'));
    const en = new Set(keysOf('en'));
    expect([...it_].filter((k) => !en.has(k))).toEqual([]);
    expect([...en].filter((k) => !it_.has(k))).toEqual([]);
    expect(LANGUAGES.map((l) => l.code)).toEqual(expect.arrayContaining(['en', 'it']));
  });

  it('i parametri {x} coincidono tra le lingue', () => {
    const wrong: string[] = [];
    for (const key of keysOf('en')) {
      setLanguage('en');
      const en = t(key, { count: 2 });
      setLanguage('it');
      const it_ = t(key, { count: 2 });
      if (placeholders(en).join() !== placeholders(it_).join()) wrong.push(key);
    }
    expect(wrong).toEqual([]);
  });

  it('ogni chiave statica usata nel codice esiste', () => {
    const missing: string[] = [];
    for (const file of [...sources('entrypoints'), ...sources('lib')]) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/\bt\(\s*['"]([a-z][\w-]*(?:\.[\w-]+)+)['"]/g)) if (!hasKey(m[1]!)) missing.push(`${file}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it('parametri, plurali, ripiego', () => {
    setLanguage('it');
    expect(t('common.relation.lead')).toBe('Lead');
    expect(t('common.relation.watch')).toBe('Da seguire');
    setLanguage('en');
    expect(t('common.relation.watch')).toBe('Following');
    expect(t('missing.key')).toBe('missing.key');
  });
});
