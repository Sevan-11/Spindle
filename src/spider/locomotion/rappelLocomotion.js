import { Vector3 } from 'three';
import {
  MAX_DRAGLINE_LENGTH,
  MAX_RAPPEL_LENGTH,
  MIN_RAPPEL_LENGTH,
  RAPPEL_REEL_SPEED,
  RAPPEL_SWAY_ACCEL,
  RAPPEL_SWAY_DAMPING,
} from '../../config/constants.js';
import {
  MAX_PHYSICS_DT,
  MAX_SWING_AIR_SPEED,
  SPIDER_FOOT_RADIUS,
  WORLD_UP,
} from './constants.js';
import { clampSafeVelocity } from './airborneLocomotion.js';
import { syncSilkButtonLabel } from './pounceAndSilk.js';

const _rayOrigin = new Vector3();
const _rayDir = new Vector3();
const _edgeDir = new Vector3();
const _edgeOrigin = new Vector3();
const _camRight = new Vector3();
const _camUp = new Vector3();
const _camFwd = new Vector3();
const _prevPos = new Vector3();
const _stepDelta = new Vector3();

export function enterRappelFromDragline(ctrl) {
  ctrl._rappelAnchor.copy(ctrl.draglineAnchor);
  ctrl._rappelStartPos.copy(ctrl.draglineAnchor).addScaledVector(ctrl.draglineNormal, SPIDER_FOOT_RADIUS);
  ctrl._rappelStartNormal.copy(ctrl.draglineNormal).normalize();

  // Automatic ledge-lip wrap when anchor sits back on a roof/ledge (> 0.35m) & line of sight is obstructed
  const horizDist = Math.hypot(
    ctrl.pos.x - ctrl.draglineAnchor.x,
    ctrl.pos.z - ctrl.draglineAnchor.z,
  );
  if (ctrl.draglineNormal.y > 0.5 && horizDist > 0.35) {
    _rayDir.subVectors(ctrl.draglineAnchor, ctrl.pos);
    const dist = _rayDir.length();
    if (dist > 0.1) {
      _rayDir.divideScalar(dist);
      const losHit = ctrl.collisionWorld.raycastSurface(ctrl.pos, _rayDir, dist - 0.1, 0);
      if (losHit && losHit.distance < dist - 0.15) {
        _edgeDir.set(ctrl.draglineAnchor.x - ctrl.pos.x, 0, ctrl.draglineAnchor.z - ctrl.pos.z);
        if (_edgeDir.lengthSq() > 1e-4) {
          _edgeDir.normalize();
          _edgeOrigin.set(ctrl.pos.x, ctrl.draglineAnchor.y - 0.08, ctrl.pos.z);
          const edgeHit = ctrl.collisionWorld.raycastSurface(_edgeOrigin, _edgeDir, horizDist + 0.5, 0);
          if (edgeHit) {
            const outNormal = edgeHit.normal || _edgeDir.clone().negate();
            ctrl._rappelAnchor.set(
              edgeHit.point.x + outNormal.x * 0.22,
              ctrl.draglineAnchor.y + 0.02,
              edgeHit.point.z + outNormal.z * 0.22,
            );
            ctrl._rappelStartPos.copy(ctrl._rappelAnchor).addScaledVector(WORLD_UP, SPIDER_FOOT_RADIUS);
          }
        }
      }
    }
  }

  if (ctrl.grounded && ctrl.draglineNormal.y < -0.35) {
    ctrl.pos.y -= 0.25;
  }
  ctrl._rappelLength = Math.max(
    MIN_RAPPEL_LENGTH,
    Math.min(MAX_RAPPEL_LENGTH, ctrl.pos.distanceTo(ctrl._rappelAnchor)),
  );
  ctrl._rappelSwayVel.set(ctrl.vel.x * 0.4, 0, ctrl.vel.z * 0.4);
  ctrl._rappelReelDir = 0;
  ctrl.isRappelling = true;
  ctrl.grounded = false;
  ctrl.currentSupport = null;
  ctrl.ridingGear = null;
  ctrl.vel.set(0, 0, 0);
  ctrl.surfaceNormal.copy(WORLD_UP);
  syncSilkButtonLabel(ctrl);
  return true;
}

