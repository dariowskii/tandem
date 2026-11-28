// @vitest-environment node
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildArgs, parseClaudeOutput, validateRequest } from '../native-host/claude-runner.mjs';
import { createDecoder, encode } from '../native-host/protocol.mjs';

const FAKE = resolve('tests/fixtures/fake-claude/claude');
const schema = { type: 'object' };
const req = { system: 'sys', prompt: '<post id="p1">ciao</post>', schema, model: 'sonnet', effort: 'low' };

/** Avvia l'host come farebbe il browser e scambia un messaggio. */
function talk(message: object, env: Record<string, string> = {}): Promise<Record<string, unknown>> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, ['native-host/host.mjs'], {
      env: { ...process.env, TANDEM_CLAUDE_PATH: FAKE, ...env },
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    child.stdout.on('data', createDecoder((m: Record<string, unknown>) => {
      done(m);
      child.stdin.end();
    }));
    child.on('error', fail);
    child.stdin.write(encode(message));
  });
}

describe('protocollo native messaging', () => {
  it('codifica e decodifica anche a pezzi', () => {
    const got: unknown[] = [];
    const decode = createDecoder((m: unknown) => got.push(m));
    const bytes = Buffer.concat([encode({ a: 1 }), encode({ b: 'è' })]);
    decode(bytes.subarray(0, 3));
    decode(bytes.subarray(3, 9));
    decode(bytes.subarray(9));
    expect(got).toEqual([{ a: 1 }, { b: 'è' }]);
  });

  it('rifiuta messaggi enormi', () => {
    const decode = createDecoder(() => undefined, 10);
    expect(() => decode(encode({ x: 'x'.repeat(50) }))).toThrow(/troppo grande/);
  });
});

describe('claude runner', () => {
  it('lancia la CLI senza tool, in modalità ristretta, senza MCP né sessioni', () => {
    const args = buildArgs(req);
    expect(args.slice(0, 1)).toEqual(['-p']);
    expect(args[args.indexOf('--tools') + 1]).toBe('');
    for (const flag of ['--restricted', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands']) {
      expect(args).toContain(flag);
    }
    expect(args).not.toContain('--dangerously-skip-permissions');
    expect(args[args.indexOf('--model') + 1]).toBe('sonnet');
  });

  it('valida modello ed effort per non passare argomenti arbitrari', () => {
    expect(() => validateRequest({ ...req, model: '--dangerously-skip-permissions x' })).toThrow();
    expect(() => validateRequest({ ...req, effort: 'turbo' })).toThrow();
    expect(() => validateRequest({ ...req, prompt: '' })).toThrow();
    expect(() => validateRequest(req)).not.toThrow();
  });

  it('legge structured_output, il JSON nel testo e gli errori', () => {
    expect(parseClaudeOutput('{"is_error":false,"structured_output":{"a":1}}').data).toEqual({ a: 1 });
    expect(parseClaudeOutput('{"is_error":false,"result":"```json\\n{\\"a\\":2}\\n```"}').data).toEqual({ a: 2 });
    expect(() => parseClaudeOutput('{"is_error":true,"result":"Failed to authenticate"}')).toThrow(/authenticate/);
  });
});

describe('host end-to-end (CLI finta)', () => {
  it('ping restituisce la versione della CLI', async () => {
    const reply = await talk({ id: 'a', type: 'ping' });
    expect(reply).toMatchObject({ id: 'a', ok: true, version: '9.9.9 (Claude Code)' });
  });

  it('analyze passa il prompt via stdin e lavora in una cartella temporanea vuota', async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ix-test-')), 'log');
    const reply = await talk({ id: 'b', type: 'analyze', ...req }, { FAKE_CLAUDE_LOG: log });
    expect(reply).toMatchObject({ id: 'b', ok: true, model: 'claude-sonnet-5-5' });
    expect((reply.data as { suggestions: unknown[] }).suggestions).toHaveLength(1);
    expect(readFileSync(`${log}.stdin`, 'utf8')).toBe(req.prompt);
    const cwd = readFileSync(`${log}.cwd`, 'utf8').trim();
    expect(cwd).toMatch(/tandem-/);
    expect(existsSync(cwd)).toBe(false); // rimossa a fine esecuzione
  });

  it("riporta gli errori della CLI all'estensione", async () => {
    const log = join(mkdtempSync(join(tmpdir(), 'ix-test-')), 'log');
    const reply = await talk({ id: 'c', type: 'analyze', ...req }, { FAKE_CLAUDE_LOG: log, FAKE_CLAUDE_FAIL: '1' });
    expect(reply).toMatchObject({ id: 'c', ok: false });
    expect(String(reply.error)).toMatch(/authenticate/);
  });

  it('rifiuta richieste non valide senza avviare la CLI', async () => {
    const reply = await talk({ id: 'd', type: 'analyze', ...req, model: 'x y' });
    expect(reply).toMatchObject({ id: 'd', ok: false });
  });
});

describe('pacchetto tandem-host', () => {
  it('contiene tutti i file che servono e la CLI risponde', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const { execFileSync } = await import('node:child_process');
    const pkg = JSON.parse(readFileSync('native-host/package.json', 'utf8'));
    for (const f of pkg.files) expect(existsSync(`native-host/${f}`), f).toBe(true);
    expect(pkg.bin['tandem-host']).toBe('cli.mjs');
    const ids = JSON.parse(readFileSync('native-host/extension-ids.json', 'utf8'));
    expect(ids.chromium).toContain('lnlhdfmlcephkieibpkahdkpnfhlgkec');
    expect(ids.firefox).toContain('tandem@local');
    expect(execFileSync(process.execPath, ['native-host/cli.mjs', '--version'], { encoding: 'utf8' }).trim()).toBe(pkg.version);
    expect(execFileSync(process.execPath, ['native-host/cli.mjs', 'help'], { encoding: 'utf8' })).toContain('npx tandem-host install');
  });
});
