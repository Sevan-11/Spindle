/**
 * Manifest of real binary `.glb` hero models verified and bundled under
 * `public/assets/models/`. `loadStorybookModel()` checks this manifest before
 * issuing network `fetch()` requests so unshipped fallback slots never trigger
 * 404 console/network overhead on mobile or desktop.
 */
export const AVAILABLE_HERO_MODELS = new Set([
  'zone1/balance_scale.glb',
  'zone1/mantel_clock.glb',
]);

export function normalizeHeroModelPath(path) {
  return String(path || '').replace(/^\/+/, '');
}

export function isHeroModelAvailable(path) {
  return AVAILABLE_HERO_MODELS.has(normalizeHeroModelPath(path));
}
