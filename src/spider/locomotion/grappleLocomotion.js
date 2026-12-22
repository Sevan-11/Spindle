import { Vector3 } from 'three';
import { GRAVITY, MAX_DRAGLINE_LENGTH } from '../../config/constants.js';
import {
  MAX_PHYSICS_DT,
  MAX_SWING_AIR_SPEED,
  SPIDER_FOOT_RADIUS,
  SWING_GROUND_CLEARANCE,
  SWING_INPUT_BUFFER,
  SWING_RELEASE_COOLDOWN,
  SWING_RELEASE_LIFT,
  WORLD_UP,
} from './constants.js';
import { clampSafeVelocity } from './airborneLocomotion.js';
import { beginSwingImpactRoll, deflectFromNonStick } from './groundedLocomotion.js';
import { cancelTargetedPounce, hidePounceVisuals, syncSilkButtonLabel } from './pounceAndSilk.js';

const _launchNormal = new Vector3();
const _proposedPos = new Vector3();
const _sweepDir = new Vector3();
const _anchorDelta = new Vector3();
const _downDir = new Vector3(0, -1, 0);
const _facingDir = new Vector3();

export function computeDraglineSwingViable(ctrl) {
  if (ctrl.grounded || (!ctrl.isTethered && !ctrl.isRappelling)) {
    return null;
  }
  const anchor = ctrl.isRappelling ? ctrl._rappelAnchor : ctrl.draglineAnchor;
  const dist = ctrl.pos.distanceTo(anchor);
  if (dist < 0.4 || dist > MAX_DRAGLINE_LENGTH) {
    return null;
  }
  if (!ctrl.isRappelling) {
    const downHit = ctrl.collisionWorld.raycastSurface(ctrl.pos, _downDir, 2.0, 0);
    const clearDrop = !downHit || downHit.distance >= 1.1;
    const floorY = downHit ? downHit.point.y : ctrl.pos.y - 4.0;
    if (anchor.y < ctrl.pos.y - 1.5 || (!clearDrop && anchor.y <= floorY + 1.5)) {
      return null;
    }
  }
  return anchor;
}

