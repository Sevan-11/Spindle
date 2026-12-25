import { enforceBoxEnclosure } from './zoneKit.js';

/**
 * Pure Zone 2 (The Garden Trellis) progression, completion, and airtight courtyard
 * enclosure rules — decoupled from Three.js for deterministic Vitest coverage.
 */
export const ZONE2_ROOM_BOUNDS = Object.freeze({
  minX: -24.5,
  maxX: 24.8,
  minZ: -16.2,
  maxZ: 16.2,
  minY: 0.05,
  maxY: 26.8,
});

export const ZONE2_GATE_PORTAL = Object.freeze({
  minOpenT: 0.45,
  minY: -0.2,
  maxY: 8.6,
  maxAbsZ: 4.2,
});

export const ZONE2_EXIT_BOUNDS = Object.freeze({
  minX: 26.6,
  minOpenT: 0.55,
  maxY: 6.5,
  maxAbsZ: 4.5,
});

export const ZONE2_MEMORY_LINES = Object.freeze([
  'He left his copper watering can half-tipped by the planter—hurrying out the moment the brass chimes went silent.',
  'Every spring he hung these brass chimes outside the window so the valley wind could keep time with his workshop.',
  "His brass oil can sits beside the lantern—and fresh footprints run east along the garden stone toward the windmill. He didn't forget noon; he went looking for it.",
]);

export function createZone2MilestoneState() {
  return {
    highestLatches: 0,
    gateUnlocked: false,
    completed: false,
  };
}

export function evaluateZone2Milestones({ activeLatches = 0, requiredLatches = 3, gateOpenT = 0, state }) {
  const next = { ...state };
  const events = [];
  const count = Math.max(0, Math.min(requiredLatches, Math.floor(activeLatches)));
  if (count > (next.highestLatches || 0)) {
    if (count < requiredLatches) {
      events.push(`latch_${count}`);
    }
    next.highestLatches = count;
  }
  if (!next.gateUnlocked && (count >= requiredLatches || gateOpenT >= ZONE2_GATE_PORTAL.minOpenT)) {
    next.gateUnlocked = true;
    next.highestLatches = Math.max(next.highestLatches || 0, requiredLatches);
    events.push('gate_opened');
  }
  return { state: next, events };
}

export function isZone2VictoryReached({ spiderPos, gateOpenT }) {
  if (!spiderPos || gateOpenT < ZONE2_EXIT_BOUNDS.minOpenT) return false;
  return (
    spiderPos.x >= ZONE2_EXIT_BOUNDS.minX &&
    spiderPos.y <= ZONE2_EXIT_BOUNDS.maxY &&
    Math.abs(spiderPos.z) <= ZONE2_EXIT_BOUNDS.maxAbsZ
  );
}

export function enforceZone2Enclosure({ spider, grappleSystem, gateOpenT = 0 }) {
  const clamped = enforceBoxEnclosure({
    spider,
    grappleSystem,
    bounds: ZONE2_ROOM_BOUNDS,
    exitFace: 'maxX',
    exitOpen: gateOpenT >= ZONE2_GATE_PORTAL.minOpenT,
    isInsidePortal: (sp) =>
      sp.y >= ZONE2_GATE_PORTAL.minY &&
      sp.y <= ZONE2_GATE_PORTAL.maxY &&
      Math.abs(sp.z) <= ZONE2_GATE_PORTAL.maxAbsZ,
  });

  // Catch Spindle gently on the sunlit Millpath stepping stone past the open gate
  if (spider && spider.pos && spider.pos.x > 30.2) {
    spider.pos.x = 29.8;
    if (spider.vel && spider.vel.x > 0) spider.vel.x = 0;
    return true;
  }
  return clamped;
}
