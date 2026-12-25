---
name: spindle-qa-check
description: >-
  Run SPINDLE's full verification and release checklist: typecheck, lint, unit tests,
  production build, asset budgets, live WebGL smoke testing across Zones I-IV, and
  optional 4-view hero turnaround inspection against reference art.
---

# SPINDLE QA & Release Verification

## Steps
1. Run `npm run check` (`tsc --noEmit`, `eslint .`, `vitest run`, `vite build`, `checkBudgets.mjs`). Fix any failures before launching a preview.
2. Start a temporary preview server as a daemon:
   `npx vite preview --port <PORT> --host 127.0.0.1 --strictPort`
3. Delegate live verification to the `browser` subagent (`Model: "flash"`) against `http://127.0.0.1:<PORT>/`:
   - Confirm 0 console/WebGL errors.
   - Smoke-test affected zones (`/?zone=1`..`/?zone=4`), movement, camera orbiting, and UI spacing.
   - Inspect the host-verified screenshot from `BROWSER_HOST_FACTS` with `view_file`.
4. For hero/character or art-target overhauls, temporarily create a 2x2 turnaround preview (front, side, rear, 3/4), compare side-by-side with the target reference image, iterate on silhouette/materials/grounding until clean, then delete the temporary HTML file and rebuild.
5. Stop the preview daemon, verify `git status -sb` has no stray scratch files, commit, push, open a PR targeting `main`, and bookmark it with a `UserFacing: true` `.url.json` artifact.
