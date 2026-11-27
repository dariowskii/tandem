/**
 * Native messaging host di Interactor: riceve dal browser un batch di post da
 * analizzare e lo passa alla CLI `claude` installata in locale. Il browser lo
 * avvia con `runtime.connectNative`; solo l'estensione indicata nel manifest
 * dell'host può farlo.
 */
import { claudeVersion, runClaude } from './claude-runner.mjs';
import { createDecoder, encode } from './protocol.mjs';

const CLAUDE = process.env.INTERACTOR_CLAUDE_PATH || 'claude';

/** Log su stderr: il wrapper lo redirige in host.log (stdout è riservato al protocollo). */
function log(...parts) {
  process.stderr.write(`[${new Date().toISOString()}] ${parts.join(' ')}\n`);
}
log('avvio', `node ${process.version}`, `claude=${CLAUDE}`, `origin=${process.argv[2] ?? '?'}`);
process.on('uncaughtException', (err) => {
  log('eccezione', err?.stack ?? String(err));
  process.exit(1);
});
process.on('exit', (code) => log('uscita', `codice ${code}`));
const MAX_CONCURRENT = 1;

let running = 0;
const queue = [];

function send(message) {
  process.stdout.write(encode(message));
}

async function handle(msg) {
  const id = msg?.id;
  try {
    if (msg?.type === 'ping') {
      log('ping');
      send({ id, ok: true, version: await claudeVersion(CLAUDE) });
    } else if (msg?.type === 'analyze') {
      const t0 = Date.now();
      log('analyze', `prompt ${msg.prompt?.length ?? 0} caratteri, modello ${msg.model || 'predefinito'}`);
      const { data, model } = await runClaude(CLAUDE, msg);
      log('ok', `${Math.round((Date.now() - t0) / 1000)} s`, model ?? '');
      send({ id, ok: true, data, model });
    } else {
      send({ id, ok: false, error: `Tipo di messaggio sconosciuto: ${msg?.type}` });
    }
  } catch (err) {
    log('errore', msg?.type, err instanceof Error ? err.message : String(err));
    send({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
}

function pump() {
  while (running < MAX_CONCURRENT && queue.length) {
    running++;
    void handle(queue.shift()).finally(() => {
      running--;
      pump();
    });
  }
}

const decode = createDecoder((msg) => {
  queue.push(msg);
  pump();
});

process.stdin.on('data', (chunk) => {
  try {
    decode(chunk);
  } catch (err) {
    send({ id: null, ok: false, error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  }
});
// Il browser chiude stdin quando la porta viene chiusa: si esce appena finito il lavoro in corso.
process.stdin.on('end', () => {
  const wait = setInterval(() => {
    if (!running && !queue.length) {
      clearInterval(wait);
      process.exit(0);
    }
  }, 100);
});
