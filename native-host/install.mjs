#!/usr/bin/env node
/**
 * Registra (o rimuove) il native messaging host di Tandem nei browser
 * installati. Uso:
 *   npm run install-host                 # installa
 *   npm run install-host -- --uninstall  # rimuove
 *   npm run install-host -- --claude /percorso/claude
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
const ids = JSON.parse(readFileSync(join(here, 'extension-key.json'), 'utf8'));
const args = process.argv.slice(2);
const uninstall = args.includes('--uninstall');
const claudeArg = args.includes('--claude') ? args[args.indexOf('--claude') + 1] : null;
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

function findClaude() {
  if (claudeArg) return claudeArg;
  const lookup =
    os === 'win32'
      ? spawnSync('where', ['claude'], { encoding: 'utf8' })
      : spawnSync(process.env.SHELL || '/bin/sh', ['-lc', 'command -v claude'], { encoding: 'utf8' });
  const found = lookup.stdout?.split(/\r?\n/).find(Boolean)?.trim();
  if (!found) throw new Error('CLI `claude` non trovata nel PATH. Installala o passa --claude /percorso/claude.');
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

function manifest(wrapper, kind) {
  const base = { name: HOST_NAME, description: 'Tandem: analisi dei post con la CLI claude locale', path: wrapper, type: 'stdio' };
  return kind === 'firefox'
    ? { ...base, allowed_extensions: [ids.firefoxId] }
    : { ...base, allowed_origins: [`chrome-extension://${ids.chromiumId}/`] };
}

function removeLegacy() {
  for (const [, base, dir, kind] of targets()) {
    rmSync(join(dir, os === 'win32' ? `${LEGACY_HOST}.${kind}.json` : `${LEGACY_HOST}.json`), { force: true });
    if (os === 'win32') spawnSync('reg', ['delete', `${base}\\${LEGACY_HOST}`, '/f'], { stdio: 'ignore' });
  }
  const legacy = os === 'win32' ? join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Interactor') : LEGACY_DIR[os] && join(home, ...LEGACY_DIR[os]);
  if (legacy) rmSync(legacy, { recursive: true, force: true });
}

function main() {
  removeLegacy();
  const done = [];
  if (uninstall) {
    for (const [name, base, dir, kind] of targets()) {
      const file = join(dir, os === 'win32' ? `${HOST_NAME}.${kind}.json` : `${HOST_NAME}.json`);
      if (existsSync(file)) {
        rmSync(file);
        done.push(name);
      }
      if (os === 'win32') spawnSync('reg', ['delete', `${base}\\${HOST_NAME}`, '/f'], { stdio: 'ignore' });
    }
    rmSync(installDir(), { recursive: true, force: true });
    console.log(done.length ? `Host rimosso da: ${done.join(', ')}` : 'Nessun host da rimuovere.');
    return;
  }

  const claude = findClaude();
  const version = execFileSync(claude, ['--version'], { encoding: 'utf8' }).trim();
  const wrapper = writeWrapper(claude);
  for (const [name, base, dir, kind] of targets()) {
    if (os !== 'win32' && !existsSync(base)) continue;
    mkdirSync(dir, { recursive: true });
    const file = join(dir, os === 'win32' ? `${HOST_NAME}.${kind}.json` : `${HOST_NAME}.json`);
    writeFileSync(file, `${JSON.stringify(manifest(wrapper, kind), null, 2)}\n`);
    if (os === 'win32') execFileSync('reg', ['add', `${base}\\${HOST_NAME}`, '/ve', '/t', 'REG_SZ', '/d', file, '/f'], { stdio: 'ignore' });
    done.push(name);
  }
  console.log(`CLI: ${claude} (${version})`);
  console.log(`Host registrato per: ${done.join(', ') || 'nessun browser trovato'}`);
  console.log(`Host installato in: ${dirname(wrapper)}`);
  console.log(`Log: ${LOG_FILE}`);
  console.log(`ID estensione Chromium atteso: ${ids.chromiumId}`);
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
