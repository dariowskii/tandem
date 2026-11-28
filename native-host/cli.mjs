#!/usr/bin/env node
/**
 * tandem-host: installa il native messaging host che permette all'estensione
 * Tandem di usare la CLI Claude Code installata su questo computer.
 */
import { readFileSync } from 'node:fs';
import { install, status, uninstall } from './install.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const [command = 'help', ...args] = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const all = (name) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]] : []));

const HELP = `tandem-host ${pkg.version}
Connects the Tandem browser extension to the Claude Code CLI on this computer.

Usage:
  npx tandem-host install [--claude <path>] [--extension-id <id>]
  npx tandem-host uninstall
  npx tandem-host status

Options:
  --claude <path>        path to the claude CLI (default: found in PATH)
  --extension-id <id>    also allow this Chromium extension ID (e.g. a self-built copy)

Requires Node.js 18+ and Claude Code installed and signed in.`;

try {
  switch (command) {
    case 'install':
      install({ claude: option('--claude'), extensionIds: all('--extension-id') });
      break;
    case 'uninstall':
      uninstall();
      break;
    case 'status':
      process.exitCode = status() ? 0 : 1;
      break;
    case '--version':
    case '-v':
      console.log(pkg.version);
      break;
    default:
      console.log(HELP);
      if (command !== 'help' && command !== '--help' && command !== '-h') process.exitCode = 1;
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
