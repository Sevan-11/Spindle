# SPINDLE — Game Progress Log

- **Current Phase:** **v1.0.0 Full Campaign Complete — All 4 Zones, 7/7 Binary GLBs, 12 Memories, 40 Golden Silk Spools & Photo Mode**
- **Last Updated:** 2026-12-24

## Completed in v1.0.0 (Full Campaign)
- **All 7/7 Zone 1 Hero `.glb` Models:** Authored & exported `pocket_watch.glb`, `gooseneck_lamp.glb`, `teacup_saucer.glb`, `magnifying_glass.glb`, and `brass_calipers.glb` alongside `balance_scale.glb` and `mantel_clock.glb` (`826.2 KB` total, `<= 1024 KB` budget).
- **Zone II — The Garden Trellis (`golden`):** Sunlit courtyard outside the cottage window with stone birdbath, copper watering can valve + rising cork lift, wooden lattice trellis + 5 swaying brass wind chimes, high pergola lantern, wrought-iron Millpath Gate, **Memories IV–VI**, **10 Golden Silk Spools**, and airtight enclosure.
- **Zone III — The Valley Windmill (`dawn`):** Three-tier timber mill interior with **live updraft wind columns**, rotating oak crown & sail bevel gears, grain-sack hoist, **Memories VII–IX**, **10 Golden Silk Spools**, Belfry Skyway Shutter, and airtight enclosure.
- **Zone IV — The Frozen Clock Tower Finale (`dusk` → `golden` Noon Transformation!):** Colossal translucent Roman-numeral dial (`11:59 → XII:00`), living swinging brass pendulum, 3 glowing Escapement Rings, chime updrafts, **Great Bronze Bell Noon Finale** (`playNoonFinale()` carillon + sunlight transformation), **Memories X–XII**, **10 Golden Silk Spools**, and Grand Campaign Finale summary (`40 / 40` spools, `12 / 12` memories).
- **Campaign Shell & Infrastructure:** Lazy-loaded dynamic ES zone chunks (`zoneRegistry.js`, `zoneKit.js`), leak-free runtime zone switching (`CollisionWorld.clear()`, `PuzzleSystem.clear()`, atmosphere cleanup), **Title Zone Selector (`I–IV`)**, **Next Zone** progression, **Photo Mode (`P`)**, per-zone procedural ambience, and multi-zone `SettingsStore` persistence.
- **Verification:** `npm run check` passed (**37/37 Vitest tests**, `tsc --noEmit`, `eslint .`, lazy-chunk build, all asset budgets), followed by live WebGL QA across all 4 zones + Photo Mode.

## Completed in Prior Sprints (Sprints 1–6 + PRs #7–8)
- **PR #8:** Insomniac *Spider-Man*-inspired `FollowCamera` upgrade (velocity look-ahead, lower-third swing framing, elastic lag, turn banking, wall peel, trauma/bounce, lateral side-peek).
- **PR #7:** Balance scale equalized chains (`5.62u`) + 3 matching counterweights on left pan.
- **Sprint 6 (`v0.6.1`):** Airtight Zone 1 room seal, Mantel Clock `DoubleSide` cavity & arch colliders, visual polish (pull latches, scale leveling, weight lifts, gooseneck lamp shade).
- **Sprint 5 (`v0.6.0`):** Zone 1 3-Wing Contraption Chain, 3 mandatory Story Memories, 10 Golden Silk Spools.
- **Sprints 1–4 (`v0.5.0`):** Cleanup, FSM refactor, TS/ESLint/Vitest/Budget CI gates, WebP compression (-90.1%), static batching, playtest polish.
