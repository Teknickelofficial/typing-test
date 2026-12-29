# Typewright

**Read it. Type it. Build it.** Typewright is a typing-practice website with a customisable 3D keyboard studio.

Link: https://teknickelofficial.github.io/typing-test/

Paste an article link or pick one of 20 public-domain book excerpts, then practise typing it on a high-fidelity 3D mechanical keyboard: sculpted PBT keycaps, a machined case with a recessed switch plate, knurled rotary knobs and switches you can actually see in cutaway view. Seven switch feels are voiced by seven local sound packs. The **Keyboard Builder** (`/builder`) lets you design the board itself — layout, case shape and finish, keycap profile, legends, colours, individual key paints and switches — and take it straight into practice.

Everything runs in the browser. There are no accounts, no database and no third-party requests.

## What's in the website

### Practice (`/`)

- **Practice text**
  - **Books** — 10 public-domain books from Project Gutenberg, two excerpts each.
  - **From a link** *(server-hosted builds only)* — paste a public article URL and Typewright extracts the main article text on the server with Mozilla Readability + JSDOM. The static GitHub Pages copy has no server, so the **From a link** tab shows a short note instead; everything else works there.
- **Typing engine**
  - 15, 30 and 60 second timed tests, plus untimed **free** mode; the clock starts on the first keystroke.
  - Net WPM, raw WPM (every character keystroke, including erased mistakes), keystroke accuracy and live countdown.
  - Backspace allowed; paste and drop blocked; leaving the field or tab pauses the clock.
  - Per-character feedback, a passage window that follows the caret, and an inline results card with *Try again* and *Another passage*.
  - Reading-progress resume for full-book sessions, stored locally.
- **Ten studio keyboard models**
  - 75%: Dual Knob, Walnut, Graphite, Typewriter, Chalk, Air 75.
  - TKL: Wooting 80HE.
  - Full-size: Keychron Q6 Ultra, MX Keys S, K70 Core (with wrist rest).
  - Models can carry one or two knobs, an on-board OLED key strip and a padded wrist rest. Knobs turn by dragging or with the arrow keys while focused.
