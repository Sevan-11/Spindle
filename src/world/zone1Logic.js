/**
 * Pure Zone 1 (Clockmaker's Workbench) milestone, completion, room-enclosure,
 * and exterior sill boundary rules — completely decoupled from Three.js globals
 * so every rule can be unit-tested deterministically.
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

/**
 * Airtight interior room envelope matching the inner faces of the solid walls,
 * floor trough, and timber ceiling. The ONLY legal exit beyond `maxX` is through
 * the opened Casement Window portal.
 */
export const ZONE1_ROOM_BOUNDS = Object.freeze({
  minX: -31.75,
  maxX: 30.05,
  minZ: -14.75,
  maxZ: 26.35,
  minY: -3.92,
  maxY: 33.65,
});

export const ZONE1_WINDOW_PORTAL = Object.freeze({
  minOpenT: 0.45,
  minYOffset: -0.2,
  maxY: 18.05,
  maxAbsZ: 2.95,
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

/**
 * Guarantees the workshop is a completely closed box with ZERO escape seams
 * (wall corners, ceiling, south wall, or closed window mullions). The only legal
 * passage beyond `ZONE1_ROOM_BOUNDS.maxX` is through the opened Casement Window.
 * @returns {boolean} true if Spindle was clamped back inside the room or exterior sill
 */
export function enforceRoomEnclosure({ spider, grappleSystem = null, casementOpenT = 0, sillTopY = 10.45 }) {
  if (!spider || !spider.pos) return false;
  const sp = spider.pos;
  let clamped = false;

  const throughOpenWindow =
    casementOpenT >= ZONE1_WINDOW_PORTAL.minOpenT &&
    sp.y >= sillTopY + ZONE1_WINDOW_PORTAL.minYOffset &&
    sp.y <= ZONE1_WINDOW_PORTAL.maxY &&
    Math.abs(sp.z) <= ZONE1_WINDOW_PORTAL.maxAbsZ;

  if (sp.x < ZONE1_ROOM_BOUNDS.minX) {
    sp.x = ZONE1_ROOM_BOUNDS.minX;
    if (spider.vel && spider.vel.x < 0) spider.vel.x = 0;
    clamped = true;
  }
  if (sp.x > ZONE1_ROOM_BOUNDS.maxX && !throughOpenWindow) {
    sp.x = ZONE1_ROOM_BOUNDS.maxX;
    if (spider.vel && spider.vel.x > 0) spider.vel.x = 0;
    clamped = true;
  }
  if (sp.z < ZONE1_ROOM_BOUNDS.minZ) {
    sp.z = ZONE1_ROOM_BOUNDS.minZ;
    if (spider.vel && spider.vel.z < 0) spider.vel.z = 0;
    clamped = true;
  } else if (sp.z > ZONE1_ROOM_BOUNDS.maxZ) {
    sp.z = ZONE1_ROOM_BOUNDS.maxZ;
    if (spider.vel && spider.vel.z > 0) spider.vel.z = 0;
    clamped = true;
  }
  if (sp.y > ZONE1_ROOM_BOUNDS.maxY) {
    sp.y = ZONE1_ROOM_BOUNDS.maxY;
    if (spider.vel && spider.vel.y > 0) spider.vel.y = 0;
    clamped = true;
  } else if (sp.y < ZONE1_ROOM_BOUNDS.minY) {
    sp.y = ZONE1_ROOM_BOUNDS.minY;
    if (spider.vel && spider.vel.y < 0) spider.vel.y = 0;
    clamped = true;
  }

  if (clamped && spider.isSwinging && grappleSystem && typeof grappleSystem.detach === 'function') {
    grappleSystem.detach();
  }

  if (throughOpenWindow && clampExteriorWindowBoundary({ spider, grappleSystem, sillTopY })) {
    return true;
  }
  return clamped;
}

/**
 * Exact kinematics for the Zone 1 Apothecary Balance Scale (`balance_scale.glb` & fallback)
 * mounted at world (19.5, 0, 4.2) with targetHeight = 8.21 (1:1 scale).
 */
export const ZONE1_SCALE_KINEMATICS = Object.freeze({
  baseX: 19.5,
  baseZ: 4.2,
  pivotY: 6.95,
  armY: -0.18,
  armZ: 2.25,
  dropLen: 5.62,
  dishFloorOffset: 0.1,
  initialTiltRad: -0.18,
});

/**
 * Computes the beam tilt and exact world-space floor positions of both hanging pans
 * (equal-length chains) for a given smoothstep-eased balance progress in [0, 1].
 * At progress=0 (0/3 weights), tilt=-0.18 tips the heavy North/left pan down onto its
 * bumper pad (~0.65) while lifting the empty South/right pan high (~1.46). As weights
 * land on South, North rises and South lowers until both sit dead-level at 1.05.
 */
export function computeScaleSouthPanPose(easedProgress = 0) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(easedProgress) ? easedProgress : 0));
  const k = ZONE1_SCALE_KINEMATICS;
  const tilt = k.initialTiltRad * (1 - clamped);
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const southHangerY = k.pivotY + k.armY * cosT - k.armZ * sinT;
  const southHangerZ = k.baseZ + k.armY * sinT + k.armZ * cosT;
  const northHangerY = k.pivotY + k.armY * cosT + k.armZ * sinT;
  const panFloorY = southHangerY - k.dropLen - k.dishFloorOffset;
  const northPanFloorY = northHangerY - k.dropLen - k.dishFloorOffset;
  return {
    tilt,
    panX: k.baseX,
    panFloorY,
    northPanFloorY,
    panZ: southHangerZ,
  };
}

