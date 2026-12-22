import { Vector3 } from 'three';
import {
  GRAVITY,
  MOVING_SURFACE_JUMP_INHERIT,
  STRAND_JUMP_IMPULSE,
} from '../../config/constants.js';
import {
  AIR_ACCEL,
  MAX_PHYSICS_DT,
  MAX_SWING_AIR_SPEED,
  SPIDER_FOOT_RADIUS,
  WORLD_UP,
} from './constants.js';
import { deflectFromNonStick, findSupportStrictBox } from './groundedLocomotion.js';

const _strandNormal = new Vector3();
const _prevPos = new Vector3();
const _sweepDelta = new Vector3();
const _sweepDir = new Vector3();
const _tangentVel = new Vector3();

export function clampSafeVelocity(vel, maxSpeed = MAX_SWING_AIR_SPEED) {
  if (!Number.isFinite(vel.x) || !Number.isFinite(vel.y) || !Number.isFinite(vel.z)) {
    vel.set(0, 0, 0);
    return;
  }
  const spdSq = vel.lengthSq();
  if (spdSq > maxSpeed * maxSpeed) {
    vel.multiplyScalar(maxSpeed / Math.sqrt(spdSq));
  }
}

export function performGroundOrStrandJump(ctrl, onEnterRappel) {
  const normal = ctrl.surfaceNormal;
  if (ctrl.isTethered && normal.y < -0.35) {
    onEnterRappel();
    return true;
  }

  if (ctrl.currentSupport?.type === 'silk' && ctrl.currentSupport.ref) {
    const midWeight = ctrl.grappleSystem.getStrandNormalAndMidpoint(
      ctrl.currentSupport.ref,
      ctrl.pos,
      _strandNormal,
    );
    const boost = STRAND_JUMP_IMPULSE * (0.75 + 0.35 * midWeight);
    ctrl.vel.copy(_strandNormal).multiplyScalar(boost);
    if (ctrl.moveDir.lengthSq() > 0.01) {
      ctrl.vel.x += ctrl.moveDir.x * 3.5;
      ctrl.vel.z += ctrl.moveDir.z * 3.5;
    }
    clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);
    ctrl.grappleSystem.triggerStrandTwang(ctrl.currentSupport.ref, 1);
    ctrl.pos.addScaledVector(_strandNormal, 0.22);
    ctrl.grounded = false;
    ctrl.coyoteTimer = 0;
    ctrl.airborneTime = 0.08;
    ctrl.currentSupport = null;
    ctrl.ridingGear = null;
    ctrl.surfaceNormal.copy(WORLD_UP);
    ctrl._orthogonalizeForward();
    if (ctrl.onPounceLaunch) ctrl.onPounceLaunch();
    return true;
  }

  const hasMove = ctrl.moveDir.lengthSq() > 0.01;
  const horizSpeed = hasMove ? Math.max(6.8, ctrl.groundSpeed + 1.2) : 2.2;
  const dirX = hasMove ? ctrl.moveDir.x : ctrl.forward.x;
  const dirZ = hasMove ? ctrl.moveDir.z : ctrl.forward.z;

  const jumpY =
    normal.y < -0.25 ? Math.min(-2.0, normal.y * 5.2 - 1.2) : Math.max(7.6, normal.y * 8.4 + 2.2);
  ctrl.vel.set(normal.x * 5.2 + dirX * horizSpeed, jumpY, normal.z * 5.2 + dirZ * horizSpeed);
  if (ctrl._movingSurfaceVel.lengthSq() > 1e-4) {
    ctrl.vel.addScaledVector(ctrl._movingSurfaceVel, MOVING_SURFACE_JUMP_INHERIT);
    ctrl._movingSurfaceVel.set(0, 0, 0);
  }
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);
  ctrl.pos.addScaledVector(normal, 0.16);
  ctrl.grounded = false;
  ctrl.impactRollTimer = 0;
  ctrl.impactRollVel.set(0, 0, 0);
  ctrl.coyoteTimer = 0;
  ctrl.airborneTime = 0;
  ctrl.currentSupport = null;
  ctrl.ridingGear = null;
  ctrl.surfaceNormal.copy(WORLD_UP);
  const horiz = Math.hypot(ctrl.vel.x, ctrl.vel.z);
  if (horiz > 0.25) {
    ctrl.forward.set(ctrl.vel.x / horiz, 0, ctrl.vel.z / horiz);
  }
  ctrl._orthogonalizeForward();
  if (ctrl.onPounceLaunch) {
    ctrl.onPounceLaunch();
  }
  return true;
}

