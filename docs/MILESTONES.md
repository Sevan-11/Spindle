# SPINDLE — Zone 1 Vertical Slice Milestones

- [x] **Sprint 1 — Surgical Cleanup & Close Zone 1 Loop**
  - Delete unreachable Strata 1–3 code (`clockworkTown.js`, `collectibles.js`, `macroWorld.js`, `SpiderRig.js`, Clock Tower hazards in `CollisionWorld.js`)
  - Dev-gate `mechanicsGym.js` behind `import.meta.env.DEV` so it is excluded from production bundles
  - Align `index.html`, `DemoShell.js`, `Hud.js`, `main.js`, and `README.md` with Zone 1 Workbench
  - Wire clean Zone 1 milestone toasts + Victory trigger + exterior sill boundary (removing `window.__SPINDLE__` backdoor)
  - Add living `docs/`, Vitest unit tests, and CI test gate
- [ ] **Sprint 2 — De-minify, Migrate Core to TypeScript & Split `SpiderController` into FSM**
  - De-minify `CollisionWorld`, `FollowCamera`, `SpiderController`, `AudioEngine`, `DemoShell`
  - Refactor 2,400-line `SpiderController` into mutually exclusive FSM states (< 300 LOC each)
  - Prune redundant traversal verbs not required by Zone 1 puzzles
- [ ] **Sprint 3 — Asset & Mobile Performance Lock**
  - Drop `vite-plugin-singlefile` for clean chunk caching
  - Compress `public/assets/watercolor/*.png` (4.8 MB) to WebP (< 1.2 MB)
  - Source and verify first 2 real `.glb` hero props (`balance_scale.glb`, `mantel_clock.glb`)
  - Measure mobile draw calls, bundle size, and FPS budget
- [ ] **Sprint 4 — Ship Zone 1 Vertical Slice (`v0.5`) & Playtest**
  - External playtest (3–5 players on desktop + mobile)
  - Fix top friction issues, tag `v0.5.0`, and decide on Zone 2 greenlight
