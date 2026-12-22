import { Quaternion, Vector3 } from 'three';
import { SPRINT_MULTIPLIER } from '../../config/constants.js';
import {
  CRAWL_SPEED,
  IMPACT_ROLL_DURATION,
  MAX_PHYSICS_DT,
  MAX_SWING_AIR_SPEED,
  SILK_CRAWL_SPEED,
  SPIDER_FOOT_RADIUS,
  WORLD_UP,
} from './constants.js';

const _tangent = new Vector3();
const _rayOrigin = new Vector3();
const _rayDir = new Vector3();
const _nextPos = new Vector3();
const _wrapOrigin = new Vector3();
const _wrapDir = new Vector3();
const _alignQuat = new Quaternion();

export function findSupportStrictBox(collisionWorld, x, y, z, pad, up, down) {
  const strict = collisionWorld.findSupport(x, y, z, Math.min(pad, 0.04), up, down);
  if (strict) return strict;
  if (pad > 0.04) {
    const wide = collisionWorld.findSupport(x, y, z, pad, up, down);
    if (wide && wide.type !== 'box') return wide;
  }
  return null;
}

export function transitionToSurface(ctrl, point, normal, ref, surfaceMaterial = 'timber') {
  if (Math.max(-1, Math.min(1, ctrl.surfaceNormal.dot(normal))) > -0.999) {
    _alignQuat.setFromUnitVectors(ctrl.surfaceNormal, normal);
    ctrl.forward.applyQuaternion(_alignQuat);
  }
  ctrl.surfaceNormal.copy(normal).normalize();
  ctrl._orthogonalizeForward();
  ctrl.pos.copy(point);
  ctrl.vel.set(0, 0, 0);
  ctrl.grounded = true;
  ctrl.ridingGear = null;
  ctrl.edgeWrapCooldown = 0.035;
  ctrl.currentSupport = {
    type: 'box',
    y: point.y,
    ref,
    normal: ctrl.surfaceNormal.clone(),
    surfaceMaterial,
  };
}

export function deflectFromNonStick(ctrl, hitPoint, hitNormal, fromGrounded) {
  const pushX = Math.abs(hitNormal.x) > 0.25 ? hitNormal.x : ctrl.surfaceNormal.x;
  const pushZ = Math.abs(hitNormal.z) > 0.25 ? hitNormal.z : ctrl.surfaceNormal.z;
  if (fromGrounded) {
    ctrl.pos.x += pushX * 0.22;
    ctrl.pos.y = Math.min(ctrl.pos.y, hitPoint.y - (hitNormal.y < -0.5 ? 0.16 : 0.04));
    ctrl.pos.z += pushZ * 0.22;
    ctrl.grounded = false;
    ctrl.airborneTime = 0;
    ctrl.currentSupport = null;
    ctrl.ridingGear = null;
    ctrl.surfaceNormal.copy(WORLD_UP);
    ctrl._orthogonalizeForward();
    ctrl.vel.set(pushX * 2, -2.4, pushZ * 2);
  } else {
    ctrl.pos.copy(hitPoint).addScaledVector(hitNormal, 0.22);
    ctrl.grounded = false;
    ctrl.vel.x = pushX * 2.4;
    ctrl.vel.z = pushZ * 2.4;
    ctrl.vel.y = Math.min(ctrl.vel.y * 0.2, -1.9);
  }
  ctrl.nonStickSlipCount += 1;
  if (ctrl.onNonStickSlip) {
    ctrl.onNonStickSlip();
  }
}

export function detachToFall(ctrl, velX, velZ) {
  ctrl.grounded = false;
  ctrl.impactRollTimer = 0;
  ctrl.impactRollVel.set(0, 0, 0);
  ctrl.airborneTime = 0;
  ctrl.currentSupport = null;
  ctrl.ridingGear = null;
  ctrl.surfaceNormal.copy(WORLD_UP);
  ctrl._orthogonalizeForward();
  ctrl.vel.set(velX, -0.5, velZ);
}

