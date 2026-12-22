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