export function beginSwing(ctrl) {
  if (ctrl.goalReached || ctrl.respawnPhase !== 'none' || ctrl.swingReleaseCooldown > 0) {
    return false;
  }
  if (ctrl.grappleSystem.isSwinging) {
    return true;
  }
  const wasRappelling = ctrl.isRappelling;
  const viableAnchor = computeDraglineSwingViable(ctrl);
  let promotedDragline = false;
  let anchor;

  if (viableAnchor) {
    if (wasRappelling) {
      ctrl.vel.copy(ctrl._rappelSwayVel);
    }
    const promotedMesh = ctrl.draglineAnchorMesh;
    ctrl.isRappelling = false;
    ctrl.isTethered = false;
    ctrl.draglineAnchorMesh = null;
    syncSilkButtonLabel(ctrl);
    anchor = ctrl.grappleSystem.attachDirectSwing(
      ctrl.pos,
      viableAnchor,
      ctrl.draglineNormal,
      true,
      promotedMesh,
    );
    promotedDragline = !!anchor;
  } else {
    if (ctrl.isRappelling || ctrl.isTethered) {
      if (wasRappelling) ctrl.vel.copy(ctrl._rappelSwayVel);
      ctrl.isRappelling = false;
      ctrl.isTethered = false;
      ctrl.grappleSystem.detach();
      syncSilkButtonLabel(ctrl);
    }
    anchor = ctrl.grappleSystem.attachSwing(ctrl.pos);
  }

  if (!anchor) {
    if (!ctrl.grounded) {
      ctrl.swingInputBuffer = SWING_INPUT_BUFFER;
    }
    return false;
  }

  ctrl.swingInputBuffer = 0;
  ctrl.focusPounce.cancel();
  if (ctrl.pounceState === 'aim') {
    cancelTargetedPounce(ctrl);
  } else if (ctrl.pounceState === 'flight') {
    ctrl.pounceState = 'none';
    hidePounceVisuals(ctrl);
    clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);
  }

  const wasGrounded = ctrl.grounded;
  _launchNormal.copy(ctrl.surfaceNormal);
  ctrl.grounded = false;
  ctrl.impactRollTimer = 0;
  ctrl.impactRollVel.set(0, 0, 0);
  ctrl.coyoteTimer = 0;
  ctrl.airborneTime = 0;
  ctrl.postGrappleAirDampTimer = 0;
  ctrl.hangtimeSlowTimer = 0;
  ctrl.hangtimeTimeScale = 1;
  ctrl.currentSupport = null;
  ctrl.ridingGear = null;
  ctrl.surfaceNormal.copy(WORLD_UP);
  ctrl._orthogonalizeForward();

  if (promotedDragline) {
    const horiz = Math.hypot(ctrl.vel.x, ctrl.vel.z);
    if (wasRappelling || horiz < 4.5) {
      const hasStick = ctrl.moveDir.lengthSq() > 0.02;
      const dirX = hasStick ? ctrl.moveDir.x : ctrl.forward.x;
      const dirZ = hasStick ? ctrl.moveDir.z : ctrl.forward.z;
      const kick = Math.max(4.5, horiz);
      ctrl.vel.x = dirX * kick;
      ctrl.vel.z = dirZ * kick;
    }
  } else if (wasGrounded) {
    const toX = anchor.x - ctrl.pos.x;
    const toZ = anchor.z - ctrl.pos.z;
    const toHoriz = Math.hypot(toX, toZ);
    const dirX = toHoriz > 0.4 ? toX / toHoriz : ctrl.forward.x;
    const dirZ = toHoriz > 0.4 ? toZ / toHoriz : ctrl.forward.z;
    ctrl.pos.addScaledVector(_launchNormal, 0.25);
    if (_launchNormal.y < -0.25) {
      ctrl.vel.set(
        dirX * 6.8 + _launchNormal.x * 1.8,
        Math.min(ctrl.vel.y, -1.2),
        dirZ * 6.8 + _launchNormal.z * 1.8,
      );
    } else {
      ctrl.pos.y += 0.35;
      ctrl.vel.set(
        dirX * 7.2 + _launchNormal.x * 1.8,
        Math.max(ctrl.vel.y, 3.8),
        dirZ * 7.2 + _launchNormal.z * 1.8,
      );
    }
    ctrl.grappleSystem.ropeLength = Math.max(2.2, Math.min(22, ctrl.pos.distanceTo(anchor)));
  } else {
    // Mid-air chain: convert downward dive speed smoothly into forward swing speed
    const horiz = Math.hypot(ctrl.vel.x, ctrl.vel.z);
    const diveBonus = ctrl.vel.y < -1.5 ? Math.min(6.5, -ctrl.vel.y * 0.55) : 0;
    const toX = anchor.x - ctrl.pos.x;
    const toZ = anchor.z - ctrl.pos.z;
    const toHoriz = Math.hypot(toX, toZ);
    const dirX = horiz > 1.2 ? ctrl.vel.x / horiz : toHoriz > 0.4 ? toX / toHoriz : ctrl.forward.x;
    const dirZ = horiz > 1.2 ? ctrl.vel.z / horiz : toHoriz > 0.4 ? toZ / toHoriz : ctrl.forward.z;
    const targetHoriz = Math.min(18.5, Math.max(horiz + diveBonus, 7.5));
    ctrl.vel.x = dirX * targetHoriz;
    ctrl.vel.z = dirZ * targetHoriz;
    if (ctrl.vel.y < -4.0) {
      ctrl.vel.y *= 0.45;
    }
  }

  // Guarantee the swing arc clears the floor below by tightening the reel target when needed
  const belowNow = ctrl.collisionWorld.sampleSurfaceBelow(
    ctrl.pos.x,
    ctrl.pos.y + 0.5,
    ctrl.pos.z,
    SPIDER_FOOT_RADIUS,
  );
  if (belowNow) {
    const safeArcMaxLen = Math.max(2.2, anchor.y - (belowNow.y + SWING_GROUND_CLEARANCE + 0.15));
    if (
      anchor.y > belowNow.y + SWING_GROUND_CLEARANCE + 0.25 &&
      ctrl.grappleSystem.ropeLength > safeArcMaxLen
    ) {
      ctrl.grappleSystem.reelStartLen = ctrl.grappleSystem.ropeLength;
      ctrl.grappleSystem.reelTargetLen = Math.min(
        ctrl.grappleSystem.reelTargetLen || safeArcMaxLen,
        safeArcMaxLen,
      );
      ctrl.grappleSystem.reelDuration = 0.22;
      ctrl.grappleSystem.reelElapsed = 0;
    }
  }

  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);
  if (ctrl.onSwingLaunch) {
    ctrl.onSwingLaunch();
  }
  return true;
}

