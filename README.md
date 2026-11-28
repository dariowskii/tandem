<p align="center">
  <img src="assets/readme-banner.svg" alt="Tandem: your LinkedIn co-pilot. It suggests, you post." width="100%">
</p>

<p align="center">
  <strong>English</strong> · <a href="README.it.md">Italiano</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-F59E0B?style=flat-square"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-4338CA?style=flat-square&logo=googlechrome&logoColor=white">
  <img alt="Chromium and Firefox" src="https://img.shields.io/badge/browser-Chromium%20%7C%20Firefox%20128%2B-0A66C2?style=flat-square&logo=firefoxbrowser&logoColor=white">
  <img alt="Never posts for you" src="https://img.shields.io/badge/posts%20for%20you-never-01754F?style=flat-square">
  <img alt="Local-first" src="https://img.shields.io/badge/data-local--first-01754F?style=flat-square">
</p>

<p align="center">
  <img alt="WXT" src="https://img.shields.io/badge/WXT-0.21-67D55E?style=flat-square">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white">
  <img alt="Tested with Vitest" src="https://img.shields.io/badge/tested%20with-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white">
  <img alt="Languages" src="https://img.shields.io/badge/i18n-EN%20%7C%20IT-1A707E?style=flat-square">
</p>

<p align="center">
  <img alt="Anthropic" src="https://img.shields.io/badge/Anthropic-Claude-191919?style=flat-square&logo=anthropic&logoColor=white">
  <img alt="OpenAI" src="https://img.shields.io/badge/OpenAI-compatible-412991?style=flat-square">
  <img alt="Gemini" src="https://img.shields.io/badge/Google-Gemini-8E75B2?style=flat-square&logo=googlegemini&logoColor=white">
  <img alt="Ollama" src="https://img.shields.io/badge/Ollama-local-000000?style=flat-square&logo=ollama&logoColor=white">
  <img alt="Claude Code CLI" src="https://img.shields.io/badge/Claude%20Code-CLI-D97757?style=flat-square&logo=claude&logoColor=white">
</p>

---

Tandem is a browser extension that reads the LinkedIn posts in your feed as you scroll. An AI model of your choice scores them against your interests (personal or company) and suggests one action for each:

- **Comment**, with a draft
- **Reshare**, with a line to go with it
- **React**, with the reaction that fits

Tandem **never posts anything**. Suggestions show up in the side panel and on the post itself: you edit them, copy them and open the post. You do the posting.

