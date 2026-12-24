# SPINDLE — The Clockmaker's Journey (`v1.0.0`)

A mobile-first 3D watercolor macro-scale adventure built with Three.js. Play as Spindle, a tiny jumping spider journeying across **4 handcrafted zones**, uncovering **12 mandatory Story Memories**, gathering **40 hidden Golden Silk Spools**, and restoring the **Frozen Clock Tower** so the Great Bell strikes **XII** again.

## Live Playable Game (`v1.0.0` Full Campaign)

- **Play Now:** **https://sevan-11.github.io/Spindle/**
- **Direct Zone Launch:** Append `?zone=1`, `?zone=2`, `?zone=3`, or `?zone=4` to jump straight into any zone.
- **Dev Telemetry Mode:** Append `?debug=1` for live FSM state, FPS, WebGL draw calls, triangles, and collider wireframes.

## The Four Zones

| Zone | Title | Signature Mechanics | Story Memories | Collectibles |
| --- | --- | --- | --- | --- |
| **I** | **The Clockmaker's Workbench** (`morning`) | 3-Wing Contraption Chain (Sunken Drawer Hoist, Mantel Clock Gears, Gooseneck Lamp Drop) + 3-weight Apothecary Balance Scale + Casement Window escape (`7/7` binary `.glb` hero props) | I – III | 10 Golden Silk Spools |
| **II** | **The Garden Trellis** (`golden`) | Copper Watering Can valve & floating cork lift, swaying Wind Chime Arbor, Pergola Lantern release, Millpath Gate | IV – VI | 10 Golden Silk Spools |
| **III** | **The Valley Windmill** (`dawn`) | **Live Updraft Wind Columns**, rotating oak crown & sail bevel gears, grain-sack hoist, Belfry Skyway Shutter | VII – IX | 10 Golden Silk Spools |
| **IV** | **The Frozen Clock Tower** (`dusk` → `golden` Noon!) | Giant translucent `XII` dial (`11:59 → 12:00`), swinging brass pendulum, 3 glowing Escapement Rings, **Great Bronze Bell Noon Finale** | X – XII | 10 Golden Silk Spools |

## Development & Verification

```bash
npm install
npm run dev          # Local Vite dev server (append ?gym=1 for dev-only Mechanics Gym)
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm run lint         # ESLint 9 flat-config check across core modules & tests
npm run test         # Vitest unit & integration test suite (37 tests)
npm run build        # Typecheck + multi-chunk lazy-zone production build
npm run budget       # Verify dist/ chunk sizes, WebP textures (<1.2 MB), and all 7 binary GLBs
npm run check        # Full CI quality gate (typecheck + lint + test + build + budget)
npm run models:build # Regenerate all 7 binary hero .glb assets under public/assets/models/zone1/
npm run preview      # Preview production build locally
```

## Controls

| Action | Desktop | Touch / Mobile |
| --- | --- | --- |
| **Scuttle & Wrap 360°** | `WASD` / Arrows + Drag Mouse | Left Thumbstick + Drag View |
| **Sprint** | Hold `Shift` | Push Thumbstick to outer rim |
| **Jump / Swing Launch** | `Space` | Tap `JUMP` |
| **Web-Swing, Zip & Silk Pull** | Hold `E` to Swing · Tap `E` to Zip / Pull latches & weights | Hold `SWING` to Swing · Tap `ANCHOR` to Pull |
| **Cut Silk / Strands** | `X` | Hold `ANCHOR` while tethered |
| **Hunter's Focus** | `Q` | Tap `FOCUS` button |
| **Photo Mode** | `P` (drag to orbit, `P`/`Esc` to exit) | Pause → `PHOTO MODE` |
| **Pause** | `Esc` | Pause button |

## Architecture & Project Structure

- `src/world/zoneRegistry.js` — Single source of truth for Zones I–IV with lazy dynamic ES chunk loading.
- `src/world/zoneKit.js` — Shared world builder primitives, airtight box enclosure enforcer, updraft wind columns, and clean world disposal.
- `src/world/zone1Workbench.js` / `zone2Garden.js` / `zone3Windmill.js` / `zone4ClockTower.js` — The four handcrafted worlds + pure decoupled `*Logic.js` modules.
- `src/world/heroModelManifest.js` + `scripts/buildHeroModels.mjs` — All **7/7** Zone 1 binary `.glb` hero props (`826.2 KB` total).
- `src/camera/FollowCamera.js` — Cinematic *Spider-Man*-style third-person camera (velocity look-ahead, lower-third swing framing, elastic lag, subtle turn banking, wall-crawl peel-off, landing bounce/micro-trauma, lateral side-peek).
- `src/spider/` — Articulated `HeroSpindle` rig, TypeScript `SpiderStateMachine.ts`, and modular locomotion modules.
- `src/state/SettingsStore.js` — Persistent multi-zone campaign progress (unlocked zones, per-zone best times, 40 spools, 12 memories, campaign completion).
- `src/audio/AudioEngine.js` — Procedural Web Audio synthesizer with per-zone ambience, shimmering wind chimes, and the Great Bell Noon Finale carillon.
- `src/ui/` — `DemoShell.js` (Title Zone Selector `I–IV`, Pause + Photo Mode, Zone-Aware Victory & Finale rollup) and `Hud.js`.
- `tests/` — **37 Vitest tests** covering all 4 zones, wind draft physics, room enclosures, FSM transitions, camera feel, puzzles, asset/GLB integrity, and persistence.