export function releaseGrapple(ctrl, boost = false) {
  ctrl.grappleSystem.detach();
  ctrl.swingReleaseCooldown = SWING_RELEASE_COOLDOWN;
  ctrl.hangtimeSlowTimer = 0.6;
  ctrl.hangtimeTimeScale = 0.55;

  const horiz = Math.hypot(ctrl.vel.x, ctrl.vel.z);
  const dirX = horiz > 0.5 ? ctrl.vel.x / horiz : ctrl.forward.x;
  const dirZ = horiz > 0.5 ? ctrl.vel.z / horiz : ctrl.forward.z;
  if (boost) {
    const targetSpeed = Math.min(16.5, Math.max(8.5, horiz * 1.18 + 2.5));
    ctrl.vel.x = dirX * targetSpeed;
    ctrl.vel.z = dirZ * targetSpeed;
    ctrl.vel.y = Math.max(ctrl.vel.y + 4.8, 7.6);
  } else {
    const targetSpeed = Math.min(16.5, Math.max(horiz * 1.06, 8.8));
    ctrl.vel.x = dirX * targetSpeed;
    ctrl.vel.z = dirZ * targetSpeed;
    ctrl.vel.y = Math.max(ctrl.vel.y + SWING_RELEASE_LIFT, 6.2);
  }
  ctrl.airborneTime = 0.08;
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);
}

export function triggerWebZip(ctrl) {
  if (!ctrl.grounded || ctrl.goalReached || ctrl.respawnPhase !== 'none') {
    return false;
  }
  const anchor = ctrl.grappleSystem.attachZip(ctrl.pos);
  if (!anchor) {
    return false;
  }
  ctrl.focusPounce.cancel();
  ctrl.pos.addScaledVector(ctrl.surfaceNormal, 0.16);
  ctrl.grounded = false;
  ctrl.impactRollTimer = 0;
  ctrl.impactRollVel.set(0, 0, 0);
  ctrl.coyoteTimer = 0;
  ctrl.airborneTime = 0;
  ctrl.postGrappleAirDampTimer = 0;
  ctrl.currentSupport = null;
  ctrl.ridingGear = null;
  ctrl.surfaceNormal.copy(WORLD_UP);
  ctrl._orthogonalizeForward();
  if (ctrl.onSwingLaunch) {
    ctrl.onSwingLaunch();
  }
  return true;
}

