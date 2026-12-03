# SPINDLE — The Clockmaker's Tower

A 3D vertical-ascent browser game set inside a Victorian Clockmaker's Tower. Play as a nimble jumping spider—wrap 360° around weathered timber beams, weave taut silk bridges between brass pins, swing past clockwork pendulums, and reach the **XII Clock Face** at 16.5m.

## Playing

Open `index.html` in any modern browser with WebGL enabled, or serve it locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Controls

| Action | Desktop | Touch / Mobile |
| --- | --- | --- |
| **Scuttle & Wrap** | `WASD` + Drag Mouse | Thumbstick + Drag View |
| **Hunter's Focus (Pounce)** | Hold / Release `Space` | Hold / Release `POUNCE` |
| **Silk Bridge** | `Q` near brass pins | Tap `SILK` near pins |
| **Grapple Swing** | `E` under overhead hooks | Tap `SWING` under hook |
| **Pause** | `Esc` | Pause button |

## Project Structure

- `index.html` — Self-contained standalone build (HTML, CSS, Three.js, and game logic).