Built for Chrome, Edge, Brave, Arc, Dia (Chromium) and Firefox 128+, from a single [WXT](https://wxt.dev) codebase. See [what has been tested so far](#tested-so-far).

## Highlights

| | |
|---|---|
| 🧭 **Suggestions, not automation** | Comment drafts, reshare lines and reactions with a relevance score and the reason behind them. Every action on LinkedIn is your click. |
| 🧠 **Learns your voice** | Your replies, reactions and swipe ratings become a local memory. The more you use it, the more the drafts sound like you. |
| 👥 **Knows who's who** | Tag colleagues, competitors, ideal clients and people to follow: the AI supports colleagues, never amplifies competitors and spots lead signals. |
| 💡 **Post ideas** | An *Ideas* button in LinkedIn's *Start a post* box drafts posts from your recent activity, with an image idea. |
| 🖼️ **Sees images** | Image descriptions always, and optionally the images themselves for multimodal models. |
| 🔒 **Local-first** | Posts, memory and keys stay in your browser. Post text only goes to the AI provider you pick, with your key. |
| 💬 **Advice on comments** | Under feed posts, a *What should I do?* chip next to *Reply* tells you whether to reply (with a draft), react or let it go. |
| 📄 **CV from your profile** | Import your LinkedIn profile from your own page and get an AI-written, editable CV in the style you describe. |
| 🎯 **Training that sticks** | Swipe, star, fix drafts, pick A/B, say *why not*: levels, badges and an attunement meter keep it going. |
| 🕒 **See what happens** | A per-session timeline shows every step: posts collected, examples found in memory, model answers. |
| 🌍 **Bring your own model** | Anthropic, OpenAI, Gemini, OpenRouter, any OpenAI-compatible endpoint (Ollama, LM Studio) or the Claude Code CLI. |

## Tested so far

Tandem is young: everything below builds and passes the automated tests, but only some combinations have been tried by hand on the real LinkedIn. Tried something else? [Open an issue](https://github.com/dariowskii/tandem/issues) with what worked and what didn't.

✅ tried by hand · 🧪 builds, not tried yet

**Browsers**

| Browser | macOS | Windows | Linux |
|---|:---:|:---:|:---:|
| Chrome | ✅ | 🧪 | 🧪 |
| Edge, Brave, Arc, Dia (Chromium) | 🧪 | 🧪 | 🧪 |
| Firefox 128+ | 🧪 | 🧪 | 🧪 |

**AI providers**

| Provider | Status |
|---|:---:|
| Claude Code (local CLI, via `tandem-host`) | ✅ |
| Anthropic API | 🧪 |
| OpenAI / OpenRouter | 🧪 |
| Gemini | 🧪 |
| Ollama (local, OpenAI-compatible): analysis, comment advice, persona, AI summary, post ideas, CV | ✅ |
| LM Studio (OpenAI-compatible) | 🧪 |

**Optional features**

| Feature | Status |
|---|:---:|
| Semantic search in the browser (transformers.js) | ✅ |
| Semantic search with Ollama embeddings (EmbeddingGemma) | ✅ |
| Sending post images to the model | 🧪 |

## Install

```bash
npm install
npm run build            # Chromium → .output/chrome-mv3
npm run build:firefox    # Firefox  → .output/firefox-mv3
```

- **Chromium (Chrome, Dia, Edge…)**: open `chrome://extensions`, turn on *Developer mode*, then *Load unpacked* and pick `.output/chrome-mv3`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, then *Load Temporary Add-on* and pick `.output/firefox-mv3/manifest.json`. On first run, grant the permissions from the settings page.

To share a zip with your team: `npm run zip` / `npm run zip:firefox`.

Development with hot reload: `npm run dev` (Chromium) or `npm run dev:firefox`.

## Setup

1. Click the Tandem icon to open the panel, then the gear for settings.
2. **AI provider**: enter your API key and model, then press *Test connection*. Supported providers:
   - Anthropic (default `claude-opus-5-5`)
   - OpenAI
   - Gemini
   - OpenRouter
   - any OpenAI-compatible endpoint (Ollama, LM Studio)
3. **Profiles**: describe who you are, your topics, goal, tone, language and what to avoid. You can keep several profiles, e.g. a personal one and a company one.
4. Open `linkedin.com/feed` and scroll. Posts are **collected** in the *Collected* tab.
5. Review what you collected, from the keyboard too (J/K to move, X to select, A to analyze, D to discard), and only send the posts you care about to analysis. The panel shows how many requests the analysis will cost.

In the profile, **Who's who** lets you list:
- your company and colleagues;
- competitors;
- ideal clients, by company, role and industry;
- people to follow.

Posts are tagged *Colleague*, *Competitor*, *Lead* or *Following* from the author's name and headline, already in *Collected* and before any request, and you can filter by tag. The AI gets the tag and adapts: it supports colleagues, doesn't reshare competitors, and for leads it suggests a valuable, non-salesy comment along with the "lead signal" that made it think so.

With **Auto-analysis** on, every post you read is analyzed right away, in batches. It's off by default so you never spend requests by accident.

Collected posts you don't analyze are cleaned up automatically after 24 hours (configurable in *Settings → Filters*, 0 = never).

### Ollama (local)

Start Ollama as you normally do (the app or `ollama serve`): no `OLLAMA_ORIGINS` needed. Tandem removes the `Origin` header from its own requests to `localhost` (only those: web pages' requests are untouched), so Ollama doesn't answer *403*.

In Tandem pick *Local / compatible*, with base URL `http://localhost:11434/v1` and the model name. For semantic search with Ollama, pull an embedding model (e.g. `ollama pull embeddinggemma`, multilingual, or `nomic-embed-text`) and pick it in *Settings → Memory*.

### Claude Code (local CLI)

Since February 2026 Anthropic doesn't allow the OAuth tokens of Free/Pro/Max subscriptions in third-party products, so the extension offers no "Sign in with Claude". Instead, the **Claude Code (local)** provider uses the `claude` CLI already installed and signed in on this machine, through a native messaging host.

```bash
npx tandem-host@latest install     # registers the host for Chrome, Chromium, Edge, Brave, Arc, Dia and Firefox
npx tandem-host status             # shows where it's registered
npx tandem-host uninstall          # removes it
```

The host is published on npm as [`tandem-host`](native-host/README.md) (source in [`native-host/`](native-host)); it needs Node.js 18+. From a clone of this repo you can also run `npm run install-host`. Then restart the browser. In *Settings → AI providers* pick *Claude Code (local)*, press *Check installation* and grant the "native messaging" permission.

- The host ([`native-host/host.mjs`](native-host/host.mjs)) runs `claude -p`:
  - with `--tools ""`, `--restricted` and `--strict-mcp-config`, so no commands, files, web or MCP;
  - ignoring user settings and hooks;
  - in an empty temporary folder, with the prompt passed through stdin.
- Only the extension with ID `lnlhdfmlcephkieibpkahdkpnfhlgkec` (fixed through the manifest `key`) or `tandem@local` (Firefox) can start it.
- It's for personal use only and at your own risk: headless use consumes your subscription's programmatic credit, and it's unclear whether Anthropic's terms allow a wrapper like this. It's also slower than the APIs.

## How it works

```
linkedin-hook (MAIN world)   reads the feed's pagination responses → token↔URN pairs
linkedin (content script)    watches visible cards, extracts author/text/link, opt-in auto-scroll
background                   dedupe (IndexedDB), filters, persistent queue, batches to the provider
embedder (offscreen)         Chromium only: local embeddings with transformers.js for semantic search
sidepanel / options          You, Collected, Suggestions, Train, History; profiles, providers, memory, export
```

- **Post links.** LinkedIn's new SDUI feed doesn't expose post URNs in the DOM. The `linkedin-hook` script runs in the page context and reads, without changing them, the `/flagship-web/rsc-action/actions/pagination` responses and the inline scripts of the first load, to map cards to URNs. Parsing lives in [`lib/linkedin/urn-map.ts`](lib/linkedin/urn-map.ts). When no URN is found, "Find post" opens a LinkedIn search on the post's first words.
- **DOM selectors.** All in [`entrypoints/linkedin.content/selectors.ts`](entrypoints/linkedin.content/selectors.ts). When LinkedIn changes its markup, update that file and the fixtures in `tests/fixtures/`.
- **When LinkedIn changes the page.** Every few seconds the content script checks it still recognizes posts. If it doesn't, the panel shows a warning with a *Select a card* button. The button, also behind the crosshair in the header, opens a three-step overlay on the feed:
  1. click a post (the frame snaps to the card);
  2. confirm the text;
  3. confirm the author.

  Tandem recomputes the selectors, shows how many posts the new ones recognize and saves them. To go back to the defaults, see *Settings → Privacy & data*. To try the overlay on a fake feed, run `npm run demo:picker` and serve `dev/picker-demo/`.
- **In-page badges.** Each captured post gets an animated badge tied to the post id, following its state: *Collected*, *Queued*, then the analysis phases (*Checking memory* or *Semantic search*, *Looking at images*, *Analyzing…*, *Almost done*) and finally the suggested action with its score and the relationship color. Clicking it opens a popover with the reason, the lead signal, the draft to copy (and translate to the post's language) and, for collected posts, an *Analyze* button. It's a closed shadow-root host inserted as the card's first child: styles stay isolated and clicks never reach LinkedIn. It follows LinkedIn's own light/dark theme and can be turned off in *Settings → Privacy & data*. Demo: `npm run demo:badges`.
- **Avatar ring and relationship toolbar.** Captured posts get a ring around the author's avatar, colored by relationship; it bursts into confetti when a lead signal or relationship is detected while you watch. Hovering the avatar opens a toolbar to tag the author as lead, colleague, competitor, following or none: tags are stored per profile URL and beat the name/headline rules.
- **Advice on comments.** Comments shown under feed posts get a *What should I do?* chip next to *Reply*. One click asks your provider whether to reply (with a short draft in your voice), react (which reaction) or let it go, with a one-line reason. *Copy and reply* copies the draft and opens LinkedIn's reply box; a reply that starts from it is stored as AI-derived.
- **Your profile page.** On your own LinkedIn profile Tandem adds a section, visible only to you, between the follower count and the buttons: metrics, a 14-day activity chart, reaction mix, topics, style radar and one tip, plus *Update summary*, *Import profile* (reads your intro and the details pages: experience, education, skills, certifications…) and *Generate CV*. The CV page writes the CV with your provider from the imported profile, in the style set in *Settings → CV*, as an editable A4 sheet you save with *Save PDF*.
- **LinkedIn's right column.** *Settings → Privacy & data* can hide it, with an animation, while the Tandem panel is open (or always), so the feed gets its width back.
- **Session timeline.** *Settings → Privacy & data* starts with this session's activity as blocks: posts collected and filtered, each analysis (memory or semantic search with the query and the examples found, the model's answers), comment advice, persona, CV. Copy or download it: the browser clears it when it closes.
- **Ollama.** Works as is, no `OLLAMA_ORIGINS`: a session rule removes the `Origin` header from Tandem's own requests to `localhost` only. Model fields list the models installed in Ollama (chat for the provider, embedding for semantic search) and warn when one isn't pulled.
- **Images.** For post images Tandem reads the URL and alt text, skipping avatars and logos. Descriptions always go into the prompt. *Settings → AI providers → Also analyze post images* sends the images too:
  - downloaded from `media.licdn.com` (permission requested when you turn it on);
  - resized to 1024 px JPEG;
  - attached to the request (1–4 per post, at most 8 per batch).

  Works with Anthropic, OpenAI/compatible and Gemini. Local endpoints that reject images get the request again with text only. Claude Code (CLI) uses the descriptions only.
- **Queue.** The queue and the in-flight batch live in `storage.local`: if the service worker is killed, the batch resumes after 2 minutes. Rate limits and network errors back off exponentially.
- **API keys.** Keys live in a separate `storage.local` item (never `sync`) and only the background and the settings page read them. The content script on linkedin.com never does.
- **Prompt injection.** Posts are treated as untrusted data: wrapped in delimited tags, with nested tags neutralized. Output is validated with zod and only shown as text. And no action is ever automatic.

## Personal memory

Tandem learns from how you engage. Everything stays in IndexedDB, in this browser.

- **What it remembers.** Interactions, each with the post's context (author, relationship, topics, sentiment, excerpt):
  - replies you copy, post or save as an example;
  - reactions you leave on LinkedIn (detected read-only from the *Like* click or the reactions menu);
  - your training ratings.
- **How much each one weighs.** What you write or choose beats an AI draft used as is:
  - saved as example 3.0;
  - written by you 2.5;
  - edited draft 1.3–2.0;
  - untouched draft 1.0.

  Stars multiply the weight, rejected drafts never become examples, and old interactions weigh less (except yours and 4–5 star ones). The code is in [`lib/memory/score.ts`](lib/memory/score.ts).
- **Examples per post.** For each post it looks for your most similar past replies:
  - BM25 search over the post's context;
  - MMR to avoid near-duplicates.

  They go into the prompt inside a `<past_replies>` block on the post. Set how many in *Settings → Memory*.
- **Train.** In the *Train* tab you rate suggestions, and variants generated on demand, with a swipe:
  - right for "yes", then 1 to 5 stars;
  - left for "no";
  - keyboard: ← → 1–5 S Esc.

  A local preference model (logistic regression, [`lib/memory/preference.ts`](lib/memory/preference.ts)) derives style rules such as "You love ending with a question". The rules go into the system prompt.
- **Past comments.** Tandem recognizes comments you've already posted and offers them for memory, always with the post's context. It finds them:
  - under posts in your feed;
  - on your *Activity → Comments* page (`linkedin.com/in/me/recent-activity/comments`), as you scroll.

  You confirm them in the *You* tab. Saved ones count as written by you, unselected ones are ignored. The key is the comment URN and the text is checked against your memory, so the same comment never goes in twice.
- **Post ideas.** LinkedIn's *Start a post* box gets an *Ideas* button next to *Post*; the same feature is in the *You* tab. Tandem suggests 3 posts based on:
  - your profile's topics and tone, and your portrait;
  - your recent comments and reactions;
  - the most relevant posts seen in your feed;
  - an optional topic you type.

  Each idea has ready-to-post text, the angle, an image to use (description and a *Find photos* link on Unsplash) and why it fits. Details the AI can't know stay as placeholders like `[number]`. *Insert into post* writes the text into the box; the panel has *Copy and write*. You always do the posting.
- **User persona.** In *Settings → Profiles* each profile has a Markdown document about who you are, what you care about and how you write. It goes into every analysis, variant and post idea. You write it, start from a template or ask the AI for a first version. If you allow it, the AI refines it on its own at most once a day, when there are at least 10 new interactions, keeping everything you wrote and only adding what your activity supports. Every version stays in the history with a summary of what changed, and you can restore any of them.
- **You.** Your profile, computed locally:
  - a 5-axis style fingerprint;
  - your reaction mix in the official colors;
  - topics with a 4-week trend;
  - relationships and post sentiment;
  - share of accepted suggestions, week by week.

  *AI summary* (a button, or automatically at most once a day if you turn it on) asks your provider for a portrait with rules and things to avoid. The portrait goes into the analysis prompt.
- **More ways to teach it.** In *Train*:
  - **Why not?** After a "no", tap the reasons (too long, too formal, generic, salesy…). Reasons that repeat become rules in the prompt.
  - **Fix it.** Rewrite a suggestion in the card: your version becomes a 5-star example and the original a "no".
  - **A/B.** Pick which of two replies to the same post you'd write.
  - **Levels and badges.** XP for everything that teaches Tandem, ten levels, twelve badges and an *attunement* meter.
- **How you write.** *Settings → Profiles* takes a tone per relationship (leads, colleagues, competitors, people you follow) and phrases you use or never use. They go into the analysis and comment-advice prompts.
- **How did it go?** In *History*, mark comments you published as *got replies*, *new contact or lead* or *no effect*: what works weighs more in future examples and the model is told.
- **Semantic search (optional).** Off by default, turned on in *Settings → Memory*. It adds meaning-based search to keyword search: 70% semantic, 30% BM25, with int8-quantized vectors. Embeddings are computed:
  - **in the browser**, with [transformers.js](https://huggingface.co/docs/transformers.js):
    - in an offscreen document on Chromium, in the background page on Firefox;
    - the model (default `Xenova/multilingual-e5-small`, 118 MB quantized) downloads from Hugging Face on first use, then works offline;
    - the ONNX runtime (WASM, 14 MB) ships with the package, since MV3 forbids remote code;
  - **with Ollama**, e.g. `ollama pull nomic-embed-text`, using the local provider's base URL.

  If the model isn't ready, the index is incomplete or embedding takes more than 3 seconds, examples fall back to keyword search and the event shows up in diagnostics.

## Risks

LinkedIn forbids extensions that scrape or automate activity, and according to the press it detects installed extensions. Tandem keeps its footprint small:

- it calls no LinkedIn API
- it only changes the page with badges (can be turned off), the picker overlay and the *Ideas* button
- it never clicks anything
- it's passive by default

Two sensitive points remain, at your own risk:
- the MAIN-world script that reads the feed responses
- auto-scroll, which is optional and capped

## Languages

The interface is available in English and Italian. Pick one in *Settings → Interface language*; *Same as browser* follows the browser and falls back to English.

Strings live in `lib/i18n/locales/<language>/<area>.json`: `panel`, `trainer`, `profile`, `options`, `memory`, `content`, `errors`, `diagnostics`, `rules`, `common`. To add a language:

1. Copy `lib/i18n/locales/en` to `lib/i18n/locales/<code>`, e.g. `de`.
2. Translate the values. Keep keys and placeholders such as `{count}` or `{name}` unchanged.
3. Plurals are objects like `{ "one": "…", "other": "…" }`, using the language's `Intl.PluralRules` categories (`zero`, `one`, `two`, `few`, `many`, `other`).
4. In `meta.json`, write the language's name in that language.
5. For the manifest description and title, add `public/_locales/<code>/messages.json`.
6. Run `npm test`. `tests/i18n.test.ts` checks that keys and placeholders match English and that every key used in the code exists.

Missing keys fall back to English, then Italian.

## UI preview

```bash
npm run preview:panel   # side panel with mocked APIs and fake data, at http://localhost:5181
```

Scenarios: `?scenario=main`, `setup`, `analyzing`, `error`, `broken`, `allena` (cards and streak), `tu` (profile with AI summary), `tu-locale` (local stats only), `idee` (post ideas). Add `&tab=https://www.google.com/` to simulate a tab off the feed, `&page=options#memory` for the settings page, `&lang=en` or `&lang=it` for the language.

The visual language is described in [`DESIGN.md`](DESIGN.md), the product in [`PRODUCT.md`](PRODUCT.md).

## Tests

```bash
npm test          # extractor, schema/prompt, queue, memory, i18n, badges and more
npm run compile   # type-check
```

## License

[MIT](LICENSE) © 2026 dariowskii. Tandem is not affiliated with, endorsed or sponsored by LinkedIn.