export function stepGrappleSwing(ctrl, dt, moveMag) {
  const stepDt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
  const anchor = ctrl.grappleSystem.activeAnchor;
  ctrl.grappleSystem.swingElapsed += stepDt;
  ctrl.grappleSystem.stepReel(stepDt);
  ctrl.groundSpeed = 0;

  ctrl.vel.y += GRAVITY * 0.88 * stepDt;
  if (moveMag > 0.08) {
    const pump = 16.5 * moveMag * stepDt;
    ctrl.vel.x += ctrl.moveDir.x * pump;
    ctrl.vel.z += ctrl.moveDir.z * pump;
  }

  const drag = Math.max(0, 1 - 0.06 * stepDt);
  ctrl.vel.x *= drag;
  ctrl.vel.z *= drag;
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);

  _proposedPos.copy(ctrl.pos).addScaledVector(ctrl.vel, stepDt);

  // Anti-ground-collision floor cushion: smoothly skim above floors beneath the swing arc
  const below = ctrl.collisionWorld.sampleSurfaceBelow(
    _proposedPos.x,
    Math.max(ctrl.pos.y, _proposedPos.y) + 1.2,
    _proposedPos.z,
    SPIDER_FOOT_RADIUS,
  );
  if (below) {
    const targetClearance =
      anchor.y > below.y + SWING_GROUND_CLEARANCE + 0.3
        ? SWING_GROUND_CLEARANCE
        : Math.max(0.55, anchor.y - below.y - 0.15);
    const minSwingY = below.y + targetClearance;
    const heightAboveFloor = _proposedPos.y - below.y;

    if (heightAboveFloor < targetClearance + 1.15 && ctrl.vel.y < 0.5) {
      const proximity = Math.max(
        0,
        Math.min(1, (targetClearance + 1.15 - heightAboveFloor) / 1.15),
      );
      const reelStep = (3.5 + 8.5 * proximity) * stepDt;
      const minSafeLen = Math.max(2.2, anchor.y - minSwingY);
      if (ctrl.grappleSystem.ropeLength > minSafeLen) {
        ctrl.grappleSystem.ropeLength = Math.max(
          minSafeLen,
          ctrl.grappleSystem.ropeLength - reelStep,
        );
      }
      if (ctrl.vel.y < 0) {
        const redirect = Math.min(-ctrl.vel.y, (12 + 18 * proximity) * stepDt);
        ctrl.vel.y += redirect;
        const horizSpd = Math.hypot(ctrl.vel.x, ctrl.vel.z);
        const fwdX = horizSpd > 0.3 ? ctrl.vel.x / horizSpd : ctrl.forward.x;
        const fwdZ = horizSpd > 0.3 ? ctrl.vel.z / horizSpd : ctrl.forward.z;
        ctrl.vel.x += fwdX * redirect * 0.72;
        ctrl.vel.z += fwdZ * redirect * 0.72;
      }
    }

    if (_proposedPos.y < minSwingY) {
      const lostDown = Math.max(0, -ctrl.vel.y);
      _proposedPos.y = minSwingY;
      if (ctrl.vel.y < 0) {
        ctrl.vel.y = Math.min(1.6, lostDown * 0.18);
        const horizSpd = Math.hypot(ctrl.vel.x, ctrl.vel.z);
        const fwdX = horizSpd > 0.3 ? ctrl.vel.x / horizSpd : ctrl.forward.x;
        const fwdZ = horizSpd > 0.3 ? ctrl.vel.z / horizSpd : ctrl.forward.z;
        ctrl.vel.x += fwdX * lostDown * 0.65;
        ctrl.vel.z += fwdZ * lostDown * 0.65;
      }
    }
  }

  // Pre-impact wall/ceiling sweep
  _sweepDir.subVectors(_proposedPos, ctrl.pos);
  const moveDist = _sweepDir.length();
  let impactHit = null;
  if (moveDist > 1e-4) {
    _sweepDir.divideScalar(moveDist);
    const hit = ctrl.collisionWorld.raycastSurface(
      ctrl.pos,
      _sweepDir,
      moveDist + SPIDER_FOOT_RADIUS,
      0,
    );
    if (
      hit &&
      hit.distance <= moveDist + SPIDER_FOOT_RADIUS &&
      hit.normal &&
      hit.normal.y <= 0.7 &&
      !(hit.ref?.noEdgeWrap && hit.normal.y < 0.7)
    ) {
      impactHit = hit;
    }
  }

  if (impactHit) {
    ctrl.grappleSystem.detach();
    if (impactHit.climbable === false) {
      deflectFromNonStick(ctrl, impactHit.point, impactHit.normal || WORLD_UP, false);
      return;
    }
    beginSwingImpactRoll(ctrl, impactHit.point, impactHit.normal || WORLD_UP, impactHit);
    return;
  }

  ctrl.pos.copy(_proposedPos);

  // 3D pendulum constraint with energy-preserving tangent redirection
  _anchorDelta.subVectors(ctrl.pos, anchor);
  const dist = _anchorDelta.length();
  if (dist > ctrl.grappleSystem.ropeLength && dist > 0.001) {
    _anchorDelta.divideScalar(dist);
    ctrl.pos.copy(anchor).addScaledVector(_anchorDelta, ctrl.grappleSystem.ropeLength);
    const radialVel = ctrl.vel.dot(_anchorDelta);
    if (radialVel > 0) {
      const speedBefore = ctrl.vel.length();
      ctrl.vel.addScaledVector(_anchorDelta, -radialVel);
      const speedAfter = ctrl.vel.length();
      if (speedAfter > 0.5 && speedBefore > speedAfter) {
        const restored = speedAfter + (speedBefore - speedAfter) * 0.55;
        ctrl.vel.multiplyScalar(restored / speedAfter);
      }
    }
  }

  if (below) {
    const targetClearance =
      anchor.y > below.y + SWING_GROUND_CLEARANCE + 0.3
        ? SWING_GROUND_CLEARANCE
        : Math.max(0.55, anchor.y - below.y - 0.15);
    const minSwingY = below.y + targetClearance;
    if (ctrl.pos.y < minSwingY) {
      ctrl.pos.y = minSwingY;
      if (ctrl.vel.y < 0) ctrl.vel.y = 0;
      const newDist = ctrl.pos.distanceTo(anchor);
      if (newDist < ctrl.grappleSystem.ropeLength) {
        ctrl.grappleSystem.ropeLength = Math.max(2.2, newDist);
      }
    }
  }

  _sweepDir.subVectors(ctrl.pos, _proposedPos);
  const pullDist = _sweepDir.length();
  if (pullDist > 1e-4) {
    _sweepDir.divideScalar(pullDist);
    const pullHit = ctrl.collisionWorld.raycastSurface(
      _proposedPos,
      _sweepDir,
      pullDist + SPIDER_FOOT_RADIUS,
      0,
    );
    if (
      pullHit &&
      pullHit.distance <= pullDist + SPIDER_FOOT_RADIUS &&
      pullHit.normal &&
      pullHit.normal.y <= 0.7 &&
      !(pullHit.ref?.noEdgeWrap && pullHit.normal.y < 0.7)
    ) {
      ctrl.grappleSystem.detach();
      if (pullHit.climbable === false) {
        deflectFromNonStick(ctrl, pullHit.point, pullHit.normal || WORLD_UP, false);
        return;
      }
      beginSwingImpactRoll(ctrl, pullHit.point, pullHit.normal || WORLD_UP, pullHit);
      return;
    }
  }

  ctrl.collisionWorld.resolveHorizontalCollisions(ctrl.pos, 0.18, 0.26);
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);

  const bounds = ctrl.collisionWorld.shaftBounds;
  ctrl.pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, ctrl.pos.x));
  ctrl.pos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, ctrl.pos.z));

  const horiz = Math.hypot(ctrl.vel.x, ctrl.vel.z);
  if (horiz > 0.4) {
    _facingDir.set(ctrl.vel.x / horiz, 0, ctrl.vel.z / horiz);
    ctrl.forward.lerp(_facingDir, Math.min(1, stepDt * 10)).normalize();
  }
}

