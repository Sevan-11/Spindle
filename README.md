# SPINDLE — Zone 1: The Clockmaker's Workbench (`v0.6.0`)

A mobile-first 3D watercolor macro-scale adventure built with Three.js. Play as a tiny jumping spider waking inside a sunlit Victorian clockmaker's workshop—explore all three wings of the workbench (**Sunken Drawer Hoist**, **Mantel Clock Gears**, and **High Gooseneck Lamp**), uncover the Clockmaker's **3 Story Memories**, free all **3 brass counterweights** to progressively tip the apothecary balance scale (`1/3 → 2/3 → 3/3`), hunt down **10 hidden Golden Silk Spools** tucked into nooks and crannies, and open the casement window overlooking the painted valley.

## Live Playable Demo (`v0.6.0` Vertical Slice)

- **Play Now:** **https://sevan-11.github.io/Spindle/**
- **Dev Telemetry Mode:** Append `?debug=1` for live FSM state, FPS, WebGL draw calls, triangles, and collider wireframes.
- **External Playtest Protocol:** See [docs/PLAYTEST_GUIDE.md](docs/PLAYTEST_GUIDE.md).

## Development & Verification

```bash
npm install
npm run dev          # Local Vite dev server (append ?gym=1 for dev-only Mechanics Gym)
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm run lint         # ESLint 9 flat-config check across core modules & tests
npm run test         # Vitest unit & integration test suite
npm run build        # Typecheck + multi-chunk production build
npm run budget       # Verify dist/ chunk sizes, WebP textures (<1.2 MB), and binary GLBs
npm run check        # Full CI quality gate (typecheck + lint + test + build + budget)
npm run models:build # Regenerate binary hero .glb assets under public/assets/models/zone1/
npm run preview      # Preview production build locally
```

## Controls

| Action | Desktop | Touch / Mobile |
| --- | --- | --- |
| **Scuttle & Wrap 360°** | `WASD` / Arrows + Drag Mouse | Left Thumbstick + Drag View |
| **Sprint** | Hold `Shift` | Push Thumbstick to outer rim |
| **Jump / Swing Launch** | `Space` | Tap `JUMP` |
| **Web-Swing, Zip & Silk Pull** | Hold `E` to Swing · Tap `E` to Zip / Pull weights & latches | Hold `SWING` to Swing · Tap `ANCHOR` to Pull |
| **Cut Silk / Strands** | `X` | Hold `ANCHOR` while tethered |
| **Hunter's Focus** | `Q` | Tap `FOCUS` button |
| **Pause** | `Esc` | Pause button |

## Architecture & Project Structure

- `docs/` — Living design lock (`ONE_PAGER.md`), sprint milestones (`MILESTONES.md`), architecture decisions (`DECISIONS.md`), progress log (`GAME_PROGRESS.md`), external playtest guide (`PLAYTEST_GUIDE.md`), and deferred backlog (`IDEAS_BACKLOG.md`).
- `index.html` — Application shell, horology overlays, and responsive Zone 1 HUD.
- `src/main.js` — Renderer (`ACESFilmicToneMapping`, `RoomEnvironment` IBL, selective HDR bloom, mobile DPR cap), loop, Zone 1 milestone toasts, and victory wiring.
- `src/spider/` — Articulated `HeroSpindle` rig, explicit TypeScript `SpiderStateMachine.ts`, `SpiderController.js` orchestrator, and modular locomotion files under `src/spider/locomotion/`.
- `src/world/` — `zone1Workbench.js`, pure `zone1Logic.js`, `PuzzleSystem.js`, `workshopProps.js`, and `heroModelManifest.js`.
- `src/render/` — `watercolorToolkit.js` (custom Ghibli-inspired watercolor shading, ink outlines, curved vista, hybrid `.glb` loader) and `staticBatcher.js` (material-grouped static mesh & ink-edge batching).
- `src/physics/CollisionWorld.js` — Spatial-hash accelerated AABB, OBB, rotating gear, and silk bridge collision.
- `public/assets/` — Compressed WebP watercolor textures (`481 KB` across 11 files) and verified binary glTF 2.0 hero props (`balance_scale.glb`, `mantel_clock.glb`).
- `scripts/` — `buildHeroModels.mjs` (glTF exporter) and `checkBudgets.mjs` (automated CI asset/chunk budget gate).
- `tests/` — Vitest suites covering FSM transitions, spider locomotion, follow camera, collision physics, puzzle mechanics, settings persistence, asset/GLB integrity, and full Zone 1 vertical-slice playthrough.
