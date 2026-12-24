# Architecture & Design Decisions

## ADR-001: Commit to Zone 1 Watercolor Workbench and Amputate Strata 1–3
- **Context:** The repository accumulated 4 overlapping prototypes (Clock Tower Ascent, Open-World Clockwork Town, Macro Valley, and Zone 1 Watercolor Workbench). `isGym` was hardcoded `true`, leaving 2,103 LOC of unreachable code and breaking the Victory path.
- **Decision:** Delete `clockworkTown.js`, `collectibles.js`, `macroWorld.js`, `SpiderRig.js`, and Clock Tower hazards from `CollisionWorld.js`. Gate `mechanicsGym.js` behind `import.meta.env.DEV` dynamic import so production only ships Zone 1 Workbench.
- **Consequence:** Smaller bundle, truthful README/HUD/overlays, and one clear vertical-slice finish line.

## ADR-002: Pure Zone 1 Progression & Boundary Contract (`src/world/zone1Logic.js`)
- **Context:** `zone1Workbench.js` previously reached into `window.__SPINDLE__.spider` to catch the player at the open window, and had no Victory trigger.
- **Decision:** Extract `evaluateZone1Milestones`, `isZone1VictoryReached`, and `clampExteriorWindowBoundary` into `src/world/zone1Logic.js` and invoke them explicitly from `src/main.js`.
- **Consequence:** Zero global debug coupling in gameplay logic, and Zone 1 completion & sill clamping are unit-tested under Vitest.

## ADR-003: Defer `SpiderController` FSM Split & WebP/GLB Asset Lock to Sprints 2–3
- **Context:** `SpiderController.js` (2,350+ LOC) and `vite-plugin-singlefile` + 4.8 MB raw PNGs remain technical debt.
- **Decision:** Keep Sprint 1 strictly scoped to dead-code removal, Zone 1 loop closure, docs, and CI test scaffolding so Sprint 2's FSM refactor runs with an automated safety net already in place.

## ADR-004: Explicit `SpiderStateMachine` + Focused Locomotion Modules + TS/ESLint CI Gate
- **Context:** `SpiderController.js` (2,343 LOC) mixed 10 locomotion states, camera projection, grapple physics, rappel sway, targeted pounce visuals, and HUD DOM updates in one minified file, while CI only ran Vitest and Vite build without static type checking or linting.
- **Decision:** Introduce strict TypeScript (`tsconfig.json` with `allowJs: true`, `noEmit: true`) and ESLint 9 flat config gated in `npm run check` and GitHub Actions. Implement `SpiderStateMachine.ts` as the single source of truth for Spindle's 10-state traversal priority, split physics/verbs into `src/spider/locomotion/*`, and keep `SpiderController.js` as a clean orchestrator (~860 LOC, down from 2,343 LOC) preserving 100% backwards-compatible public APIs.
- **Consequence:** Every core locomotion transition is unit-tested in Node Vitest, future features can be authored directly in `.ts`, and `CollisionWorld`, `FollowCamera`, and `SpiderController` are fully de-minified and lint-enforced.

## ADR-005: Multi-Chunk Caching, WebP Watercolor Compression, Manifest-Gated GLBs & CI Budgets
- **Context:** `vite-plugin-singlefile` inlined ~1 MB of JS/CSS into `dist/index.html` (defeating browser caching), raw PNG watercolor textures cost 4.72 MB, and 7 unshipped `.glb` slots issued 404 fetches on every load.
- **Decision:** Remove `vite-plugin-singlefile` and split `three` into a `three-vendor` chunk; convert all 11 watercolor textures to WebP (481 KB total); ship the first 2 verified binary `.glb` props (`balance_scale.glb` with animated pivot/pan nodes and `mantel_clock.glb`) via `scripts/buildHeroModels.mjs`; gate `loadStorybookModel` fetches on `src/world/heroModelManifest.js`; gate `[DBG]` behind `DEV || ?debug=1` with live `renderer.info` telemetry; and enforce all size/format ceilings in CI via `npm run budget`.
- **Consequence:** ~90% smaller texture transfer, zero 404 model fetches, clean production HUD, repeatable GLB asset authoring, and automatic CI failures if future assets exceed mobile budgets.

## ADR-006: Fuse Mandatory Story Memories into a 3-Wing Contraption Chain + 10 Hidden Golden Silk Spools (`v0.6.0`)
- **Context:** Playtest review of `v0.5.0` revealed three fun-factor gaps: the 3 Memory lines felt like optional floating coins despite carrying the core story, the single 1-weight Balance Scale puzzle sat 4.5 m from its pan and resolved in seconds, and major built landmarks (Sunken Drawer, Mantel Clock gears, Teacup, Calipers, Gooseneck Lamp, Upper Shelves) had no gameplay purpose.
- **Decision:** Require **3 Brass Counterweights** on the Apothecary Balance Scale (`requiredBlocks: 3`, `allowSpiderWeight: false`, with non-overlapping radial pan slots), scatter them across **3 distinct wings** (Sunken Drawer Hoist, Mantel Clock Gear Arch Drop, High Canopy Gooseneck Lamp Drop), fire one mandatory **Story Memory** as each wing's lever activates, add a tactile Pocket Watch chime micro-delight, and tuck **10 sculpted Golden Silk Spools** (`style: 'spool'`) into nooks/crannies across the room (`MASTER WEAVER` Victory badge).
- **Consequence:** Every player experiences the full story arc, interacts with all major room landmarks using every core traversal verb, and completionists get a genuine 10-spool exploration hunt across every corner of the workbench.

## ADR-007: Complete 4-Zone Campaign via Lazy ES Chunks, Shared `zoneKit`, and 7/7 Binary Hero GLBs (`v1.0.0`)
- **Context:** After locking Zone 1 (`v0.6.1`, equalized scale physics, and cinematic *Spider-Man*-style camera), expanding into Zones II–IV risks bloating initial mobile load times and duplicating collision/enclosure/disposal boilerplate.
- **Decision:** Centralize metadata and dynamic `import()` loaders in `src/world/zoneRegistry.js`; extract reusable builder primitives, airtight enclosure checks, wind updraft volumes, and safe disposal into `src/world/zoneKit.js`; add `clear()` hooks on `CollisionWorld` and `PuzzleSystem` plus tagged cleanup in `applyStorybookAtmosphere()`; ship all remaining 5 Zone 1 `.glb` props (`826.2 KB` total across 7 verified models); and expose a clean Title Zone Selector (`I–IV`), Next Zone progression, Photo Mode (`P`), per-zone ambience, and the Zone IV Great Bell Noon Finale.
- **Consequence:** Main entry JS chunk actually *shrank* (`298.5 KB → 273.1 KB`) while adding 3 full handcrafted zones totaling just `81.4 KB` of lazy chunks, **12 Story Memories**, and **40 Golden Silk Spools**.
