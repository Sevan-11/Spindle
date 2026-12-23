# SPINDLE — Game Progress Log

- **Current Phase:** Sprint 5 Complete — **Zone 1 "Fun Pass" (`v0.6.0`: 3-Wing Contraption Chain, Mandatory Story Memories & 10 Golden Silk Spools)**
- **Last Updated:** 2026-12-23

## Completed in Sprint 5 (`v0.6.0` — Fun Pass)
- Replaced the trivial 1-weight puzzle + 3 optional Echo coins with a **3-Wing Interlocking Contraption Chain** across the entire workbench:
  - **Wing 1 (Sunken Drawer):** Animated brass hoist platform & one-shot pull lever lifting Counterweight #1 from the sunken drawer to the desk + **Story Memory I**.
  - **Wing 2 (Mantel Clock Gears):** High clock-arch release lever (reached via the 2 live rotating brass gears) dropping Counterweight #2 onto the desk + **Story Memory II**.
  - **Wing 3 (High Canopy Gooseneck Lamp):** Lamp rim pull lever (reached via Teacup / Pegboard / Calipers / Shelf) dropping Counterweight #3 through the sunbeam + **Story Memory III**.
- Upgraded `PuzzleSystem.js` to support multi-weight pressure plates (`requiredBlocks: 3`, `allowSpiderWeight: false`, radial non-overlapping slot settling), held/releasable counterweights, one-shot levers, and sculpted Golden Silk Spool collectibles (`style: 'spool'`).
- Animated the live `balance_scale.glb` crossbeam progressively (`0/3 → 1/3 → 2/3 → 3/3 LEVEL`) with matching HUD pill (`⚖ 0/3 · ✦ 0/10`) and progressive toasts.
- Tucked **10 hidden Golden Silk Spools** across hard-to-reach nooks & perches (`MASTER WEAVER` Victory badge) and added the Pocket Watch escapement chime micro-delight.
- Upgraded `tests/zone1VerticalSlice.test.js` to exercise the entire 3-wing chain, 3 mandatory memories, 3-weight scale, and 10 Golden Silk Spools (**25/25 Vitest tests passing**).

## Completed in Sprints 1–4
- **Sprint 4 (`v0.5.0`):** Desktop/mobile UX polish (`E`-release fix, `Escape`, arrival toast, de-minified `DemoShell` & `SettingsStore`), E2E + persistence tests, `PLAYTEST_GUIDE.md`.
- **Sprint 3:** Multi-chunk Vite caching, WebP watercolor compression (-90.1%), first 2 binary `.glb` hero props (`balance_scale.glb`, `mantel_clock.glb`), `staticBatcher.js` (-47.5% draw calls), CI `npm run budget`.
- **Sprint 2:** TypeScript + ESLint CI gates, de-minified `CollisionWorld` & `FollowCamera`, modular `SpiderStateMachine.ts` + 6 locomotion modules.
- **Sprint 1:** Deleted 2,103 LOC legacy code, dev-gated `mechanicsGym.js`, aligned Zone 1 Victory loop & living docs.
