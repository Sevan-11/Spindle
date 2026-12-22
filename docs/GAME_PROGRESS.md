# SPINDLE — Game Progress Log

- **Current Phase:** Sprint 1 Complete (Surgical Cleanup & Zone 1 Loop Closure) → Ready for Sprint 2 (`SpiderController` FSM + De-minification)
- **Last Updated:** 2026-12-22

## Completed in Sprint 1
- Deleted 2,103 LOC of unreachable legacy code (`clockworkTown.js`, `collectibles.js`, `macroWorld.js`, `SpiderRig.js`).
- Removed Clock Tower Stratum 1 relics (`pendulumHazard`, `checkPendulumHit`, `towerUnlocked`, `belfryNorthParapet`) from `CollisionWorld.js` and `SpiderController.js`.
- Dev-gated `mechanicsGym.js` via `import.meta.env.DEV` dynamic import (`?gym=1` in dev only).
- Rewrote `src/main.js` with clean, readable identifiers and removed `window.__SPINDLE__` coupling from `zone1Workbench.js`.
- Aligned `index.html`, `DemoShell.js`, `Hud.js`, and `README.md` with **Zone 1: The Clockmaker's Workbench**.
- Wired Zone 1 milestone toasts (`SCALE BALANCED` → `WINDOW OPEN`) and **Zone 1 Complete (`BEYOND THE CASEMENT`)** victory screen displaying run time, Echoes (`X / 3`), and slips.
- Added Vitest unit tests (`tests/zone1Logic.test.js`, `tests/collisionWorld.test.js`, `tests/puzzleSystem.test.js`) and gated GitHub Actions CI on `npm run test`.

## Next Single Task (Sprint 2)
- De-minify `CollisionWorld.js` & `FollowCamera.js`, then refactor `SpiderController.js` into mutually exclusive FSM state modules (`GroundedState`, `AirborneState`, `SwingState`, `ZipState`, `PounceState`) with unit tests on every transition.