export function stepAirborne(ctrl, dt, moveMag) {
  const stepDt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
  ctrl.groundSpeed = 0;
  ctrl.airborneTime += stepDt;

  if (ctrl.postGrappleAirDampTimer > 0) {
    ctrl.postGrappleAirDampTimer = Math.max(0, ctrl.postGrappleAirDampTimer - stepDt);
  }

  if (moveMag > 0.08) {
    const zScale = ctrl.postGrappleAirDampTimer > 0 && ctrl.moveDir.z < 0 ? 0.2 : 1;
    ctrl.vel.x += ctrl.moveDir.x * AIR_ACCEL * moveMag * stepDt;
    ctrl.vel.z += ctrl.moveDir.z * AIR_ACCEL * zScale * moveMag * stepDt;
    if (ctrl.postGrappleAirDampTimer > 0) {
      ctrl.vel.z = Math.max(ctrl.vel.z, -6.2);
    }
    const horizSpd = Math.hypot(ctrl.vel.x, ctrl.vel.z);
    if (horizSpd > 10.5) {
      ctrl.vel.x = (ctrl.vel.x / horizSpd) * 10.5;
      ctrl.vel.z = (ctrl.vel.z / horizSpd) * 10.5;
    }
    ctrl.forward.lerp(ctrl.moveDir, Math.min(1, stepDt * 8));
    ctrl.forward.y = 0;
    if (ctrl.forward.lengthSq() > 1e-4) {
      ctrl.forward.normalize();
    }
  }

  _prevPos.copy(ctrl.pos);
  const prevVelY = ctrl.vel.y;
  ctrl.vel.y = Math.max(ctrl.vel.y + GRAVITY * stepDt, -26);
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);

  const avgVelY = 0.5 * (prevVelY + ctrl.vel.y);
  ctrl.pos.x += ctrl.vel.x * stepDt;
  ctrl.pos.y += avgVelY * stepDt;
  ctrl.pos.z += ctrl.vel.z * stepDt;

  const bounds = ctrl.collisionWorld.shaftBounds;
  ctrl.pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, ctrl.pos.x));
  ctrl.pos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, ctrl.pos.z));

  if (ctrl.airborneTime >= 0.08) {
    _sweepDelta.subVectors(ctrl.pos, _prevPos);
    const sweepDist = _sweepDelta.length();
    if (sweepDist > 1e-4) {
      _sweepDir.copy(_sweepDelta).divideScalar(sweepDist);
      const hit = ctrl.collisionWorld.raycastSurface(_prevPos, _sweepDir, sweepDist + 0.16, 0.14);
      if (
        hit &&
        _sweepDir.dot(hit.normal) < 0.15 &&
        !(hit.ref?.noEdgeWrap && hit.normal.y < 0.7) &&
        (hit.type !== 'gear' || hit.distance <= sweepDist + 0.01)
      ) {
        if (hit.climbable === false) {
          deflectFromNonStick(ctrl, hit.point, hit.normal, false);
          return;
        }
        const impact = Math.min(1, ctrl.vel.length() / 14);
        const surfaceMat =
          hit.surfaceMaterial ||
          (hit.type === 'gear' ? 'brass' : hit.type === 'silk' ? 'silk' : 'timber');
        ctrl.pos.copy(hit.point);
        ctrl.surfaceNormal.copy(hit.normal).normalize();
        _tangentVel
          .copy(ctrl.vel)
          .addScaledVector(ctrl.surfaceNormal, -ctrl.vel.dot(ctrl.surfaceNormal));
        if (_tangentVel.lengthSq() > 0.09) {
          ctrl.forward.copy(_tangentVel).normalize();
        }
        ctrl._orthogonalizeForward();
        ctrl.vel.set(0, 0, 0);
        ctrl.grounded = true;
        ctrl.airborneTime = 0;
        ctrl.postGrappleAirDampTimer = 0;
        ctrl.currentSupport = {
          type: hit.type,
          y: hit.point.y,
          ref: hit.ref,
          normal: ctrl.surfaceNormal.clone(),
          snapX: hit.snapX,
          snapZ: hit.snapZ,
          surfaceMaterial: surfaceMat,
        };
        ctrl.ridingGear = hit.type === 'gear' ? hit.ref : null;
        ctrl.rig.triggerLandPulse(impact);
        if (ctrl.onLand) ctrl.onLand(surfaceMat, impact);
        return;
      }
    }
  }

  if (ctrl.vel.y <= 2) {
    const sup = findSupportStrictBox(
      ctrl.collisionWorld,
      ctrl.pos.x,
      ctrl.pos.y,
      ctrl.pos.z,
      SPIDER_FOOT_RADIUS + 0.03,
      0.44,
      0.38,
    );
    const landedGear =
      sup &&
      sup.type === 'gear' &&
      ctrl.vel.y <= 0.15 &&
      _prevPos.y >= sup.y - 0.02 &&
      ctrl.pos.y <= sup.y + 0.015 &&
      (ctrl.airborneTime < 0.08 ? ctrl.pos.y >= sup.y - 0.25 : ctrl.pos.y >= sup.y - 0.02) &&
      ctrl.collisionWorld.isPointOnGear(sup.ref, ctrl.pos.x, ctrl.pos.z, 0.14);
    const landedSolid =
      sup &&
      sup.type !== 'gear' &&
      (sup.type !== 'box' || ctrl.airborneTime >= 0.08 || _prevPos.y > sup.y + 0.01) &&
      _prevPos.y >= sup.y - 0.44 &&
      ctrl.pos.y <= sup.y + 0.34;
    if (landedGear || landedSolid) {
      const impact = Math.min(1, Math.abs(ctrl.vel.y) / 14);
      const surfaceMat =
        sup.surfaceMaterial ||
        (sup.type === 'gear' ? 'brass' : sup.type === 'silk' ? 'silk' : 'timber');
      ctrl.pos.y = sup.y;
      ctrl.vel.set(0, 0, 0);
      ctrl.surfaceNormal.copy(WORLD_UP);
      ctrl._orthogonalizeForward();
      ctrl.grounded = true;
      ctrl.airborneTime = 0;
      ctrl.postGrappleAirDampTimer = 0;
      ctrl.currentSupport = sup;
      ctrl.ridingGear = sup.type === 'gear' ? sup.ref : null;
      ctrl.rig.triggerLandPulse(impact);
      if (ctrl.onLand) ctrl.onLand(surfaceMat, impact);
    }
  }

  if (!ctrl.grounded) {
    ctrl.collisionWorld.resolveHorizontalCollisions(ctrl.pos, 0.18);
  }
}
