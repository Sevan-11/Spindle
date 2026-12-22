# SPINDLE — Game Progress Log

- **Current Phase:** Sprint 2 Complete (Core De-minification, TS/ESLint Gates & `SpiderController` FSM Refactor) → Ready for Sprint 3 (Asset & Mobile Performance Lock)
- **Last Updated:** 2026-12-22

## Completed in Sprint 2
- Added TypeScript (`tsc --noEmit`) and ESLint 9 flat-config (`eslint .`) quality gates to `package.json` (`npm run check`) and `.github/workflows/deploy.yml`.
- De-minified `src/physics/CollisionWorld.js` (shared `_intersectSlabs` helper, zero single-letter variables) and `src/camera/FollowCamera.js` (Node-safe viewport defaults, updated `updateVictoryOrbit` framing for the sunlit eastern sill).
- Extracted the 2,343-line `src/spider/SpiderController.js` monolith into an explicit 10-state TypeScript [`SpiderStateMachine`](../src/spider/SpiderStateMachine.ts) plus focused modules under `src/spider/locomotion/`:
  - `constants.js`, `groundedLocomotion.js`, `airborneLocomotion.js`, `grappleLocomotion.js`, `rappelLocomotion.js`, `pounceAndSilk.js`.
- Expanded Vitest suite from 8 to 18 unit tests (`tests/spiderStateMachine.test.ts`, `tests/spiderController.test.js`, `tests/followCamera.test.js`, and expanded `tests/collisionWorld.test.js`).

## Completed in Sprint 1
- Deleted 2,103 LOC of unreachable legacy code (`clockworkTown.js`, `collectibles.js`, `macroWorld.js`, `SpiderRig.js`) and Clock Tower Stratum 1 relics.
- Dev-gated `mechanicsGym.js` via `import.meta.env.DEV` dynamic import (`?gym=1` in dev only).
- Rewrote `src/main.js`, removed `window.__SPINDLE__` gameplay coupling from `zone1Workbench.js` and `Hud.js`, aligned UI copy with **Zone 1: The Clockmaker's Workbench**, and wired Zone 1 milestone toasts + Victory screen.
- Added living `docs/` and initial Vitest + CI test gate.

## Next Single Task (Sprint 3)
- Drop `vite-plugin-singlefile` for clean chunk caching, compress `public/assets/watercolor/*.png` (4.8 MB) to WebP (< 1.2 MB), source/verify hero `.glb` props (`balance_scale.glb`, `mantel_clock.glb`), and lock mobile FPS/draw-call budgets.
