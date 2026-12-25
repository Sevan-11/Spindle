# SPINDLE Workspace Engineering Rules

## Editing & Git Discipline
- Never issue parallel `replace_file_content` calls to the same file; apply edits sequentially and check `git diff` on high-churn files (`index.html`, `src/main.js`).
- Before starting a new branch, run `gh pr view <last> --json state` (or `git fetch`) and fast-forward `main` if the previous PR merged. Never push directly to `main`.
- Always stop temporary `vite` / `vite preview` daemon tasks before finishing a turn.

## Three.js & Physics Invariants
- Never use `Object.assign(obj, { position: ... })` on Three.js `Object3D` instances (`position` is getter-only); always use `.position.set(...)` or `.copy(...)`.
- Match colliders strictly to visible geometry: use `CollisionWorld.addCylinder()` for circular/tapered shapes, `addOrientedBox()` for tilted ramps, and `addMeshCollider()` (with `refreshMeshCollider()` on async `.glb` swaps) for sculpted/hero props. Do not reintroduce multi-box cylinder approximations or hand-typed invisible proxy guesses.
- Keep `containsPoint(origin) || ray.intersectsBox(box)` broadphase checks on mesh colliders so rays starting inside hollow/L-shaped props still hit interior walls.
- When fading materials for camera occlusion, clone materials per mesh on demand (never mutate shared `oakWood`/`agedBrass`/`paintedPlaster` materials), keep already-faded meshes in scan candidates during async rescans, fade child ink-edge `LineSegments` together, and restore/dispose clones on clear or zone switch.
- Any character (`HeroSpindle`) material opacity helper must preserve original `transparent`, `depthWrite`, and `alphaTest` flags when restoring opacity back to `1.0`.

## UI & Narrative Reveals
- Never fire a milestone toast and a story memory quote simultaneously in the same screen band. Sequence Beat 1 (unlock toast) → quiet gap → Beat 2 (separate-band readable quote card with FIFO queue), and keep unlocked quotes accessible via `M` replay and the Pause **Memory Echoes** log.
