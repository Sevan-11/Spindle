/**
 * Campaign Registry — Single source of truth for all 4 zones of SPINDLE v1.0.
 * Zones II–IV are dynamically imported as lazy Vite chunks so initial startup
 * stays fast and lightweight on mobile connections.
 */
export const ZONE_ORDER = Object.freeze([
  'zone1_workbench',
  'zone2_garden',
  'zone3_windmill',
  'zone4_clocktower',
]);

export const ZONE_REGISTRY = Object.freeze({
  zone1_workbench: Object.freeze({
    id: 'zone1_workbench',
    index: 0,
    numeral: 'I',
    shortTitle: 'WORKBENCH',
    title: "THE CLOCKMAKER'S WORKBENCH",
    toastKicker: 'ZONE I',
    toastTitle: "THE CLOCKMAKER'S WORKBENCH",
    victoryKicker: 'ZONE I COMPLETE • THE WORKBENCH',
    victoryTitle: 'BEYOND THE CASEMENT',
    objectiveIcon: '⚖',
    objectiveLabel: 'COUNTERWEIGHTS',
    objectiveTotal: 3,
    totalSpools: 10,
    totalMemories: 3,
    mood: 'morning',
    nextZoneId: 'zone2_garden',
    nextZoneLabel: 'ZONE II: GARDEN TRELLIS',
    restartLabel: 'RESTART WORKBENCH',
    async load(scene, collisionWorld, puzzleSystem, renderer) {
      const { buildZone1Workbench } = await import('./zone1Workbench.js');
      return buildZone1Workbench(scene, collisionWorld, puzzleSystem, renderer);
    },
  }),
  zone2_garden: Object.freeze({
    id: 'zone2_garden',
    index: 1,
    numeral: 'II',
    shortTitle: 'GARDEN',
    title: 'THE GARDEN TRELLIS',
    toastKicker: 'ZONE II',
    toastTitle: 'THE GARDEN TRELLIS',
    victoryKicker: 'ZONE II COMPLETE • THE COURTYARD',
    victoryTitle: 'BEYOND THE TRELLIS',
    objectiveIcon: '❧',
    objectiveLabel: 'GARDEN LATCHES',
    objectiveTotal: 3,
    totalSpools: 10,
    totalMemories: 3,
    mood: 'golden',
    nextZoneId: 'zone3_windmill',
    nextZoneLabel: 'ZONE III: VALLEY WINDMILL',
    restartLabel: 'RESTART GARDEN',
    async load(scene, collisionWorld, puzzleSystem, renderer) {
      const { buildZone2Garden } = await import('./zone2Garden.js');
      return buildZone2Garden(scene, collisionWorld, puzzleSystem, renderer);
    },
  }),
  zone3_windmill: Object.freeze({
    id: 'zone3_windmill',
    index: 2,
    numeral: 'III',
    shortTitle: 'WINDMILL',
    title: 'THE VALLEY WINDMILL',
    toastKicker: 'ZONE III',
    toastTitle: 'THE VALLEY WINDMILL',
    victoryKicker: 'ZONE III COMPLETE • THE MILL SHAFT',
    victoryTitle: 'WINDS OF THE VALLEY',
    objectiveIcon: '⚙',
    objectiveLabel: 'MILL BRAKES',
    objectiveTotal: 3,
    totalSpools: 10,
    totalMemories: 3,
    mood: 'dawn',
    nextZoneId: 'zone4_clocktower',
    nextZoneLabel: 'ZONE IV: CLOCK TOWER',
    restartLabel: 'RESTART WINDMILL',
    async load(scene, collisionWorld, puzzleSystem, renderer) {
      const { buildZone3Windmill } = await import('./zone3Windmill.js');
      return buildZone3Windmill(scene, collisionWorld, puzzleSystem, renderer);
    },
  }),
  zone4_clocktower: Object.freeze({
    id: 'zone4_clocktower',
    index: 3,
    numeral: 'IV',
    shortTitle: 'CLOCK TOWER',
    title: 'THE FROZEN CLOCK TOWER',
    toastKicker: 'ZONE IV • FINALE',
    toastTitle: 'THE FROZEN CLOCK TOWER',
    victoryKicker: 'CAMPAIGN COMPLETE • ALL FOUR ZONES',
    victoryTitle: 'NOON RESTORED',
    objectiveIcon: '🔔',
    objectiveLabel: 'ESCAPEMENT RINGS',
    objectiveTotal: 3,
    totalSpools: 10,
    totalMemories: 3,
    mood: 'dusk',
    nextZoneId: null,
    nextZoneLabel: null,
    restartLabel: 'RESTART TOWER',
    async load(scene, collisionWorld, puzzleSystem, renderer) {
      const { buildZone4ClockTower } = await import('./zone4ClockTower.js');
      return buildZone4ClockTower(scene, collisionWorld, puzzleSystem, renderer);
    },
  }),
});

export const CAMPAIGN_TOTAL_SPOOLS = ZONE_ORDER.reduce(
  (sum, id) => sum + ZONE_REGISTRY[id].totalSpools,
  0,
);
export const CAMPAIGN_TOTAL_MEMORIES = ZONE_ORDER.reduce(
  (sum, id) => sum + ZONE_REGISTRY[id].totalMemories,
  0,
);

export function getZoneMeta(zoneId) {
  return ZONE_REGISTRY[zoneId] || ZONE_REGISTRY.zone1_workbench;
}

export function resolveInitialZoneFromQuery(searchStr = '') {
  try {
    const p = new URLSearchParams(searchStr);
    const z = (p.get('zone') || '').trim().toLowerCase();
    if (z === '2' || z === 'garden' || z === 'zone2' || z === 'zone2_garden') return 'zone2_garden';
    if (z === '3' || z === 'windmill' || z === 'zone3' || z === 'zone3_windmill') {
      return 'zone3_windmill';
    }
    if (z === '4' || z === 'tower' || z === 'clocktower' || z === 'zone4' || z === 'zone4_clocktower') {
      return 'zone4_clocktower';
    }
  } catch {
    // Ignore malformed query string
  }
  return 'zone1_workbench';
}
