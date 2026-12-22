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


