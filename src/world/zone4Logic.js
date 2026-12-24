import { enforceBoxEnclosure } from './zoneKit.js';

/**
 * Pure Zone 4 (The Frozen Clock Tower Finale) progression, Noon restoration,
 * and airtight stone tower enclosure rules.
 */
export const ZONE4_ROOM_BOUNDS = Object.freeze({
  minX: -19.2,
  maxX: 19.2,
  minZ: -19.2,
  maxZ: 19.2,
  minY: 0.05,
  maxY: 47.6,
});

export const ZONE4_MEMORY_LINES = Object.freeze([
  "Down in the vault, the clockmaker's brass spectacles rest beside the stopped pendulum. Wait—is that warm tea in his flask?",
  'One last hairpin turn behind the glass XII. You can hear him tapping the stone floor in rhythm, trying to lift the frozen tooth alone.',
  "Two hands weren't enough to tip the great escapement—so a tiny thread of silk finished what he began. Listen: the village is waking.",
]);

export function createZone4MilestoneState() {
  return {
    highestRings: 0,
    bellUnlocked: false,
    noonRestored: false,
    completed: false,
  };
}

export function evaluateZone4Milestones({
  activeRings = 0,
  requiredRings = 3,
  bellLeverActive = false,
  state,
}) {
  const next = { ...state };
  const events = [];
  const count = Math.max(0, Math.min(requiredRings, Math.floor(activeRings)));
  if (count > (next.highestRings || 0)) {
    if (count < requiredRings) {
      events.push(`ring_${count}`);
    }
    next.highestRings = count;
  }
  if (!next.bellUnlocked && count >= requiredRings) {
    next.bellUnlocked = true;
    next.highestRings = Math.max(next.highestRings || 0, requiredRings);
    events.push('bell_unlocked');
  }
  if (!next.noonRestored && bellLeverActive) {
    next.noonRestored = true;
    events.push('noon_restored');
  }
  return { state: next, events };
}

export function isZone4VictoryReached({ noonRestored, finaleElapsedSec = 0 }) {
  return Boolean(noonRestored && finaleElapsedSec >= 2.2);
}

export function enforceZone4Enclosure({ spider, grappleSystem }) {
  return enforceBoxEnclosure({
    spider,
    grappleSystem,
    bounds: ZONE4_ROOM_BOUNDS,
    exitFace: 'maxY',
    exitOpen: false,
  });
}
