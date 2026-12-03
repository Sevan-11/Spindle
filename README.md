# SPINDLE — The Clockwork Town

A mobile-first 3D open-world exploration game built with Three.js. Play as a tiny jumping spider navigating a twilight Victorian Clockwork Town—wrap 360° around brickwork and eaves, swing and web-zip off streetlamps and rooftops, weave freeform silk bridges anywhere, and restore all **4 district clocks** by finding the Brass Mainsprings tucked inside clockwork puzzle pockets.

## Live Demo

Play at **https://sevan-11.github.io/Spindle/**

## Development & Build

```bash
npm install
npm run dev      # Start local Vite dev server
npm run build    # Build standalone single-file dist/index.html
npm run preview  # Preview production build locally
```

## Controls

| Action | Desktop | Touch / Mobile |
| --- | --- | --- |
| **Scuttle & Wrap 360°** | `WASD` / Arrows + Drag Mouse | Left Thumbstick + Drag View |
| **Free Jump / Swing Launch** | `Space` | Tap `JUMP` |
| **Web-Swing & Web-Zip** | Hold `Shift` / `E` / `F` to Swing · Tap to Web-Zip | Hold `SWING` to Swing · Quick-Tap to Web-Zip |
| **Freeform Silk Bridge** | Press `Q` twice (up to 6 active) | Tap `SILK` twice (up to 6 active) |
| **Spider-Sense Pulse** | `R` or `Tab` | Tap Compass icon in top HUD |
| **Pause** | `Esc` | Pause button |

## Project Structure

- `index.html` — Application shell and horological HUD/overlays
- `src/main.js` — Renderer (`ACESFilmicToneMapping`, `RoomEnvironment` IBL, selective HDR `UnrealBloomPass` + `OutputPass`) and main loop
- `src/world/clockworkTown.js` — Twilight sky dome, Central Square, Market Plaza, Clockmaker's Alley, Lantern Rooftops, Grand Spire, instanced streetlamps, and skyline ring
- `src/world/collectibles.js` — 4 district Mainspring puzzle pockets (with oiled-iron hazards), 24 Luminous Sparks, and Spider-Sense beacon
- `src/spider/` — Articulated spider rig and 360° surface-crawling + free jump/swing/zip controller
- `src/abilities/` — Smart-assist raycast web-swinging/zipping (`GrappleSystem.js`) and freeform hybrid silk bridges (`SilkSystem.js`)
- `src/physics/CollisionWorld.js` — Spatial-hash accelerated AABB, gear, and silk bridge collision