export function stepFocusAim(ctrl, dt) {
  ctrl.groundSpeed = 0;
  _tangent
    .copy(ctrl.focusPounce.launchVel)
    .addScaledVector(ctrl.surfaceNormal, -ctrl.focusPounce.launchVel.dot(ctrl.surfaceNormal));
  if (_tangent.lengthSq() > 0.04) {
    _tangent.normalize();
    ctrl.forward.lerp(_tangent, Math.min(1, dt * 16)).normalize();
    ctrl._orthogonalizeForward();
  }
  if (ctrl.surfaceNormal.y > 0.7 && (ctrl.ridingGear || ctrl.currentSupport?.type === 'silk')) {
    const sup = ctrl.collisionWorld.findSupport(
      ctrl.pos.x,
      ctrl.pos.y,
      ctrl.pos.z,
      SPIDER_FOOT_RADIUS,
      0.3,
      0.35,
    );
    if (sup) {
      ctrl.pos.y = sup.y;
      ctrl.currentSupport = sup;
      ctrl.ridingGear = sup.type === 'gear' ? sup.ref : null;
    } else {
      ctrl.grounded = false;
      ctrl.ridingGear = null;
      ctrl.focusPounce.cancel();
    }
  }
}

export function stepGrounded(ctrl, dt, moveMag) {
  const stepDt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
  const onSilk = Boolean(ctrl.currentSupport && ctrl.currentSupport.type === 'silk');
  const sprintScale = 1 + (SPRINT_MULTIPLIER - 1) * ctrl._sprintBlend;
  const speed = moveMag * (onSilk ? SILK_CRAWL_SPEED : CRAWL_SPEED) * sprintScale;
  ctrl.groundSpeed = speed;

  if (moveMag <= 0.08) {
    if (ctrl.surfaceNormal.y > 0.7) {
      const sup = findSupportStrictBox(
        ctrl.collisionWorld,
        ctrl.pos.x,
        ctrl.pos.y,
        ctrl.pos.z,
        SPIDER_FOOT_RADIUS,
        0.35,
        0.32,
      );
      if (sup) {
        ctrl.pos.y = sup.y;
        const boxRef = sup.type === 'box' ? sup.ref : null;
        if (
          !(
            onSilk &&
            boxRef &&
            (ctrl.pos.x < boxRef.minX ||
              ctrl.pos.x > boxRef.maxX ||
              ctrl.pos.z < boxRef.minZ ||
              ctrl.pos.z > boxRef.maxZ)
          )
        ) {
          ctrl.currentSupport = sup;
        }
        ctrl.ridingGear = sup.type === 'gear' ? sup.ref : null;
      } else {
        detachToFall(ctrl, 0, 0);
      }
    }
    return;
  }

  const moveDir = ctrl.moveDir;
  ctrl.forward.lerp(moveDir, Math.min(1, stepDt * 15));
  ctrl._orthogonalizeForward();

  const moveStep = speed * stepDt;
  ctrl._stepDistAccum += moveStep;
  if (ctrl._stepDistAccum >= 0.46) {
    ctrl._stepDistAccum = 0;
    if (ctrl.onScuttleStep) {
      const mat = ctrl.currentSupport?.surfaceMaterial || (ctrl.ridingGear ? 'brass' : 'timber');
      ctrl.onScuttleStep(mat);
    }
  }

  // Forward concave corner / wall climb transition
  if (ctrl.edgeWrapCooldown <= 0) {
    _rayOrigin.copy(ctrl.pos).addScaledVector(ctrl.surfaceNormal, 0.16);
    const fwdHit = ctrl.collisionWorld.raycastBoxes(
      _rayOrigin,
      moveDir,
      moveStep + 0.24 + 0.08 * ctrl._sprintBlend,
      0,
    );
    if (fwdHit && !(fwdHit.ref?.isRampStep && fwdHit.normal.y < 0.5)) {
      if (fwdHit.climbable === false) {
        deflectFromNonStick(ctrl, fwdHit.point, fwdHit.normal, true);
        return;
      }
      if (fwdHit.normal.dot(ctrl.surfaceNormal) < 0.65) {
        transitionToSurface(ctrl, fwdHit.point, fwdHit.normal, fwdHit.ref, fwdHit.surfaceMaterial);
        return;
      }
    }
  }

  _nextPos.copy(ctrl.pos).addScaledVector(moveDir, moveStep);
  const bounds = ctrl.collisionWorld.shaftBounds;
  _nextPos.x = Math.max(bounds.minX, Math.min(bounds.maxX, _nextPos.x));
  _nextPos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, _nextPos.z));

  let gearOrSilkSupport = null;
  if (ctrl.surfaceNormal.y > 0.7) {
    gearOrSilkSupport = ctrl.collisionWorld.findSupport(
      _nextPos.x,
      _nextPos.y,
      _nextPos.z,
      SPIDER_FOOT_RADIUS,
      0.42,
      0.32,
    );
    if (gearOrSilkSupport && (gearOrSilkSupport.type === 'gear' || gearOrSilkSupport.type === 'silk')) {
      ctrl.pos.set(_nextPos.x, gearOrSilkSupport.y, _nextPos.z);
      ctrl.vel.set(0, 0, 0);
      ctrl.surfaceNormal.copy(WORLD_UP);
      ctrl.currentSupport = gearOrSilkSupport;
      ctrl.ridingGear = gearOrSilkSupport.type === 'gear' ? gearOrSilkSupport.ref : null;
      if (gearOrSilkSupport.type === 'silk') {
        const snapBlend = Math.min(1, stepDt * 8.5);
        ctrl.pos.x += (gearOrSilkSupport.snapX - ctrl.pos.x) * snapBlend;
        ctrl.pos.z += (gearOrSilkSupport.snapZ - ctrl.pos.z) * snapBlend;
      }
      return;
    }
  }

  // Downward surface-normal raycast to stay adhered on 360° faces
  _rayOrigin.copy(_nextPos).addScaledVector(ctrl.surfaceNormal, 0.26);
  _rayDir.copy(ctrl.surfaceNormal).negate();
  const surfaceHit = ctrl.collisionWorld.raycastBoxes(_rayOrigin, _rayDir, 0.64, 0);
  if (surfaceHit) {
    if (surfaceHit.climbable === false) {
      deflectFromNonStick(ctrl, surfaceHit.point, surfaceHit.normal, true);
      return;
    }
    if (surfaceHit.normal.dot(ctrl.surfaceNormal) > 0.7) {
      ctrl.pos.copy(surfaceHit.point);
      ctrl.vel.set(0, 0, 0);
      ctrl.surfaceNormal.copy(surfaceHit.normal);
      ctrl.currentSupport = {
        type: 'box',
        y: surfaceHit.point.y,
        ref: surfaceHit.ref,
        normal: surfaceHit.normal,
        surfaceMaterial: surfaceHit.surfaceMaterial || 'timber',
      };
      ctrl.ridingGear = null;
      return;
    }
  }

  // Smooth step-off from silk bridge onto adjacent box ledge
  let wideSilkStepOff = false;
  if (onSilk && !gearOrSilkSupport && ctrl.surfaceNormal.y > 0.7) {
    const wideBox = ctrl.collisionWorld.findSupport(
      _nextPos.x,
      _nextPos.y,
      _nextPos.z,
      0.38,
      0.32,
      0.32,
    );
    if (wideBox && wideBox.type === 'box') {
      gearOrSilkSupport = wideBox;
      wideSilkStepOff = true;
    }
  }
  if (onSilk && gearOrSilkSupport && gearOrSilkSupport.type === 'box') {
    const box = gearOrSilkSupport.ref;
    const clampedX = Math.max(box.minX + 0.01, Math.min(box.maxX - 0.01, _nextPos.x));
    const clampedZ = Math.max(box.minZ + 0.01, Math.min(box.maxZ - 0.01, _nextPos.z));
    const inwardDot = moveDir.x * (clampedX - _nextPos.x) + moveDir.z * (clampedZ - _nextPos.z);
    ctrl.vel.set(0, 0, 0);
    ctrl.surfaceNormal.copy(WORLD_UP);
    ctrl.ridingGear = null;
    if (wideSilkStepOff || inwardDot >= -1e-4) {
      ctrl.pos.set(clampedX, gearOrSilkSupport.y, clampedZ);
      ctrl.currentSupport = gearOrSilkSupport;
    } else {
      ctrl.pos.set(_nextPos.x, gearOrSilkSupport.y, _nextPos.z);
    }
    return;
  }

  // Convex 90° edge-wrap probe
  if (
    !ctrl.ridingGear &&
    (!ctrl.currentSupport ||
      (ctrl.currentSupport.type === 'box' && !ctrl.currentSupport.ref?.noEdgeWrap)) &&
    ctrl.edgeWrapCooldown <= 0
  ) {
    _wrapOrigin.copy(_nextPos).addScaledVector(moveDir, 0.16).addScaledVector(ctrl.surfaceNormal, -0.18);
    _wrapDir.copy(moveDir).negate();
    let wrapHit = ctrl.collisionWorld.raycastBoxes(_wrapOrigin, _wrapDir, 0.82, 0.02);
    if (!wrapHit) {
      _wrapOrigin.copy(_nextPos).addScaledVector(ctrl.surfaceNormal, -0.24);
      _wrapDir.copy(ctrl.pos).addScaledVector(ctrl.surfaceNormal, -0.24).sub(_wrapOrigin);
      const wrapDist = _wrapDir.length();
      if (wrapDist > 1e-4) {
        _wrapDir.divideScalar(wrapDist);
        wrapHit = ctrl.collisionWorld.raycastBoxes(_wrapOrigin, _wrapDir, wrapDist + 0.55, 0.03);
      }
    }
    if (wrapHit && !(wrapHit.ref?.noEdgeWrap && wrapHit.normal.y < 0.7)) {
      if (wrapHit.climbable === false) {
        deflectFromNonStick(ctrl, wrapHit.point, wrapHit.normal, true);
        return;
      }
      if (wrapHit.normal.dot(ctrl.surfaceNormal) < 0.5) {
        transitionToSurface(ctrl, wrapHit.point, wrapHit.normal, wrapHit.ref, wrapHit.surfaceMaterial);
        return;
      }
    }
  }

  detachToFall(ctrl, moveDir.x * speed * 0.72, moveDir.z * speed * 0.72);
}

