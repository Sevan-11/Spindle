# SPINDLE — Zone 1: The Clockmaker's Workbench

A mobile-first 3D watercolor macro-scale adventure built with Three.js. Play as a tiny jumping spider exploring a sunlit Victorian clockmaker's workshop—scuttle 360° across oak drawers, brass instruments, and porcelain teacups, pull the turned brass gram weight onto the antique apothecary balance scale to retract the casement lock, gather the **3 Memory Echoes**, and open the window overlooking the painted valley.

## Live Demo

Play at **https://sevan-11.github.io/Spindle/**

## Development & Verification

```bash
npm install
npm run dev      # Start local Vite dev server (append ?gym=1 for dev-only Mechanics Gym)
npm run test     # Run Vitest unit test suite
npm run check    # Run tests + production build
npm run preview  # Preview production build locally
```

## Controls

| Action | Desktop | Touch / Mobile |
| --- | --- | --- |
| **Scuttle & Wrap 360°** | `WASD` / Arrows + Drag Mouse | Left Thumbstick + Drag View |
| **Sprint** | Hold `Shift` | Push Thumbstick to outer rim |
| **Jump / Swing Launch** | `Space` | Tap `JUMP` |
| **Web-Swing, Zip & Silk Pull** | Hold `E` to Swing · Tap `E` to Zip / Pull weights & latches | Hold `SWING` to Swing · Tap `ANCHOR` to Pull |
| **Cut Silk / Strands** | `X` | Hold `ANCHOR` while tethered |
| **Hunter's Focus** | `Q` | Tap `FOCUS` button |
| **Pause** | `Esc` | Pause button |

## Project Structure

- `docs/` — Living design lock (`ONE_PAGER.md`), sprint milestones (`MILESTONES.md`), decisions (`DECISIONS.md`), progress log (`GAME_PROGRESS.md`), and deferred backlog (`IDEAS_BACKLOG.md`).
- `index.html` — Application shell, horology overlays, and Zone 1 HUD.
- `src/main.js` — Clean renderer (`ACESFilmicToneMapping`, `RoomEnvironment` IBL, selective HDR bloom), loop, Zone 1 milestone toasts, and victory wiring.
- `src/world/zone1Workbench.js` — Sunlit watercolor workshop, balance-scale + casement-latch puzzles, 3 Memory Echoes, valley vista, and 7 hybrid `.glb` hero prop slots.
- `src/world/zone1Logic.js` — Pure, unit-tested Zone 1 milestone, victory, and exterior sill boundary rules.
- `src/world/workshopProps.js` — Sculpted procedural workshop props & fallback hero rigs for `public/assets/models/zone1/*.glb`.
- `src/world/PuzzleSystem.js` — Physics weights, pressure plates, locked pull levers, hinged casement gate, and Memory Echoes.
- `src/render/watercolorToolkit.js` — Storybook watercolor shader injection, ink outlines, curved vista panorama, and floating dust motes.
- `src/spider/` & `src/abilities/` — Articulated `HeroSpindle` rig, 360° surface controller, grapple/silk/pounce/focus systems.
- `src/physics/CollisionWorld.js` — Spatial-hash accelerated AABB, OBB, gear, and silk bridge collision.
- `tests/` — Vitest unit tests covering `CollisionWorld`, `PuzzleSystem`, and Zone 1 progression & exit logic.
