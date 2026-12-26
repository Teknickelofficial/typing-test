# Typewright

**Read it. Type it. Build it.** Typewright is a typing-practice website with a customisable 3D keyboard studio.

Paste an article link or pick one of 20 public-domain book excerpts, then practise typing it on a high-fidelity 3D mechanical keyboard: sculpted PBT keycaps, a machined case with a recessed switch plate, knurled rotary knobs and switches you can actually see in cutaway view. Seven switch feels are voiced by seven local sound packs. The **Keyboard Builder** (`/builder`) lets you design the board itself — layout, case shape and finish, keycap profile, legends, colours, individual key paints and switches — and take it straight into practice.

Everything runs in the browser. There are no accounts, no database and no third-party requests.

## What's in the website

### Practice (`/`)

- **Two sources of practice text**
  - **Books** — 10 public-domain books from Project Gutenberg, two excerpts each.
  - **From a link** — paste a public article URL and Typewright extracts the main article text on the server with Mozilla Readability + JSDOM.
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
- The extraction endpoint validates URLs and blocks private/loopback/link-local addresses at both the DNS and socket layers, re-checks every redirect, caps response size at 2 MB and gives up after 10 seconds. It does not bypass logins, paywalls or bot blocks.
- The 3D scene fetches nothing external: textures are generated procedurally and the environment map is rendered locally from lightformers.

## App vs. website

Typewright is a **website**, not a downloadable desktop or mobile app: there is nothing to install, no Electron/native shell and no app-store listing. It is a standard Next.js web application with one small server route (`POST /api/extract`) for article extraction; everything else — typing engine, sound synthesis, 3D rendering and the Builder — runs client-side in the browser. It can be added to a phone's home screen (web app manifest at `/manifest`), and it is hosted like any Next.js site (Vercel, a VPS, a container).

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

The site is a standard Next.js app with one server-rendered API route (`POST /api/extract`), so it can be hosted like any Next.js website.

- **Vercel (simplest):** push this folder to a Git repository, import it at [vercel.com/new](https://vercel.com/new), and deploy with the default settings. No environment variables are required. The extraction route exports `maxDuration = 20`; it needs the Node.js runtime (the default) and outbound HTTPS.
- **Any Node host / VPS / container platform:** run `npm ci`, `npm run build`, then `npm start` with `PORT` set by the host. Put a TLS-terminating reverse proxy in front of it.
- **Optional:** set `NEXT_PUBLIC_SITE_URL` (for example `https://typewright.example`) so social-card and metadata URLs point at the public domain.

The page ships with Open Graph/Twitter metadata (`public/og.png`), a web app manifest (`/manifest`), `robots.txt` and an SVG favicon (`/icon.svg`).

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

`POST /api/extract` accepts `{ "url": "https://..." }` (JSON body, 4 KB limit) and returns:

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
app/                     App Router pages (/, /builder), layout + metadata, globals, manifest, robots, icon, /api/extract
components/builder/      KeyboardBuilder client UI (controls, key paint map, spec sheet, PNG export)
components/typing/       Workspace, passage/results card, stats bar, source panel, sound controls
components/ui/           Shared shadcn/Base UI primitives, header SiteTabs, MechanicalKeyboard wrapper, CSS fallback keyboard
components/ui/keyboard3d/  R3F scene, procedural geometry, procedural textures, legend atlas, shared types
content/books.ts         Library of public-domain excerpts
hooks/                   Typing controller, preferences store, Builder build store, media-query helper
lib/keyboard/            Models, layouts, sound packs, switches, Builder build logic, audio engine, bundled sample
lib/extract/             Server-side article extraction and SSRF protections
lib/typing/              Typing reducer and stats, grapheme helpers, passage model
public/                  Sounds, og.png, manifest icons
scripts/                 Full-book build script
tests/                   Vitest unit tests
.github/workflows/ci.yml Lint, typecheck, tests and production build on push/PR
```

## Tests and checks

```bash
npm test           # Vitest unit tests (engine, text, URL safety, extraction, keyboard/build/switch/texture/legend logic)
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
npm run build      # production build
```

CI runs all four on every push and pull request.

Passages are sourced from Project Gutenberg. The imported sound packs are credited above; the Typewright original finishes and all 3D geometry and textures are generated in the browser.
