import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { savePersona, shouldAutoUpdate } from '@/lib/persona';
import { addVersion, personaHistoryItem } from '@/lib/persona-store';
import { normalizeProfile } from '@/lib/profiles';
import { buildSystemPrompt } from '@/lib/providers/prompt';
import { profilesItem } from '@/lib/settings';

const DAY = 86_400_000;
const now = Date.now();

beforeEach(() => fakeBrowser.reset());

describe('user persona', () => {
  it('aggiornamento automatico: permesso, 10 novità, una volta al giorno', () => {
    const p = { personaAuto: true, personaUpdatedAt: now - 2 * DAY };
    expect(shouldAutoUpdate(p, 12, now)).toBe(true);
    expect(shouldAutoUpdate({ ...p, personaAuto: false }, 50, now)).toBe(false);
    expect(shouldAutoUpdate(p, 9, now)).toBe(false);
    expect(shouldAutoUpdate({ ...p, personaUpdatedAt: now - DAY / 2 }, 50, now)).toBe(false);
    expect(shouldAutoUpdate(p, 50, now, now - DAY / 3)).toBe(false);
  });

  it('cronologia: più recente in testa, niente doppioni consecutivi, tetto', () => {
    let list = addVersion([], { at: 1, by: 'user', text: 'a' });
    list = addVersion(list, { at: 2, by: 'user', text: 'a' });
    list = addVersion(list, { at: 3, by: 'ai', text: 'b' });
    expect(list.map((v) => v.text)).toEqual(['b', 'a']);
    for (let i = 0; i < 20; i++) list = addVersion(list, { at: 10 + i, by: 'ai', text: `v${i}` }, 5);
    expect(list).toHaveLength(5);
  });

  it('una modifica dell’AI conserva prima il testo scritto a mano', async () => {
    const p = normalizeProfile({ id: 'p1', name: 'Io', persona: '## Chi sono\n- Scritto da me', personaUpdatedBy: 'user', personaUpdatedAt: 100 });
    await profilesItem.setValue([p]);
    await savePersona('p1', '## Chi sono\n- Scritto da me\n- Aggiunto dall’AI', 'ai', 'Aggiunta una riga');
    const saved = normalizeProfile((await profilesItem.getValue())[0]);
    expect(saved).toMatchObject({ personaUpdatedBy: 'ai', persona: '## Chi sono\n- Scritto da me\n- Aggiunto dall’AI' });
    const history = (await personaHistoryItem.getValue()).p1!;
    expect(history.map((v) => v.by)).toEqual(['ai', 'user']);
    expect(history[1]!.text).toBe('## Chi sono\n- Scritto da me');
    expect(history[0]!.summary).toBe('Aggiunta una riga');
  });

  it('la persona entra nel prompt di sistema solo se scritta', () => {
    const base = normalizeProfile({});
    expect(buildSystemPrompt(base)).not.toContain('<persona>');
    const withPersona = buildSystemPrompt({ ...base, persona: '## Chi sono\n- CTO di una software house' });
    expect(withPersona).toContain("## The user's persona");
    expect(withPersona).toContain('- CTO di una software house');
  });
});
