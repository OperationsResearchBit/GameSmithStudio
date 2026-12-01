# GameSmith Studio

Write game logic as simple pseudocode and get a **call graph** and a **flow chart for every function**. Download any diagram as an **HD PNG** (2x to 4x) or SVG. Runs entirely in the browser, with no build step, and deploys straight to GitHub Pages.

**Live demo:** https://operationsresearchbit.github.io/GameSmithStudio/ (after you enable Pages, see [docs/DEPLOY.md](docs/DEPLOY.md))

## Features

- **Example games** to try: turn-based battle, platformer frame loop, card game round, recursion.
- **Call graph**: dashed edges for conditional calls, magenta for recursion, faded nodes for functions that are never called.
- **Flow charts**: click a function. Starting values are evaluated, so branches that can't happen with those values fade out. Edit the values and click *Re-evaluate*.
- **HD PNG / SVG download** with a resolution picker. Optional premium gate (free = 1x watermarked PNG): see [docs/PREMIUM.md](docs/PREMIUM.md).
- **AI demo**: describe a game in plain English and Claude writes the pseudocode, which is drawn immediately. If the first answer doesn't parse, it is sent back once for repair.
- Friendly errors with line numbers (click the message to jump to the line).

## Quick start

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
npm test                      # 21 tests, Node 18+, no dependencies
```

## The language in 20 seconds

```
let hp = 10

fn hit {
  do PLAY_SOUND          // do = a game event (drawn as an action)
  set hp = hp - 3
}

fn main {                // every program needs main
  call hit
  if hp <= 0 { do GAME_OVER } else { do KEEP_PLAYING }
}
```

Full reference: [docs/SYNTAX.md](docs/SYNTAX.md).

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html`, `css/`, `config.js` | The page and its settings |
| `src/parser.js` | Lexer, recursive-descent parser, validator, call graph and flow-chart builder |
| `src/layout.js` | Layered graph layout (cycle breaking, layering, ordering, routing) |
| `src/render.js` | SVG drawing |
| `src/app.js` | Page controller and PNG/SVG export |
| `src/ai.js`, `worker/proxy.js` | AI demo and optional server-side proxy |
| `src/premium.js`, `worker/verify.js` | Premium gate and Stripe purchase verification (no webhooks needed) |
| `tests/` | `node:test` suites |
| `docs/` | Syntax, architecture, deployment, AI integration |

## AI demo and API keys

By default each visitor pastes their own Anthropic API key, which stays in that tab. **Never put your own key in this repo.** For a public demo without asking visitors for a key, use the proxy in `worker/`; see [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md).

## License

Copyright (C) OperationsResearchBit. Licensed under the **GNU Affero General Public License v3.0 or later** (`AGPL-3.0-or-later`). If you run a modified version as a network service, you must offer its source to its users; the page footer links to this repository for that reason. Add the official license text as `LICENSE` (see [NOTICE.md](NOTICE.md)).