- **Seven local sound packs** — three imported per-key recordings and four Typewright originals (see [Sound credits](#sound-credits)). Volume, mute and one-click preview; sounds are driven only by the typing field.
- **Shared 3D renderer** — Practice and Builder use the same React Three Fiber scene, so a custom build looks identical in both places.

### Keyboard Builder (`/builder`)

Open it from the **Practice / Builder** tab control in the header, then shape a board and press **Use in practice** to put it on the typing desk.

- **Layout** — 75%, TKL (default) or full-size; hardware features such as knobs, display and wrist rest come from the chosen preset.
- **Preset boards** — start from any of the ten studio models, then make it yours.
- **Case** — rounded-bevel or angular-chamfer silhouette, matte / brushed / gloss finish, metal / wood / lacquer shell, colour swatches plus a native colour picker.
- **Colourways** — six original palettes: Midnight Navy, Graphite Signal, 1976 Retro, Ivory Desk, Terminal Moss and Oxblood Brass. Applying one resets per-key paints.
- **Keycaps** — Cherry, OEM, SA Tall or Low-profile sculpted caps; matte PBT or gloss finish; centred or corner legends; optional Greek or Cyrillic sub-legends printed on alpha keys; separate alpha, modifier, accent and legend ink colours.
- **Paint individual keys** — brush or eraser on a flat key map, using role colours or a custom picker. Painted keys override their role colour.
- **Switches** — seven switch feels (force, travel, description), each previewable with **Hear it** and mapped one-to-one to an existing local sound pack:

  | Switch | Sound pack |
  | --- | --- |
  | Cream Linear | NK Cream (`nk-cream`) |
  | Box White Clicky | Kailh Box White (`kailh-box-white`) |
  | Panda Tactile | Glorious Panda (`glorious-panda`) |
  | Walnut Thock | Walnut thock (`walnut`) |
  | Graphite Speed | Graphite click (`graphite`) |
  | Typewriter Heavy | Typewriter strike (`typewriter`) |
  | Chalk Scissor | Chalk tap (`chalk`) |

- **Cutaway view** — transparent keycaps reveal switch housings, stems and the plate underneath.
- **Live spec sheet** — summarises the whole board as you edit.
- **Auto-save** — builds, painted keys and switch choices are saved in this browser under `typewright:keyboard-build:v1`.
- **Randomize / Reset** — a fresh curated mix, or back to the default TKL.
- **Use in practice** — swaps only the board and keeps your chosen practice sound. **Use this sound too** additionally switches practice to the sound pack mapped to the build's switch.
- **Copy link** — copies a shareable URL (`/builder?b=…`) containing the sanitised build.
- **Download PNG** — renders a spec card with a snapshot of the live 3D stage.

### 3D keyboard fidelity

- **High-poly, sculpted geometry** generated in code (`components/ui/keyboard3d/geometry.ts`): tiered/dished keycaps with row-aware heights per profile (Cherry, OEM, SA, low-profile), a lathed fluted rotary knob, a bevelled case shell and a top frame ring with a recessed switch-plate opening, seam band, feet and USB-C port.
- **Procedural textures** (`textures.ts`) — deterministic, seeded tiling noise and FBM for wood grain, brushed and bead-blasted metal, PBT micro-texture, leather and desk grain, generated as normal/roughness maps at runtime. No image downloads.
- **Materials** — `MeshPhysicalMaterial` with clear coat for gloss cases, keycaps and lacquered finishes; plate materials for aluminium, brass, PCB and FR4.
- **Soft directional shadows** — a tight orthographic shadow camera with PCF shadow maps and radius softening (2048 on high-tier GPUs, 1024 on low tier) plus baked contact shadows under the board.
- **Planar desk reflection** — drei `MeshReflectorMaterial` with a radial alpha mask that fades into the warm CSS backdrop, enabled only on high-tier GPUs and disabled for reduced-motion users.
- **Lighting and tone mapping** — ACES Filmic tone mapping (exposure 1.08), local studio lightformer environment (no HDRI fetch), ambient + hemisphere fill and cool rim light. Legend text is `toneMapped: false` so it stays crisp.
- **Quality tiers** — software renderers (SwiftShader/llvmpipe), low core counts or low device memory get a reduced DPR cap (`[1, 1.25]`), smaller shadow maps and no planar reflector; other devices get DPR up to 1.75.
- **Graceful fallback** — if WebGL is unavailable or the scene throws, the original CSS layered keyboard is shown instead, with an accessible status message.
- **Deterministic and local** — textures are cached and ref-counted, disposed on unmount; geometry and materials are memoised per board and disposed with it. All assets are bundled.
- **Respectful motion** — `prefers-reduced-motion` removes inertial orbit and reflection; orbit, zoom and reset controls remain.

### Controls

**Practice keyboard**

- Drag the board to orbit; scroll over the stage to zoom.
- Click or tap a keycap to type it (while the typing field is active); press physical keys as normal.
- Drag or tap-arrow a rotary knob to turn it; **Reset view** returns the camera to its default angle.
- The side display shows the live key, clock and date.

**Header tabs** — **Practice** (`/`) and **Builder** (`/builder`).

### Privacy and safety

- No accounts, no database; nothing you type or paste leaves your device. Preferences (`typewright:preferences:v1`) and builds (`typewright:keyboard-build:v1`) live in `localStorage` only.
- On server-hosted builds, the extraction endpoint validates URLs and blocks private/loopback/link-local addresses at both the DNS and socket layers, re-checks every redirect, caps response size at 2 MB and gives up after 10 seconds. It does not bypass logins, paywalls or bot blocks.
- The 3D scene fetches nothing external: textures are generated procedurally and the environment map is rendered locally from lightformers.

## App vs. website

Typewright is a **website**, not a downloadable desktop or mobile app: there is nothing to install, no Electron/native shell and no app-store listing. It is a standard Next.js web application. Everything — typing engine, sound synthesis, 3D rendering and the Builder — runs client-side in the browser, so the site can be exported as static files. Server-hosted builds additionally expose one server route (`POST /api/extract`) for article extraction. It can be added to a phone's home screen (web app manifest at `/manifest.webmanifest`). The public copy runs on GitHub Pages at <https://teknickelofficial.github.io/typing-test/>.

Sites such as [keyboardsimulator.xyz](https://keyboardsimulator.xyz/) are **keyboard sandboxes**: you load switches and keycaps to feel and hear them, with no job to do afterwards. Typewright is a **typing-practice website with a keyboard studio built in**. Practice gives you real reading material and measures WPM/accuracy over timed or free sessions. The Builder gives you a full board-design surface — case, keycap profile, legends, colourways, per-key painting, switches and cutaway — and its point is that the board you design is the one you then type on.

## Run the website locally

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The Builder is at <http://localhost:3000/builder>.

If `localhost` does not respond, check that the dev server is still running in its terminal, that port 3000 is free (Next.js will pick another port and print it), and that no proxy or VPN is intercepting loopback connections.

## Production build

```bash
npm run build
npm start
```

`next start` serves the site on <http://localhost:3000> and prints a network URL (for example `http://192.168.1.20:3000`) that other devices on the same network can open.

## Put it online

### GitHub Pages (static export — the live site)

The public site is served from GitHub Pages at <https://teknickelofficial.github.io/typing-test/> by [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). On every push to `main` (or a manual **Run workflow**), the workflow installs dependencies, builds a static export with the base path set to `/typing-test`, and publishes `out/` to Pages.

**One-time repository setting:** on GitHub open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**. (The workflow's `GITHUB_TOKEN` cannot enable Pages by itself.) After that, every push to `main` deploys automatically.

How the Pages build differs from a normal build (controlled by environment variables read in `next.config.ts`):

| Variable | Pages value | Effect |
| --- | --- | --- |
| `GITHUB_PAGES` | `1` | Turns on `output: "export"`, disables `cacheComponents`/`partialPrefetching` (Next.js 16 does not allow them with static export), and sets `trailingSlash: true` and `images.unoptimized`. |
| `GITHUB_PAGES_BASE_PATH` | `/typing-test` (default) | `basePath` for the project site. Pages and `next/link` URLs are prefixed automatically; sound samples, the manifest link, share links and metadata images go through `lib/site-path.ts`. |
| `NEXT_PUBLIC_SITE_URL` | `https://teknickelofficial.github.io/typing-test` | Canonical origin for `metadataBase` and social-card URLs. |

To reproduce the Pages export locally:

```bash
GITHUB_PAGES=1 GITHUB_PAGES_BASE_PATH=/typing-test NEXT_PUBLIC_SITE_URL=https://teknickelofficial.github.io/typing-test npm run build
# serves the site at http://localhost:4173/typing-test/ (any static server for out/)
```

In PowerShell, set `$env:GITHUB_PAGES="1"`, `$env:GITHUB_PAGES_BASE_PATH="/typing-test"` and `$env:NEXT_PUBLIC_SITE_URL="https://teknickelofficial.github.io/typing-test"` before `npm run build`.

**What works on the static site:** the full book library (excerpts and complete books), timed and free typing tests, all ten 3D keyboard models, all seven sound packs, the Keyboard Builder, PNG export, auto-save and share links (`/typing-test/builder/?b=…`).

**What does not work on the static site:** link extraction (`POST /api/extract`) needs a server. The **From a link** tab in the sidebar shows a note pointing back to the book library instead of the URL form. (`lib/extract/*` and its tests are kept so server builds still support it.)

### Vercel or any Node host (full features, including link extraction)

The same repository still deploys as a normal Next.js app. In a regular build `next.config.ts` keeps `cacheComponents` and `partialPrefetching` enabled, `basePath` is empty, and `app/api/extract/route.server.ts` is picked up as `POST /api/extract` through `pageExtensions` (the static Pages build leaves that file out).

- **Vercel:** push the repo, import it at [vercel.com/new](https://vercel.com/new), and deploy with the default settings. No environment variables are required. The extraction route exports `maxDuration = 20`; it needs the Node.js runtime (the default) and outbound HTTPS.
- **Any Node host / VPS / container platform:** run `npm ci`, `npm run build`, then `npm start` with `PORT` set by the host. Put a TLS-terminating reverse proxy in front of it. Set `NEXT_PUBLIC_SITE_URL` (for example `https://typewright.example`) so social-card and metadata URLs point at the public domain.

The site ships with Open Graph/Twitter metadata (`public/og.png`), a web app manifest (`public/manifest.webmanifest`), `robots.txt` and an SVG favicon (`app/icon.svg`). Metadata links and the manifest use base-path-aware URLs so they resolve correctly both at the domain root and under `/typing-test/`.

## Sound credits

| Pack | Voicing | Credit |
| --- | --- | --- |
| NK Cream (`nk-cream`) | Deep, milky linear thock | Sound pack by **Jinwooisme** |
| Kailh Box White (`kailh-box-white`) | Bright, crisp click-bar snap | Sound pack by **edy** |
| Glorious Panda (`glorious-panda`) | Round, tactile, low resonance | Sound pack by **Aksh Aggarwal** |
| Walnut thock (`walnut`) | Deep, rounded thock | Typewright original sample and synthesis |
| Graphite click (`graphite`) | Bright, sharp click | Typewright original synthesis |
| Typewriter strike (`typewriter`) | Metallic strike, heavy spacebar | Typewright original synthesis |
| Chalk tap (`chalk`) | Soft, short chiclet tap | Typewright original synthesis |

The imported packs are served as local static audio from `public/sounds/` — no third-party audio hosts are contacted at runtime. The Typewright originals are synthesised in the browser with the Web Audio API (Walnut adds an embedded sample). Each sound pack is a fixed choice in Practice and is not overwritten by Builder previews or by **Use in practice**; **Use this sound too** is the explicit opt-in.

## How link extraction works

On server-hosted builds, `POST /api/extract` (served from `app/api/extract/route.server.ts`; not included in the static GitHub Pages export) accepts `{ "url": "https://..." }` (JSON body, 4 KB limit) and returns:

```json
{
  "ok": true,
  "title": "…",
  "byline": "…",
  "siteName": "…",
  "text": "…",
  "wordCount": 1200,
  "truncated": false,
  "method": "readability",
  "url": "https://final-url-after-redirects",
  "requestedUrl": "https://what-you-pasted"
}
```

Failures return `{ "ok": false, "code": "…", "message": "…" }` with codes such as `INVALID_URL`, `UNSAFE_URL`, `BLOCKED`, `HTTP_ERROR`, `TIMEOUT`, `TOO_LARGE`, `UNSUPPORTED_CONTENT` and `TOO_SHORT`.

Key implementation files:

- `lib/extract/url-safety.ts` — URL normalisation and public-IP checks (IPv4, IPv6, IPv4-mapped IPv6).
- `lib/extract/fetch-article.ts` — DNS pre-flight checks, a custom undici dispatcher that validates every resolved address at connect time, manual redirect revalidation, timeouts and size limits.
- `lib/extract/readable.ts` — Readability extraction with a semantic fallback and 240–20,000 character bounds.

## Project layout

```
app/                     App Router pages (/, /builder), layout + metadata, globals, icon, server-only API route (route.server.ts)
components/builder/      KeyboardBuilder client UI (controls, key paint map, spec sheet, PNG export)
components/typing/       Workspace, passage/results card, stats bar, source panel, sound controls
components/ui/           Shared shadcn/Base UI primitives, header SiteTabs, MechanicalKeyboard wrapper, CSS fallback keyboard
components/ui/keyboard3d/  R3F scene, procedural geometry, procedural textures, legend atlas, shared types
content/books.ts         Library of public-domain excerpts
hooks/                   Typing controller, preferences store, Builder build store, media-query helper
lib/keyboard/            Models, layouts, sound packs, switches, Builder build logic, audio engine, bundled sample
lib/extract/             Server-side article extraction and SSRF protections
lib/site-path.ts         Base-path helpers for sub-path static hosting (GitHub Pages)
lib/typing/              Typing reducer and stats, grapheme helpers, passage model
public/                  Sounds, og.png, manifest.webmanifest, robots.txt, .nojekyll
scripts/                 Full-book build script
tests/                   Vitest unit tests
.github/workflows/ci.yml            Lint, typecheck, tests, server build and Pages export build on push/PR
.github/workflows/deploy-pages.yml  Builds the static export and publishes it to GitHub Pages
next.config.ts           Conditional static export / basePath for GitHub Pages; server config otherwise
```

## Tests and checks

```bash
npm test           # Vitest unit tests (engine, text, URL safety, extraction, keyboard/build/switch/texture/legend logic)
npm run typecheck  # next typegen && tsc --noEmit (generates Next.js route types first)
npm run lint       # ESLint
npm run build      # production build
```

CI runs all four on every push and pull request, then runs the GitHub Pages static export build (`GITHUB_PAGES=1`) as a final check.

Passages are sourced from Project Gutenberg. The imported sound packs are credited above; the Typewright original finishes and all 3D geometry and textures are generated in the browser.
