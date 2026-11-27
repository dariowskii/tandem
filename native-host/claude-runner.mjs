import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MODEL_RE = /^[A-Za-z0-9._\-[\]]{1,64}$/;
const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
const MAX_PROMPT = 400_000;
export const TIMEOUT_MS = 4 * 60_000;

/** Valida la richiesta del browser prima di passarla alla CLI. */
export function validateRequest(req) {
  if (typeof req.system !== 'string' || req.system.length > MAX_PROMPT) throw new Error('system non valido');
  if (typeof req.prompt !== 'string' || !req.prompt || req.prompt.length > MAX_PROMPT) throw new Error('prompt non valido');
  if (!req.schema || typeof req.schema !== 'object' || Array.isArray(req.schema)) throw new Error('schema non valido');
  if (req.model != null && req.model !== '' && !MODEL_RE.test(req.model)) throw new Error('modello non valido');
  if (req.effort != null && !EFFORTS.has(req.effort)) throw new Error('effort non valido');
}

/**
 * Argomenti per `claude -p`: nessun tool (il testo dei post è non fidato),
 * modalità ristretta (ignora settings utente/progetto, hook compresi), nessun
 * server MCP, nessuna sessione salvata.
 */
export function buildArgs({ system, schema, model, effort }) {
  const args = [
    '-p',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(schema),
    '--system-prompt', system,
    '--tools', '',
    '--restricted',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--disable-slash-commands',
  ];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  return args;
}

/** Estrae il JSON strutturato dall'output di `claude -p --output-format json`. */
export function parseClaudeOutput(stdout) {
  const out = JSON.parse(stdout);
  if (out.is_error) throw new Error(String(out.result || out.subtype || 'Errore della CLI claude'));
  if (out.structured_output && typeof out.structured_output === 'object') return { data: out.structured_output, model: firstModel(out) };
  if (typeof out.result === 'string') {
    // Ripiego: JSON nel testo, eventualmente dentro un blocco ```json.
    const text = out.result.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    return { data: JSON.parse(text), model: firstModel(out) };
  }
  throw new Error('Output della CLI claude non riconosciuto');
}

function firstModel(out) {
  return Object.keys(out.modelUsage ?? {})[0] ?? null;
}

/** Esegue la CLI in una cartella temporanea vuota e restituisce i dati strutturati. */
export async function runClaude(claudePath, req, { timeoutMs = TIMEOUT_MS } = {}) {
  validateRequest(req);
  const cwd = await mkdtemp(join(tmpdir(), 'interactor-'));
  try {
    const stdout = await new Promise((resolve, reject) => {
      const child = spawn(claudePath, buildArgs(req), { cwd, stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`La CLI claude non ha risposto entro ${Math.round(timeoutMs / 1000)} s`));
      }, timeoutMs);
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (err += d));
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(new Error(`Impossibile avviare claude (${claudePath}): ${e.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        // Con --output-format json la CLI scrive il risultato anche in caso di errore.
        if (out.trim()) resolve(out);
        else reject(new Error(`claude è uscito con codice ${code}: ${err.trim().slice(0, 500)}`));
      });
      child.stdin.end(req.prompt);
    });
    return parseClaudeOutput(stdout);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

/** Versione della CLI, per il test di connessione. */
export function claudeVersion(claudePath) {
  return new Promise((resolve, reject) => {
    const child = spawn(claudePath, ['--version'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('error', (e) => reject(new Error(`Impossibile avviare claude (${claudePath}): ${e.message}`)));
    child.on('close', (code) => (code === 0 ? resolve(out.trim()) : reject(new Error(`claude --version: codice ${code}`))));
  });
}
