# SPINDLE — Game Progress Log

- **Current Phase:** Sprint 3 Complete (Asset & Mobile Performance Lock) → Ready for Sprint 4 (Ship Zone 1 Vertical Slice `v0.5` & Playtest)
- **Last Updated:** 2026-12-22

## Completed in Sprint 3
- Dropped `vite-plugin-singlefile` in `vite.config.js` and separated `three` into a cached `three-vendor` chunk while keeping `base: './'` for GitHub Pages subpath hosting.
- Compressed all 11 `public/assets/watercolor/*.png` textures (**4.72 MB**) into high-quality `.webp` (**481 KB**, 90.1% size reduction, alpha preserved on `ivy_cluster.webp` and `watercolor_mote.webp`).
- Authored repeatable glTF 2.0 exporter (`scripts/buildHeroModels.mjs`) and shipped the first 2 real binary `.glb` hero props:
  - `public/assets/models/zone1/balance_scale.glb` (219.9 KB, with named `BalanceScaleBeamPivot` / `BalanceScaleNorthPan` / `BalanceScaleSouthPan` nodes rebound on load in `zone1Workbench.js`).
  - `public/assets/models/zone1/mantel_clock.glb` (234.1 KB, framed around the two live rotating brass gears).
- Added `src/world/heroModelManifest.js` so `loadStorybookModel()` skips network fetches for unshipped fallback slots (zero 404 console/network spam).
- Added `src/render/staticBatcher.js` to merge static workbench meshes and `InkEdges` by material while excluding dynamic/animated subtrees — cutting live WebGL draw calls from **520 → 273 (-47.5%)** and GPU geometries from **483 → 224 (-53.6%)** with zero visual delta.
- Gated `debugHud.js` behind `DEV || ?debug=1` for a clean player HUD, added mobile viewport DPR cap (`1.25x`), enabled accurate full-frame `EffectComposer` telemetry (`renderer.info.autoReset = false`), and added `tests/assetPipeline.test.js` (22 total passing Vitest tests) + CI `npm run budget` gate.

## Completed in Sprint 2
- Added TypeScript (`tsc --noEmit`) and ESLint 9 flat-config (`eslint .`) quality gates to `package.json` and CI.
- De-minified `CollisionWorld.js`, `FollowCamera.js`, and refactored the 2,343-line `SpiderController.js` monolith into `SpiderStateMachine.ts` + 6 modular locomotion files.

## Completed in Sprint 1
- Deleted 2,103 LOC of unreachable legacy code, dev-gated `mechanicsGym.js`, removed `window.__SPINDLE__` gameplay coupling, aligned Zone 1 UI/Victory flow, and established living `docs/` + Vitest CI gate.

## Next Single Task (Sprint 4)
- Run desktop & mobile playtest pass on the Zone 1 vertical slice, polish top player friction issues, tag `v0.5.0`, and evaluate Zone 2 greenlight.
