/**
 * Pure Zone 1 (Clockmaker's Workbench) milestone, completion, and exterior sill
 * boundary rules — completely decoupled from Three.js globals so every rule can
 * be unit-tested deterministically.
 */

export const ZONE1_EXIT_BOUNDS = Object.freeze({
  minX: 32.0,
  minOpenT: 0.65,
  sillToleranceY: 0.5,
  maxAbsZ: 5.5,
});

export const ZONE1_SILL_CATCH = Object.freeze({
  outerMaxX: 34.4,
  lowEdgeX: 33.4,
  lowEdgeY: 8.8,
  safeX: 32.6,
  safeOffsetY: 0.14,
  safeZ: -0.4,
});

export function createZone1MilestoneState() {
  return {
    highestWeightsSeated: 0,
    scaleUnlocked: false,
    windowOpened: false,
    completed: false,
  };
}

/**
 * Evaluates Zone 1 puzzle progress and returns any newly reached milestone events.
 * Supports progressive 1/3 -> 2/3 -> 3/3 counterweight stages while remaining
 * backwards-compatible when `scaleWeightCount` is omitted.
 */
export function evaluateZone1Milestones({
  scalePlateActive,
  scaleWeightCount = null,
  requiredWeights = 3,
  casementLeverActive,
  casementOpenT,
  state,
}) {
  const next = { ...state };
  const events = [];

  if (typeof scaleWeightCount === 'number' && requiredWeights > 1) {
    const clamped = Math.max(0, Math.min(requiredWeights, Math.floor(scaleWeightCount)));
    if (clamped > (next.highestWeightsSeated || 0)) {
      if (clamped < requiredWeights) {
        events.push(`weight_${clamped}`);
      }
      next.highestWeightsSeated = clamped;
    }
  }

  if (!next.scaleUnlocked && scalePlateActive) {
    next.scaleUnlocked = true;
    next.highestWeightsSeated = Math.max(next.highestWeightsSeated || 0, requiredWeights);
    events.push('lock_retracted');
  }

  if (!next.windowOpened && (casementLeverActive || casementOpenT >= ZONE1_EXIT_BOUNDS.minOpenT)) {
    next.windowOpened = true;
    events.push('window_opened');
  }

  return { state: next, events };
}

/**
 * Returns true once the casement window has opened and Spindle reaches the sunlit exterior sill.
 */
export function isZone1VictoryReached({ spiderPos, casementOpenT, sillTopY }) {
  if (!spiderPos || casementOpenT < ZONE1_EXIT_BOUNDS.minOpenT) {
    return false;
  }
  return (
    spiderPos.x >= ZONE1_EXIT_BOUNDS.minX &&
    spiderPos.y >= sillTopY - ZONE1_EXIT_BOUNDS.sillToleranceY &&
    Math.abs(spiderPos.z) <= ZONE1_EXIT_BOUNDS.maxAbsZ
  );
}

/**
 * Gently catches Spindle onto the exterior sill instead of falling into the vista void,
 * without touching any global debug references.
 * @returns {boolean} true if the spider was caught and repositioned
 */
export function clampExteriorWindowBoundary({ spider, grappleSystem, sillTopY }) {
  if (!spider || !spider.pos) return false;
  const sp = spider.pos;
  if (
    sp.x > ZONE1_SILL_CATCH.outerMaxX ||
    (sp.x > ZONE1_SILL_CATCH.lowEdgeX && sp.y < ZONE1_SILL_CATCH.lowEdgeY)
  ) {
    sp.set(ZONE1_SILL_CATCH.safeX, sillTopY + ZONE1_SILL_CATCH.safeOffsetY, ZONE1_SILL_CATCH.safeZ);
    if (spider.vel) spider.vel.set(0, 0, 0);
    if (spider.surfaceNormal) spider.surfaceNormal.set(0, 1, 0);
    spider.grounded = true;
    if (spider.isSwinging && grappleSystem && typeof grappleSystem.detach === 'function') {
      grappleSystem.detach();
    }
    return true;
  }
  return false;
}