export function stepWebZip(ctrl, dt) {
  const anchor = ctrl.grappleSystem.activeAnchor;
  ctrl.grappleSystem.zipElapsed += dt;
  ctrl.groundSpeed = 0;

  _anchorDelta.subVectors(anchor, ctrl.pos);
  const dist = _anchorDelta.length();
  const zipSpeed = 24;
  const step = zipSpeed * dt;

  if (dist > 0.05) {
    _sweepDir.copy(_anchorDelta).divideScalar(dist);
    const hit = ctrl.collisionWorld.raycastSurface(
      ctrl.pos,
      _sweepDir,
      Math.min(dist, step + 0.24),
      0.1,
    );
    if (hit && hit.distance <= step + 0.18) {
      ctrl.grappleSystem.detach();
      if (hit.climbable === false) {
        deflectFromNonStick(ctrl, hit.point, hit.normal, false);
        return;
      }
      ctrl.pos.copy(hit.point).addScaledVector(hit.normal, 0.02);
      ctrl.surfaceNormal.copy(hit.normal).normalize();
      ctrl._orthogonalizeForward();
      ctrl.vel.set(0, 0, 0);
      ctrl.grounded = true;
      ctrl.airborneTime = 0;
      ctrl.currentSupport = {
        type: hit.type || 'box',
        y: ctrl.pos.y,
        ref: hit.ref || null,
        normal: ctrl.surfaceNormal.clone(),
        surfaceMaterial: hit.surfaceMaterial || 'stone',
      };
      ctrl.ridingGear = hit.type === 'gear' ? hit.ref : null;
      ctrl.rig.triggerLandPulse(0.75);
      if (ctrl.onLand) {
        ctrl.onLand(ctrl.currentSupport.surfaceMaterial, 0.75);
      }
      return;
    }
  }

  if (dist <= step + 0.35 || ctrl.grappleSystem.zipElapsed > 1.35) {
    const normal = ctrl.grappleSystem.activeNormal;
    ctrl.pos.copy(anchor).addScaledVector(normal, 0.04);
    ctrl.surfaceNormal.copy(normal).normalize();
    ctrl._orthogonalizeForward();
    ctrl.vel.set(0, 0, 0);
    ctrl.grounded = true;
    ctrl.airborneTime = 0;
    ctrl.currentSupport = {
      type: 'box',
      y: ctrl.pos.y,
      ref: null,
      normal: ctrl.surfaceNormal.clone(),
      surfaceMaterial: 'stone',
    };
    ctrl.ridingGear = null;
    ctrl.grappleSystem.detach();
    ctrl.rig.triggerLandPulse(0.75);
    if (ctrl.onLand) {
      ctrl.onLand('stone', 0.75);
    }
    return;
  }

  _anchorDelta.divideScalar(dist);
  ctrl.vel.copy(_anchorDelta).multiplyScalar(zipSpeed);
  ctrl.pos.addScaledVector(_anchorDelta, step);
  const horiz = Math.hypot(_anchorDelta.x, _anchorDelta.z);
  if (horiz > 0.15) {
    _facingDir.set(_anchorDelta.x / horiz, 0, _anchorDelta.z / horiz);
    ctrl.forward.lerp(_facingDir, Math.min(1, dt * 14)).normalize();
  }
}