export function beginSwingImpactRoll(ctrl, hitPoint, hitNormal, hitInfo) {
  ctrl.pos.copy(hitPoint);
  ctrl.surfaceNormal.copy(hitNormal).normalize();
  const vn = ctrl.vel.dot(ctrl.surfaceNormal);
  if (vn < 0) {
    ctrl.vel.addScaledVector(ctrl.surfaceNormal, -vn);
  }
  ctrl._clampSafeVelocity(MAX_SWING_AIR_SPEED);

  ctrl.impactRollVel.copy(ctrl.vel).multiplyScalar(0.5);
  const tangSpd = ctrl.impactRollVel.length();
  if (tangSpd > 7.5) {
    ctrl.impactRollVel.multiplyScalar(7.5 / tangSpd);
  }
  if (tangSpd > 0.35) {
    ctrl.forward.copy(ctrl.impactRollVel).normalize();
  }
  ctrl._orthogonalizeForward();
  ctrl.vel.set(0, 0, 0);
  ctrl.grounded = true;
  ctrl.airborneTime = 0;
  ctrl.impactRollTimer = IMPACT_ROLL_DURATION;
  ctrl.groundSpeed = ctrl.impactRollVel.length();
  ctrl.currentSupport = {
    type: hitInfo?.type || 'box',
    y: ctrl.pos.y,
    ref: hitInfo?.ref || null,
    normal: ctrl.surfaceNormal.clone(),
    surfaceMaterial: hitInfo?.surfaceMaterial || 'stone',
  };
  ctrl.ridingGear = hitInfo?.type === 'gear' ? hitInfo.ref : null;
  ctrl.rig.triggerLandPulse(0.85);
  if (ctrl.onLand) {
    ctrl.onLand(ctrl.currentSupport.surfaceMaterial, 0.85);
  }
}

