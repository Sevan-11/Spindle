# SPINDLE — Game Progress Log

- **Current Phase:** Sprint 4 Complete — **Zone 1 Vertical Slice (`v0.5.0`) Shipped & Playtest-Ready** → Next: External 3–5 Player Playtest & Zone 2 Greenlight Gate
- **Last Updated:** 2026-12-22

## Completed in Sprint 4 (`v0.5.0`)
- Fixed desktop `E`-release edge case in `Hud.js` where a short tap could skip `onSwingUp()` if `triggerWebZip()` returned `false`, and hardened `Escape` key handling.
- Cleared stale milestone toasts on Restart / Title transitions, added the Zone I arrival toast after the entry glide, and removed the last leftover `"beam sides"` string from `index.html`.
- De-minified `src/ui/DemoShell.js` and `src/state/SettingsStore.js` (with injectable storage for Node tests) and added both to ESLint.
- Added end-to-end Zone 1 vertical-slice integration tests (`tests/zone1VerticalSlice.test.js`) and `tests/settingsStore.test.js` (**25 passing Vitest tests across 9 suites**).
- Authored `docs/PLAYTEST_GUIDE.md`, refreshed `README.md`, bumped `package.json` to **`0.5.0`**, and verified both desktop (`1280×720`) and mobile portrait (`390×844`) live WebGL builds.

## Completed in Sprints 1–3
- **Sprint 3:** Multi-chunk Vite caching (`971.7 KB → 34.1 KB` HTML shell + cached `three-vendor`), WebP texture compression (`4.72 MB → 481.1 KB`, -90.1%), first 2 real binary `.glb` hero props (`balance_scale.glb` + `mantel_clock.glb`) with `heroModelManifest.js`, `staticBatcher.js` (`520 → 273` draw calls, -47.5%), gated `[DBG]` telemetry, and CI `npm run budget`.
- **Sprint 2:** Strict TypeScript (`tsc --noEmit`) + ESLint 9 CI gates, de-minified `CollisionWorld.js` & `FollowCamera.js`, and modular `SpiderStateMachine.ts` + 6 focused locomotion modules replacing the 2,343-line `SpiderController.js` monolith.
- **Sprint 1:** Deleted 2,103 LOC of unreachable legacy code, dev-gated `mechanicsGym.js`, removed `window.__SPINDLE__` gameplay coupling, aligned Zone 1 UI/Victory loop, and added living `docs/` + Vitest CI gate.

## Next Single Task (Post-`v0.5.0`)
- Share https://sevan-11.github.io/Spindle/ with 3–5 external testers using `docs/PLAYTEST_GUIDE.md`, log friction points, and decide on Zone 1.1 polish vs. Zone 2 greenlight.