export function exitRappelToFall(ctrl) {
  ctrl.isRappelling = false;
  ctrl.isTethered = false;
  ctrl.vel.copy(ctrl._rappelSwayVel);
  ctrl.grappleSystem.detach();
  syncSilkButtonLabel(ctrl);
}

export function kickOffRappel(ctrl) {
  ctrl.isRappelling = false;
  ctrl.isTethered = false;
  ctrl.grappleSystem.detach();
  const hasStick = ctrl.moveDir.lengthSq() > 0.02;
  const dirX = hasStick ? ctrl.moveDir.x : ctrl.forward.x;
  const dirZ = hasStick ? ctrl.moveDir.z : ctrl.forward.z;
  ctrl.vel.set(
    dirX * 6.5 + ctrl._rappelSwayVel.x * 0.6,
    7.2,
    dirZ * 6.5 + ctrl._rappelSwayVel.z * 0.6,
  );
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);
  syncSilkButtonLabel(ctrl);
  if (ctrl.onPounceLaunch) ctrl.onPounceLaunch();
}

export function stepRappel(ctrl, dt, rawInput, followCam) {
  const stepDt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
  const stickX = rawInput ? rawInput.moveX || 0 : 0;
  const stickY = rawInput ? rawInput.moveZ || 0 : 0;
  ctrl._rappelReelDir = Math.abs(stickY) > 0.1 ? stickY : 0;

  _rayOrigin.set(ctrl.pos.x, ctrl.pos.y + 0.35, ctrl.pos.z);
  _rayDir.set(0, -1, 0);
  const downHit = ctrl.collisionWorld.raycastSurface(
    _rayOrigin,
    _rayDir,
    0.35 + SPIDER_FOOT_RADIUS + 0.18,
    0,
  );
  const floorNear = !!(downHit && downHit.distance <= 0.35 + SPIDER_FOOT_RADIUS + 0.12);

  if (Math.abs(stickY) > 0.1 && !(stickY > 0 && floorNear)) {
    ctrl._rappelLength = Math.max(
      MIN_RAPPEL_LENGTH,
      Math.min(MAX_RAPPEL_LENGTH, ctrl._rappelLength + stickY * RAPPEL_REEL_SPEED * stepDt),
    );
  }

  // Climb back onto the top ledge when reeled all the way in
  if (ctrl._rappelLength <= MIN_RAPPEL_LENGTH + 0.02 && stickY < -0.1) {
    ctrl.isRappelling = false;
    ctrl.isTethered = false;
    ctrl.grappleSystem.detach();
    ctrl.pos.copy(ctrl._rappelStartPos);
    ctrl.surfaceNormal.copy(ctrl._rappelStartNormal);
    ctrl._orthogonalizeForward();
    ctrl.vel.set(0, 0, 0);
    ctrl.grounded = true;
    ctrl.airborneTime = 0;
    syncSilkButtonLabel(ctrl);
    return;
  }

  _prevPos.copy(ctrl.pos);

  if (followCam && Math.abs(stickX) > 0.08) {
    followCam.getBasisVectors(_camRight, _camUp, _camFwd);
    _camRight.y = 0;
    if (_camRight.lengthSq() > 1e-4) {
      _camRight.normalize();
      ctrl._rappelSwayVel.x += _camRight.x * stickX * RAPPEL_SWAY_ACCEL * stepDt;
      ctrl._rappelSwayVel.z += _camRight.z * stickX * RAPPEL_SWAY_ACCEL * stepDt;
    }
  }
  ctrl._rappelSwayVel.x += (ctrl._rappelAnchor.x - ctrl.pos.x) * 4.5 * stepDt;
  ctrl._rappelSwayVel.z += (ctrl._rappelAnchor.z - ctrl.pos.z) * 4.5 * stepDt;
  ctrl._rappelSwayVel.multiplyScalar(Math.exp(-RAPPEL_SWAY_DAMPING * stepDt));

  ctrl.pos.x += ctrl._rappelSwayVel.x * stepDt;
  ctrl.pos.z += ctrl._rappelSwayVel.z * stepDt;
  const dx = ctrl.pos.x - ctrl._rappelAnchor.x;
  const dz = ctrl.pos.z - ctrl._rappelAnchor.z;
  const maxHoriz = Math.min(ctrl._rappelLength * 0.65, 3.2);
  const horizDist = Math.hypot(dx, dz);
  if (horizDist > maxHoriz && horizDist > 1e-4) {
    ctrl.pos.x = ctrl._rappelAnchor.x + (dx / horizDist) * maxHoriz;
    ctrl.pos.z = ctrl._rappelAnchor.z + (dz / horizDist) * maxHoriz;
  }
  const clampedHoriz = Math.min(horizDist, maxHoriz);
  const vertDrop = Math.sqrt(
    Math.max(0.04, ctrl._rappelLength * ctrl._rappelLength - clampedHoriz * clampedHoriz),
  );
  ctrl.pos.y = ctrl._rappelAnchor.y - vertDrop;

  // Per-frame displacement & NaN safety guard (maxStep = 0.85m)
  if (!Number.isFinite(ctrl.pos.x) || !Number.isFinite(ctrl.pos.y) || !Number.isFinite(ctrl.pos.z)) {
    ctrl.pos.copy(_prevPos);
    ctrl._rappelSwayVel.set(0, 0, 0);
  } else {
    _stepDelta.subVectors(ctrl.pos, _prevPos);
    const stepLen = _stepDelta.length();
    if (stepLen > 0.85) {
      ctrl.pos.copy(_prevPos).addScaledVector(_stepDelta, 0.85 / stepLen);
    }
  }

  // Horizontal wall sweep + 4 cardinal short probes so Spindle never clips walls
  ctrl.collisionWorld.resolveHorizontalCollisions(ctrl.pos, 0.18, 0.26);
  const probeLen = SPIDER_FOOT_RADIUS + 0.12;
  for (let dirIdx = 0; dirIdx < 4; dirIdx++) {
    const px = dirIdx === 0 ? 1 : dirIdx === 1 ? -1 : 0;
    const pz = dirIdx === 2 ? 1 : dirIdx === 3 ? -1 : 0;
    _rayDir.set(px, 0, pz);
    const wallHit = ctrl.collisionWorld.raycastSurface(ctrl.pos, _rayDir, probeLen, 0);
    if (wallHit && wallHit.distance < probeLen && wallHit.normal && Math.abs(wallHit.normal.y) < 0.7) {
      const push = probeLen - wallHit.distance;
      ctrl.pos.x += wallHit.normal.x * push;
      ctrl.pos.z += wallHit.normal.z * push;
      ctrl._rappelSwayVel.x *= 0.5;
      ctrl._rappelSwayVel.z *= 0.5;
    }
  }

  // Hard floor sweep from previous Y down to current Y so floors are never tunneled
  const sweepTopY = Math.max(_prevPos.y, ctrl.pos.y) + 0.35;
  const sweepDist = Math.max(
    0.35 + SPIDER_FOOT_RADIUS + 0.12,
    sweepTopY - ctrl.pos.y + SPIDER_FOOT_RADIUS + 0.1,
  );
  _rayOrigin.set(ctrl.pos.x, sweepTopY, ctrl.pos.z);
  _rayDir.set(0, -1, 0);
  const postDown = ctrl.collisionWorld.raycastSurface(_rayOrigin, _rayDir, sweepDist, 0);
  if (postDown && ctrl.pos.y <= postDown.point.y + SPIDER_FOOT_RADIUS + 0.08) {
    ctrl.isRappelling = false;
    if (ctrl.pos.distanceTo(ctrl.draglineAnchor) > MAX_DRAGLINE_LENGTH) {
      ctrl.isTethered = false;
    }
    ctrl.grappleSystem.detach();
    ctrl.pos.y = postDown.point.y + SPIDER_FOOT_RADIUS;
    ctrl.surfaceNormal.copy(postDown.normal || WORLD_UP).normalize();
    ctrl._orthogonalizeForward();
    ctrl.vel.set(0, 0, 0);
    ctrl.grounded = true;
    ctrl.airborneTime = 0;
    ctrl.currentSupport = {
      type: postDown.type || 'box',
      y: ctrl.pos.y,
      ref: postDown.ref || null,
      normal: ctrl.surfaceNormal.clone(),
      surfaceMaterial: postDown.surfaceMaterial || 'stone',
    };
    syncSilkButtonLabel(ctrl);
    ctrl.rig.triggerLandPulse(0.6);
  }
}
