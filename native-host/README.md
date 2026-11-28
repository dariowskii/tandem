<p align="center">
  <img src="https://raw.githubusercontent.com/dariowskii/tandem/main/assets/readme-banner.svg" alt="Tandem: your LinkedIn co-pilot. It suggests, you post." width="100%">
</p>

<h1 align="center">tandem-host</h1>

<p align="center">
  Connects the <a href="https://github.com/dariowskii/tandem">Tandem</a> browser extension to the <strong>Claude Code CLI</strong> on your computer.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tandem-host"><img alt="npm version" src="https://img.shields.io/npm/v/tandem-host?style=flat-square&color=4338CA&logo=npm"></a>
  <a href="https://www.npmjs.com/package/tandem-host"><img alt="npm downloads" src="https://img.shields.io/npm/dm/tandem-host?style=flat-square&color=0A66C2"></a>
  <img alt="Node.js 18+" src="https://img.shields.io/badge/node-%3E%3D18-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white">
  <img alt="macOS, Linux, Windows" src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-1B1F23?style=flat-square">
  <img alt="Claude Code" src="https://img.shields.io/badge/Claude%20Code-CLI-D97757?style=flat-square&logo=claude&logoColor=white">
  <a href="https://github.com/dariowskii/tandem/blob/main/native-host/LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-F59E0B?style=flat-square"></a>
</p>

---

[Tandem](https://github.com/dariowskii/tandem) is a browser extension that suggests what to comment, reshare or react to on LinkedIn. It never posts for you.

`tandem-host` is a [native messaging host](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging): it lets Tandem use the **Claude Code CLI already installed and signed in on your computer** instead of an API key. You only need it if you pick *Claude Code (local)* as your AI provider in Tandem.

## Quick start

Requirements: [Node.js](https://nodejs.org) 18+ and [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and signed in (`claude` in your PATH).

```bash
npx tandem-host@latest install
```

Then:

1. Restart your browser.
2. Open *Tandem → Settings → AI providers → Claude Code (local)*.
3. Press *Check installation* and grant the "native messaging" permission.

The host is registered for **Chrome, Chromium, Edge, Brave, Arc, Dia and Firefox**, on macOS, Linux and Windows.

## Commands

| Command | What it does |
|---|---|
| `npx tandem-host install` | Installs the host and registers it in every supported browser found |
| `npx tandem-host status` | Shows where the host is registered and whether its files are in place |
| `npx tandem-host uninstall` | Removes the host from every browser and deletes its files |
| `npx tandem-host --version` | Prints the version |

Options for `install`:

- `--claude <path>`: path to the `claude` CLI, if it isn't in your PATH.
- `--extension-id <id>`: also allow another Chromium extension ID, e.g. a copy of Tandem you built yourself. Repeatable.

## What it does

- **Copies the host** out of the npx cache to a stable folder, with a wrapper that uses absolute paths for `node` and `claude` (browsers start native hosts with a minimal `PATH`):
  - macOS: `~/Library/Application Support/Tandem/native-host`
  - Windows: `%LOCALAPPDATA%\Tandem\native-host`
  - Linux: `~/.local/share/tandem/native-host`
- **Registers a native messaging manifest** that only the Tandem extension is allowed to use.
- **Runs `claude -p` locked down**: no tools (`--tools ""`, `--restricted`, `--strict-mcp-config`), so no commands, files, web or MCP; user settings and hooks are ignored; every run happens in an empty temporary folder with the prompt passed through stdin.
- **Logs** to `host.log` in the install folder, useful when *Check installation* fails.

## Troubleshooting

- **"Host not installed"**: run `npx tandem-host status`. If nothing is listed, run `install` again and restart the browser.
- **"Host exited right away"**: check `host.log`. Often `claude` isn't signed in: run `claude` once in a terminal.
- **`claude` not found**: pass its path with `--claude $(which claude)`.

## Good to know

Headless use consumes your Claude subscription's programmatic credit and is slower than the APIs. It's meant for personal use, at your own risk: it's unclear whether Anthropic's terms allow a wrapper like this. Tandem works with API keys too (Anthropic, OpenAI, Gemini, OpenRouter, Ollama), with no host needed.

## License

[MIT](https://github.com/dariowskii/tandem/blob/main/native-host/LICENSE) © 2026 dariowskii. Not affiliated with Anthropic or LinkedIn.
