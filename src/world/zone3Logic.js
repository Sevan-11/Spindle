import { enforceBoxEnclosure } from './zoneKit.js';

/**
 * Pure Zone 3 (The Valley Windmill) progression, exit, and airtight mill-shaft
 * enclosure rules.
 */
export const ZONE3_ROOM_BOUNDS = Object.freeze({
  minX: -19.0,
  maxX: 19.0,
  minZ: -19.0,
  maxZ: 19.0,
  minY: 0.05,
  maxY: 42.2,
});

export const ZONE3_SHUTTER_PORTAL = Object.freeze({
  minOpenT: 0.45,
  minY: 29.0,
  maxY: 38.4,
  maxAbsZ: 4.5,
});

export const ZONE3_EXIT_BOUNDS = Object.freeze({
  minX: 21.2,
  minOpenT: 0.55,
  minY: 28.5,
  maxAbsZ: 4.8,
});

export const ZONE3_MEMORY_LINES = Object.freeze([
  'The wind still pushes the sails, though the oak teeth grind dry without oil.',
  'He wedged his own brass wrench into the brake wheel to keep the storm from tearing the belfry cable loose.',
  'Above the valley mist, the great Clock Tower waits—silent at eleven fifty-nine, its final ring still un-struck.',
]);

export function createZone3MilestoneState() {
  return {
    highestBrakes: 0,
    shutterUnlocked: false,
    completed: false,
  };
}

export function evaluateZone3Milestones({ activeBrakes = 0, requiredBrakes = 3, shutterOpenT = 0, state }) {
  const next = { ...state };
  const events = [];
  const count = Math.max(0, Math.min(requiredBrakes, Math.floor(activeBrakes)));
  if (count > (next.highestBrakes || 0)) {
    if (count < requiredBrakes) {
      events.push(`brake_${count}`);
    }
    next.highestBrakes = count;
  }
  if (!next.shutterUnlocked && (count >= requiredBrakes || shutterOpenT >= ZONE3_SHUTTER_PORTAL.minOpenT)) {
    next.shutterUnlocked = true;
    next.highestBrakes = Math.max(next.highestBrakes || 0, requiredBrakes);
    events.push('shutter_opened');
  }
  return { state: next, events };
}

export function isZone3VictoryReached({ spiderPos, shutterOpenT }) {
  if (!spiderPos || shutterOpenT < ZONE3_EXIT_BOUNDS.minOpenT) return false;
  return (
    spiderPos.x >= ZONE3_EXIT_BOUNDS.minX &&
    spiderPos.y >= ZONE3_EXIT_BOUNDS.minY &&
    Math.abs(spiderPos.z) <= ZONE3_EXIT_BOUNDS.maxAbsZ
  );
}

export function enforceZone3Enclosure({ spider, grappleSystem, shutterOpenT = 0 }) {
  const clamped = enforceBoxEnclosure({
    spider,
    grappleSystem,
    bounds: ZONE3_ROOM_BOUNDS,
    exitFace: 'maxX',
    exitOpen: shutterOpenT >= ZONE3_SHUTTER_PORTAL.minOpenT,
    isInsidePortal: (sp) =>
      sp.y >= ZONE3_SHUTTER_PORTAL.minY &&
      sp.y <= ZONE3_SHUTTER_PORTAL.maxY &&
      Math.abs(sp.z) <= ZONE3_SHUTTER_PORTAL.maxAbsZ,
  });

  // Catch safely on the exterior Belfry Skyway Bridge perch facing the Clock Tower
  if (spider && spider.pos && spider.pos.x > 25.0) {
    spider.pos.x = 24.4;
    if (spider.vel && spider.vel.x > 0) spider.vel.x = 0;
    return true;
  }
  return clamped;
}
