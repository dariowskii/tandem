/**
 * Registra (o rimuove) il native messaging host di Tandem nei browser
 * installati. Usato dalla CLI `tandem-host` (cli.mjs):
 *   npx tandem-host install [--claude /percorso/claude] [--extension-id <id>]
 *   npx tandem-host uninstall
 *   npx tandem-host status
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST_NAME = 'dev.tandem.claude_host';
/** Host del vecchio nome del progetto (Interactor): rimosso a ogni installazione o disinstallazione. */
const LEGACY_HOST = 'dev.interactor.claude_host';
const LEGACY_DIR = { darwin: ['Library', 'Application Support', 'Interactor'], win32: null, linux: ['.local', 'share', 'interactor'] };
const here = dirname(fileURLToPath(import.meta.url));
/** Estensioni autorizzate ad avviare l'host: build di sviluppo e versioni pubblicate negli store. */
const ids = JSON.parse(readFileSync(join(here, 'extension-ids.json'), 'utf8'));
const os = platform();
const home = homedir();

/** Cartelle dei browser: [nome, cartella base del profilo, cartella dei manifest, tipo]. */
function targets() {
  if (os === 'darwin') {
    const as = join(home, 'Library', 'Application Support');
    return [
      ['Chrome', join(as, 'Google', 'Chrome'), join(as, 'Google', 'Chrome', 'NativeMessagingHosts'), 'chromium'],
      ['Chromium', join(as, 'Chromium'), join(as, 'Chromium', 'NativeMessagingHosts'), 'chromium'],
      ['Edge', join(as, 'Microsoft Edge'), join(as, 'Microsoft Edge', 'NativeMessagingHosts'), 'chromium'],
      ['Brave', join(as, 'BraveSoftware', 'Brave-Browser'), join(as, 'BraveSoftware', 'Brave-Browser', 'NativeMessagingHosts'), 'chromium'],
      ['Arc', join(as, 'Arc', 'User Data'), join(as, 'Arc', 'User Data', 'NativeMessagingHosts'), 'chromium'],
      ['Dia', join(as, 'Dia', 'User Data'), join(as, 'Dia', 'User Data', 'NativeMessagingHosts'), 'chromium'],
      ['Firefox', join(as, 'Mozilla'), join(as, 'Mozilla', 'NativeMessagingHosts'), 'firefox'],
    ];
  }
  if (os === 'linux') {
    const cfg = process.env.XDG_CONFIG_HOME || join(home, '.config');
    return [
      ['Chrome', join(cfg, 'google-chrome'), join(cfg, 'google-chrome', 'NativeMessagingHosts'), 'chromium'],
      ['Chromium', join(cfg, 'chromium'), join(cfg, 'chromium', 'NativeMessagingHosts'), 'chromium'],
      ['Edge', join(cfg, 'microsoft-edge'), join(cfg, 'microsoft-edge', 'NativeMessagingHosts'), 'chromium'],
      ['Brave', join(cfg, 'BraveSoftware', 'Brave-Browser'), join(cfg, 'BraveSoftware', 'Brave-Browser', 'NativeMessagingHosts'), 'chromium'],
      ['Firefox', join(home, '.mozilla'), join(home, '.mozilla', 'native-messaging-hosts'), 'firefox'],
    ];
  }
  // Windows: i manifest stanno in una cartella nostra, il registro punta lì.
  const dir = join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Tandem', 'NativeMessagingHosts');
  return [
    ['Chrome', 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts', dir, 'chromium'],
    ['Edge', 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts', dir, 'chromium'],
    ['Brave', 'HKCU\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts', dir, 'chromium'],
    ['Firefox', 'HKCU\\Software\\Mozilla\\NativeMessagingHosts', dir, 'firefox'],
  ];
}

function findClaude(claudeArg) {
  if (claudeArg) return claudeArg;
  const lookup =
    os === 'win32'
      ? spawnSync('where', ['claude'], { encoding: 'utf8' })
      : spawnSync(process.env.SHELL || '/bin/sh', ['-lc', 'command -v claude'], { encoding: 'utf8' });
  const found = lookup.stdout?.split(/\r?\n/).find(Boolean)?.trim();
  if (!found) throw new Error('`claude` CLI not found in PATH. Install Claude Code or pass --claude /path/to/claude.');
  return found;
}

/**
 * Cartella di installazione fuori dal progetto: su macOS Desktop, Documenti e
 * Download sono protetti (TCC) e il browser non può avviare script da lì.
 */
function installDir() {
  if (os === 'darwin') return join(home, 'Library', 'Application Support', 'Tandem', 'native-host');
  if (os === 'win32') return join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Tandem', 'native-host');
  return join(process.env.XDG_DATA_HOME || join(home, '.local', 'share'), 'tandem', 'native-host');
}

export const LOG_FILE = join(installDir(), 'host.log');

/** Copia l'host e crea il wrapper: il browser lo avvia con un PATH minimo, quindi node e claude hanno percorsi assoluti. */
function writeWrapper(claude) {
  const dir = installDir();
  mkdirSync(dir, { recursive: true });
  for (const f of ['host.mjs', 'claude-runner.mjs', 'protocol.mjs']) copyFileSync(join(here, f), join(dir, f));
  const node = process.execPath;
  const host = join(dir, 'host.mjs');
  if (os === 'win32') {
    const file = join(dir, 'run-host.bat');
    writeFileSync(file, `@echo off\r\nset "TANDEM_CLAUDE_PATH=${claude}"\r\n"${node}" "${host}" %* 2>>"${LOG_FILE}"\r\n`);
    return file;
  }
  const file = join(dir, 'run-host.sh');
  const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
  writeFileSync(
    file,
    [
      '#!/bin/sh',
      "# Generato da install.mjs: avvia l'host di Tandem. Errori in host.log.",
      `export TANDEM_CLAUDE_PATH=${q(claude)}`,
      `export PATH=${q(dirname(claude))}:${q(dirname(node))}:/usr/bin:/bin:"$PATH"`,
      `exec ${q(node)} ${q(host)} "$@" 2>>${q(LOG_FILE)}`,
      '',
    ].join('\n'),
  );
  chmodSync(file, 0o755);
  return file;
}

function manifest(wrapper, kind, extraIds = []) {
  const base = { name: HOST_NAME, description: 'Tandem: LinkedIn post analysis with the local Claude Code CLI', path: wrapper, type: 'stdio' };
  return kind === 'firefox'
    ? { ...base, allowed_extensions: ids.firefox }
    : { ...base, allowed_origins: [...new Set([...ids.chromium, ...extraIds])].map((id) => `chrome-extension://${id}/`) };
}

const manifestFile = (dir, kind) => join(dir, os === 'win32' ? `${HOST_NAME}.${kind}.json` : `${HOST_NAME}.json`);

function removeLegacy() {
  for (const [, base, dir, kind] of targets()) {
    rmSync(join(dir, os === 'win32' ? `${LEGACY_HOST}.${kind}.json` : `${LEGACY_HOST}.json`), { force: true });
    if (os === 'win32') spawnSync('reg', ['delete', `${base}\\${LEGACY_HOST}`, '/f'], { stdio: 'ignore' });
  }
  const legacy = os === 'win32' ? join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Interactor') : LEGACY_DIR[os] && join(home, ...LEGACY_DIR[os]);
  if (legacy) rmSync(legacy, { recursive: true, force: true });
}

/** Rimuove l'host da tutti i browser e cancella i file installati. */
export function uninstall() {
  removeLegacy();
  const done = [];
  for (const [name, base, dir, kind] of targets()) {
    const file = manifestFile(dir, kind);
    if (existsSync(file)) {
      rmSync(file);
      done.push(name);
    }
    if (os === 'win32') spawnSync('reg', ['delete', `${base}\\${HOST_NAME}`, '/f'], { stdio: 'ignore' });
  }
  rmSync(installDir(), { recursive: true, force: true });
  console.log(done.length ? `Host removed from: ${done.join(', ')}` : 'No host to remove.');
}

/**
 * Installa l'host: copia i file fuori dalla cache di npx, crea il wrapper con
 * i percorsi assoluti di node e claude e registra il manifest in ogni browser trovato.
 */
export function install({ claude: claudeArg = null, extensionIds = [] } = {}) {
  removeLegacy();
  const claude = findClaude(claudeArg);
  const version = execFileSync(claude, ['--version'], { encoding: 'utf8' }).trim();
  const wrapper = writeWrapper(claude);
  const done = [];
  for (const [name, base, dir, kind] of targets()) {
    if (os !== 'win32' && !existsSync(base)) continue;
    mkdirSync(dir, { recursive: true });
    const file = manifestFile(dir, kind);
    writeFileSync(file, `${JSON.stringify(manifest(wrapper, kind, extensionIds), null, 2)}\n`);
    if (os === 'win32') execFileSync('reg', ['add', `${base}\\${HOST_NAME}`, '/ve', '/t', 'REG_SZ', '/d', file, '/f'], { stdio: 'ignore' });
    done.push(name);
  }
  console.log(`Claude CLI: ${claude} (${version})`);
  console.log(`Host registered for: ${done.join(', ') || 'no browser found'}`);
  console.log(`Installed in: ${dirname(wrapper)}`);
  console.log(`Log: ${LOG_FILE}`);
  console.log('Restart your browser, then open Tandem → Settings → AI providers → Claude Code (local) → Test connection.');
}

/** Dove è registrato l'host e se i file installati ci sono ancora. */
export function status() {
  let found = 0;
  for (const [name, , dir, kind] of targets()) {
    const file = manifestFile(dir, kind);
    if (!existsSync(file)) continue;
    found++;
    const m = JSON.parse(readFileSync(file, 'utf8'));
    const ok = existsSync(m.path);
    console.log(`${ok ? '✓' : '✗'} ${name}: ${file}${ok ? '' : ` (missing wrapper ${m.path})`}`);
  }
  if (!found) console.log('Host not installed. Run: npx tandem-host install');
  else console.log(`Log: ${LOG_FILE}`);
  return found > 0;
}
