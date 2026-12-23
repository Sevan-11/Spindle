# SPINDLE — Game Progress Log

- **Current Phase:** Sprint 6 Complete — **Pre-Playtest Room Seal & Visual Polish (`v0.6.1`)**
- **Last Updated:** 2026-12-23

## Completed in Sprint 6 (`v0.6.1` — Room Seal & Visual Polish)
- **Airtight Room Enclosure:** Tightened `collisionWorld.shaftBounds`, converted the South wall, corner pilasters, and timber ceiling into solid `noEdgeWrap` colliders, added `noEdgeWrap: true` to all fixed casement jambs/mullions/transoms/glass panes, and wired `enforceRoomEnclosure()` in `zone1Logic.js` so the opened Casement Window is the sole exit from the workshop.
- **Mantel Clock Cavity & Arch Colliders:** Added `DoubleSide` materials and thickened the recessed oak backplate in `mantel_clock.glb` (and fallback) so interior cavity walls never vanish from backface culling; replaced the oversized rectangular crown collider with 3 arch-conforming stepped tiers.
- **Visual Craft Pass:**
  - **Pull Latches:** Upgraded `PuzzleSystem.addPullLever` to a Victorian cast-iron & brass escutcheon backplate with corner rivets, vertical guide slot, turned pivot collar, tapered crank arm, and double-bevel pull ring.
  - **Balance Scale Leveling:** Added `shape: 'circle'` inlaid brass pan liner, added a graduated fulcrum pointer arc and flush `dropLen: 5.96` in `balance_scale.glb`, synchronized the moving brass dish, circular pressure plate, and walkable pan collider via `computeScaleSouthPanPose()`, and built a 4-step cedar & brass West loading ramp.
  - **Weight Lifts:** Upgraded Wing 1 into a brass elevator cage with gallows crossbar, spinning pulley sheaves, and live shortening cables; Wing 2 into a brass drop-chute with an animated hinged retainer gate; Wing 3 into a dome-rim pulley clamp with an articulated twin-jaw brass caliper clasp.
  - **Gooseneck Lamp Shade:** Rebuilt with a fluted brass top vent chimney, swivel knuckle ferrule, smooth double-walled antique brass dome, warm glowing cream-enamel inner reflector dome (zero apex hole), and turned brass Edison socket seating the glowing bulb cleanly inside the shade.

## Completed in Sprint 5 (`v0.6.0` — Fun Pass)
- Replaced the trivial 1-weight puzzle + 3 optional Echo coins with a **3-Wing Interlocking Contraption Chain** across the entire workbench:
  - **Wing 1 (Sunken Drawer):** Animated brass hoist platform & one-shot pull lever lifting Counterweight #1 from the sunken drawer to the desk + **Story Memory I**.
  - **Wing 2 (Mantel Clock Gears):** High clock-arch release lever (reached via the 2 live rotating brass gears) dropping Counterweight #2 onto the desk + **Story Memory II**.
  - **Wing 3 (High Canopy Gooseneck Lamp):** Lamp rim pull lever (reached via Teacup / Pegboard / Calipers / Shelf) dropping Counterweight #3 through the sunbeam + **Story Memory III**.
- Upgraded `PuzzleSystem.js` to support multi-weight pressure plates (`requiredBlocks: 3`, `allowSpiderWeight: false`, radial non-overlapping slot settling), held/releasable counterweights, one-shot levers, and sculpted Golden Silk Spool collectibles (`style: 'spool'`).
- Animated the live `balance_scale.glb` crossbeam progressively (`0/3 → 1/3 → 2/3 → 3/3 LEVEL`) with matching HUD pill (`⚖ 0/3 · ✦ 0/10`) and progressive toasts.
- Tucked **10 hidden Golden Silk Spools** across hard-to-reach nooks & perches (`MASTER WEAVER` Victory badge) and added the Pocket Watch escapement chime micro-delight.
- Upgraded `tests/zone1VerticalSlice.test.js` to exercise the entire 3-wing chain, 3 mandatory memories, 3-weight scale, and 10 Golden Silk Spools.

## Completed in Sprints 1–4
- **Sprint 4 (`v0.5.0`):** Desktop/mobile UX polish (`E`-release fix, `Escape`, arrival toast, de-minified `DemoShell` & `SettingsStore`), E2E + persistence tests, `PLAYTEST_GUIDE.md`.
- **Sprint 3:** Multi-chunk Vite caching, WebP watercolor compression (-90.1%), first 2 binary `.glb` hero props (`balance_scale.glb`, `mantel_clock.glb`), `staticBatcher.js` (-47.5% draw calls), CI `npm run budget`.
- **Sprint 2:** TypeScript + ESLint CI gates, de-minified `CollisionWorld` & `FollowCamera`, modular `SpiderStateMachine.ts` + 6 locomotion modules.
- **Sprint 1:** Deleted 2,103 LOC legacy code, dev-gated `mechanicsGym.js`, aligned Zone 1 Victory loop & living docs.
