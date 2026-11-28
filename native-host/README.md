# tandem-host

Native messaging host for [Tandem](https://github.com/dariowskii/tandem), the browser extension that suggests what to comment, reshare or react to on LinkedIn.

It lets Tandem use the **Claude Code CLI already installed and signed in on your computer** instead of an API key. You only need it if you pick *Claude Code (local)* as your AI provider.

## Install

Requirements: Node.js 18+ and [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and signed in (`claude` in your PATH).

```bash
npx tandem-host install
```

Then restart your browser and open *Tandem → Settings → AI providers → Claude Code (local) → Test connection*.

The host is registered for Chrome, Chromium, Edge, Brave, Arc, Dia and Firefox (macOS, Linux and Windows).

## Commands

```bash
npx tandem-host install [--claude <path>] [--extension-id <id>]
npx tandem-host status
npx tandem-host uninstall
```

- `--claude <path>`: path to the `claude` CLI, if it isn't in your PATH.
- `--extension-id <id>`: also allow another Chromium extension ID (e.g. a copy you built yourself).

## What it does

- Copies the host to `~/Library/Application Support/Tandem/native-host` (macOS), `%LOCALAPPDATA%\Tandem\native-host` (Windows) or `~/.local/share/tandem/native-host` (Linux), with a wrapper that uses absolute paths for `node` and `claude`.
- Registers a native messaging manifest that only the Tandem extension can use.
- Runs `claude -p` with no tools (`--tools ""`, `--restricted`, `--strict-mcp-config`), ignoring user settings and hooks, in an empty temporary folder. Logs go to `host.log` in the install folder.

Headless use consumes your subscription's programmatic credit and is slower than the APIs. Use at your own risk.

## License

[MIT](LICENSE)