export function stepImpactRoll(ctrl, dt, moveMag) {
  const stepDt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
  ctrl.impactRollTimer = Math.max(0, ctrl.impactRollTimer - stepDt);
  ctrl.impactRollVel.multiplyScalar(Math.exp(-8.5 * stepDt));

  if (moveMag > 0.08 && ctrl.impactRollTimer < IMPACT_ROLL_DURATION * 0.55) {
    _tangent
      .copy(ctrl.moveDir)
      .addScaledVector(ctrl.surfaceNormal, -ctrl.moveDir.dot(ctrl.surfaceNormal));
    if (_tangent.lengthSq() > 1e-4) {
      _tangent.normalize().multiplyScalar(CRAWL_SPEED * moveMag);
      ctrl.impactRollVel.lerp(_tangent, Math.min(1, stepDt * 8));
    }
  }

  ctrl.impactRollVel.addScaledVector(
    ctrl.surfaceNormal,
    -ctrl.impactRollVel.dot(ctrl.surfaceNormal),
  );
  const rollSpd = ctrl.impactRollVel.length();
  const stepDist = rollSpd * stepDt;

  if (stepDist > 1e-4) {
    _rayDir.copy(ctrl.impactRollVel).divideScalar(rollSpd);
    _rayOrigin
      .copy(ctrl.pos)
      .addScaledVector(ctrl.surfaceNormal, 0.16)
      .addScaledVector(_rayDir, -0.05);
    const fwdHit = ctrl.collisionWorld.raycastBoxes(_rayOrigin, _rayDir, stepDist + 0.29, 0);
    if (fwdHit && !(fwdHit.ref?.noEdgeWrap && fwdHit.normal.y < 0.7)) {
      if (fwdHit.climbable === false) {
        ctrl.impactRollTimer = 0;
        ctrl.impactRollVel.set(0, 0, 0);
        deflectFromNonStick(ctrl, fwdHit.point, fwdHit.normal, true);
        return;
      }
      if (fwdHit.normal.dot(ctrl.surfaceNormal) < 0.65) {
        ctrl.impactRollTimer = 0;
        ctrl.impactRollVel.set(0, 0, 0);
        transitionToSurface(ctrl, fwdHit.point, fwdHit.normal, fwdHit.ref, fwdHit.surfaceMaterial);
        return;
      }
    }
  }

  _nextPos.copy(ctrl.pos).addScaledVector(ctrl.impactRollVel, stepDt);
  const bounds = ctrl.collisionWorld.shaftBounds;
  _nextPos.x = Math.max(bounds.minX, Math.min(bounds.maxX, _nextPos.x));
  _nextPos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, _nextPos.z));

  let supported = false;
  if (ctrl.surfaceNormal.y > 0.7) {
    const sup = ctrl.collisionWorld.findSupport(
      _nextPos.x,
      _nextPos.y,
      _nextPos.z,
      SPIDER_FOOT_RADIUS,
      0.42,
      0.32,
    );
    if (sup && (sup.type === 'gear' || sup.type === 'silk')) {
      ctrl.pos.set(_nextPos.x, sup.y, _nextPos.z);
      ctrl.surfaceNormal.copy(WORLD_UP);
      ctrl.currentSupport = sup;
      ctrl.ridingGear = sup.type === 'gear' ? sup.ref : null;
      supported = true;
    }
  }
  if (!supported) {
    _rayOrigin.copy(_nextPos).addScaledVector(ctrl.surfaceNormal, 0.26);
    _rayDir.copy(ctrl.surfaceNormal).negate();
    const supBox = ctrl.collisionWorld.raycastBoxes(_rayOrigin, _rayDir, 0.64, 0);
    if (supBox && supBox.normal.dot(ctrl.surfaceNormal) > 0.7) {
      if (supBox.climbable === false) {
        ctrl.impactRollTimer = 0;
        ctrl.impactRollVel.set(0, 0, 0);
        deflectFromNonStick(ctrl, supBox.point, supBox.normal, true);
        return;
      }
      ctrl.pos.copy(supBox.point);
      ctrl.surfaceNormal.copy(supBox.normal);
      ctrl.currentSupport = {
        type: 'box',
        y: supBox.point.y,
        ref: supBox.ref,
        normal: supBox.normal,
        surfaceMaterial: supBox.surfaceMaterial || 'timber',
      };
      ctrl.ridingGear = null;
      supported = true;
    }
  }
  if (!supported) {
    detachToFall(ctrl, ctrl.impactRollVel.x, ctrl.impactRollVel.z);
    return;
  }
  ctrl.groundSpeed = ctrl.impactRollVel.length();
  if (ctrl.groundSpeed > 0.25) {
    _tangent.copy(ctrl.impactRollVel).divideScalar(ctrl.groundSpeed);
    ctrl.forward.lerp(_tangent, Math.min(1, stepDt * 12)).normalize();
    ctrl._orthogonalizeForward();
  }
  if (ctrl.impactRollTimer <= 0) {
    ctrl.impactRollVel.set(0, 0, 0);
  }
}
