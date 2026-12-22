import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Vector3,
} from 'three';
import {
  MAX_BRIDGE_LENGTH,
  MAX_DRAGLINE_LENGTH,
  MAX_POUNCE_RANGE,
  MIN_BRIDGE_LENGTH,
  MIN_POUNCE_RANGE,
  POUNCE_COOLDOWN,
  POUNCE_MAX_DURATION,
  POUNCE_MIN_DURATION,
} from '../../config/constants.js';
import {
  MAX_PHYSICS_DT,
  MAX_SWING_AIR_SPEED,
  SPIDER_FOOT_RADIUS,
  WORLD_UP,
} from './constants.js';
import { clampSafeVelocity } from './airborneLocomotion.js';

const _feetPos = new Vector3();
const _spinneretPos = new Vector3();
const _arcEnd = new Vector3();
const _arcPrev = new Vector3();
const _arcSample = new Vector3();
const _arcSeg = new Vector3();
const _ringAxisX = new Vector3(1, 0, 0);
const _ringAxisZ = new Vector3(0, 0, 1);

export function ensurePounceVisuals(ctrl) {
  if (ctrl._pounceLine || !ctrl.grappleSystem?.scene) return;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(ctrl._pounceArcPts, 3));
  ctrl._pounceLineMat = new LineBasicMaterial({ color: 0x2ee59d, transparent: true, opacity: 0.9 });
  ctrl._pounceLine = new Line(geo, ctrl._pounceLineMat);
  ctrl._pounceLine.visible = false;
  ctrl._pounceLine.frustumCulled = false;

  const ringGeo = new RingGeometry(0.26, 0.36, 24);
  ctrl._pounceRingMat = new MeshBasicMaterial({
    color: 0xf2dc9b,
    side: DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
  ctrl._pounceRing = new Mesh(ringGeo, ctrl._pounceRingMat);
  ctrl._pounceRing.visible = false;
  ctrl.grappleSystem.scene.add(ctrl._pounceLine, ctrl._pounceRing);
}

export function hidePounceVisuals(ctrl) {
  if (ctrl._pounceLine) ctrl._pounceLine.visible = false;
  if (ctrl._pounceRing) ctrl._pounceRing.visible = false;
}

export function beginTargetedPounce(ctrl) {
  if (
    !ctrl.grounded ||
    ctrl.goalReached ||
    ctrl.respawnPhase !== 'none' ||
    ctrl.pounceCooldown > 0 ||
    ctrl.isSwinging
  ) {
    return false;
  }
  ensurePounceVisuals(ctrl);
  ctrl.pounceState = 'aim';
  ctrl.pounceTarget = null;
  return true;
}

export function releaseTargetedPounce(ctrl) {
  if (ctrl.pounceState !== 'aim') return false;
  hidePounceVisuals(ctrl);
  if (ctrl.pounceTarget && ctrl.pounceTarget.valid) {
    ctrl._pounceStart.copy(ctrl.pos);
    ctrl._pounceEnd.copy(ctrl.pounceTarget.endPos);
    ctrl._pounceEndNormal.copy(ctrl.pounceTarget.normal).normalize();
    ctrl._pounceArcHeight = ctrl.pounceTarget.arcHeight;
    ctrl._pounceDuration = ctrl.pounceTarget.duration;
    ctrl._pounceElapsed = 0;
    ctrl.pounceState = 'flight';
    ctrl.grounded = false;
    ctrl.coyoteTimer = 0;
    ctrl.airborneTime = 0;
    ctrl.currentSupport = null;
    ctrl.ridingGear = null;
    ctrl.surfaceNormal.copy(WORLD_UP);
    if (ctrl.rig.bodyGroup) {
      ctrl.rig.bodyGroup.position.y = 0;
      ctrl.rig.bodyGroup.scale.set(1, 1, 1);
    }
    return true;
  }
  ctrl.pounceState = 'none';
  ctrl.pounceTarget = null;
  if (ctrl.rig.bodyGroup) {
    ctrl.rig.bodyGroup.position.y = 0;
    ctrl.rig.bodyGroup.scale.set(1, 1, 1);
  }
  return false;
}

export function cancelTargetedPounce(ctrl) {
  if (ctrl.pounceState === 'aim') {
    ctrl.pounceState = 'none';
    ctrl.pounceTarget = null;
    hidePounceVisuals(ctrl);
    if (ctrl.rig.bodyGroup) {
      ctrl.rig.bodyGroup.position.y = 0;
      ctrl.rig.bodyGroup.scale.set(1, 1, 1);
    }
  }
}

export function stepTargetedPounceAim(ctrl, dt, camera) {
  ctrl.groundSpeed = 0;
  if (ctrl.rig.bodyGroup) {
    const blend = 1 - Math.exp(-14 * dt);
    ctrl.rig.bodyGroup.position.y += (-0.06 - ctrl.rig.bodyGroup.position.y) * blend;
    ctrl.rig.bodyGroup.scale.x += (1.08 - ctrl.rig.bodyGroup.scale.x) * blend;
    ctrl.rig.bodyGroup.scale.y += (0.76 - ctrl.rig.bodyGroup.scale.y) * blend;
    ctrl.rig.bodyGroup.scale.z += (1.08 - ctrl.rig.bodyGroup.scale.z) * blend;
  }
  const cand = ctrl.grappleSystem.findBestGrappleTarget(
    ctrl.pos,
    camera,
    ctrl.surfaceNormal,
    MIN_POUNCE_RANGE,
    MAX_POUNCE_RANGE,
  );
  let valid = false;
  let arcHeight = 1.2;

  if (cand) {
    _arcEnd.copy(cand.pos).addScaledVector(cand.normal, SPIDER_FOOT_RADIUS);
    const dist = ctrl.pos.distanceTo(_arcEnd);
    const normDist = Math.max(
      0,
      Math.min(1, (dist - MIN_POUNCE_RANGE) / (MAX_POUNCE_RANGE - MIN_POUNCE_RANGE)),
    );
    arcHeight = Math.max(0.55, Math.min(2.6, dist * 0.22));
    const duration = POUNCE_MIN_DURATION + (POUNCE_MAX_DURATION - POUNCE_MIN_DURATION) * normDist;

    valid = true;
    _arcPrev.copy(ctrl.pos);
    for (let sampleIdx = 1; sampleIdx <= 3; sampleIdx++) {
      const frac = sampleIdx * 0.25;
      _arcSample.lerpVectors(ctrl.pos, _arcEnd, frac);
      _arcSample.y += 4 * arcHeight * frac * (1 - frac);
      _arcSeg.subVectors(_arcSample, _arcPrev);
      const segLen = _arcSeg.length();
      if (segLen > 0.05) {
        _arcSeg.divideScalar(segLen);
        const hit = ctrl.collisionWorld.raycastSurface(_arcPrev, _arcSeg, segLen - 0.08, 0);
        if (hit && hit.distance < segLen - 0.12) {
          valid = false;
          break;
        }
      }
      _arcPrev.copy(_arcSample);
    }
    ctrl.pounceTarget = {
      pos: cand.pos.clone(),
      endPos: _arcEnd.clone(),
      normal: cand.normal.clone(),
      valid,
      arcHeight,
      duration,
    };
  } else {
    camera.getWorldDirection(_arcSeg).normalize();
    _arcEnd.copy(ctrl.pos).addScaledVector(_arcSeg, 5.5);
    ctrl.pounceTarget = null;
  }

  if (ctrl._pounceLine) {
    const posAttr = ctrl._pounceLine.geometry.getAttribute('position');
    for (let idx = 0; idx <= 16; idx++) {
      const frac = idx / 16;
      _arcSample.lerpVectors(ctrl.pos, _arcEnd, frac);
      _arcSample.y += 4 * arcHeight * frac * (1 - frac);
      posAttr.setXYZ(idx, _arcSample.x, _arcSample.y, _arcSample.z);
    }
    posAttr.needsUpdate = true;
    ctrl._pounceLineMat.color.setHex(valid ? 0x2ee59d : 0xc84b4b);
    ctrl._pounceLineMat.opacity = valid ? 0.92 : 0.45;
    ctrl._pounceLine.visible = true;
  }

  if (ctrl._pounceRing) {
    if (valid && cand) {
      ctrl._pounceRing.position.copy(cand.pos).addScaledVector(cand.normal, 0.02);
      if (cand.normal.z < -0.999) {
        ctrl._pounceRing.quaternion.setFromAxisAngle(_ringAxisX, Math.PI);
      } else {
        ctrl._pounceRing.quaternion.setFromUnitVectors(_ringAxisZ, cand.normal);
      }
      ctrl._pounceRing.visible = true;
    } else {
      ctrl._pounceRing.visible = false;
    }
  }
}

export function stepTargetedPounceFlight(ctrl, dt) {
  const stepDt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
  ctrl._pounceElapsed += stepDt;
  const frac = Math.min(1, ctrl._pounceElapsed / ctrl._pounceDuration);
  const invDur = 1 / Math.max(0.05, ctrl._pounceDuration);

  _arcSample.lerpVectors(ctrl._pounceStart, ctrl._pounceEnd, frac);
  _arcSample.y += 4 * ctrl._pounceArcHeight * frac * (1 - frac);
  ctrl.vel.subVectors(ctrl._pounceEnd, ctrl._pounceStart).multiplyScalar(invDur);
  ctrl.vel.y += 4 * ctrl._pounceArcHeight * (1 - 2 * frac) * invDur;
  clampSafeVelocity(ctrl.vel, MAX_SWING_AIR_SPEED);

  const horiz = Math.hypot(ctrl.vel.x, ctrl.vel.z);
  if (horiz > 0.3) {
    ctrl.forward.set(ctrl.vel.x / horiz, 0, ctrl.vel.z / horiz);
  }

  if (frac >= 1) {
    ctrl.pos.copy(ctrl._pounceEnd);
    ctrl.surfaceNormal.copy(ctrl._pounceEndNormal).normalize();
    ctrl._orthogonalizeForward();
    ctrl.vel.set(0, 0, 0);
    ctrl.grounded = true;
    ctrl.airborneTime = 0;
    ctrl.pounceState = 'none';
    ctrl.pounceTarget = null;
    ctrl.pounceCooldown = POUNCE_COOLDOWN;
    ctrl.currentSupport = {
      type: 'box',
      y: ctrl.pos.y,
      ref: null,
      normal: ctrl.surfaceNormal.clone(),
      surfaceMaterial: 'stone',
    };
    ctrl.rig.triggerLandPulse(0.75);
    return;
  }
  ctrl.pos.copy(_arcSample);
}

export function onAnchorQuickTap(ctrl, camera, onEnterRappel, onExitRappel) {
  if (ctrl.goalReached || ctrl.respawnPhase !== 'none') return false;
  if (ctrl.isRappelling) {
    onExitRappel();
    return true;
  }

  _feetPos.copy(ctrl.pos);
  const groundMesh = ctrl.currentSupport?.ref?.mesh || null;

  if (ctrl.isTethered && ctrl.grounded) {
    if (
      (groundMesh && groundMesh.userData?.isMovingSurface) ||
      (ctrl.draglineAnchorMesh && ctrl.draglineAnchorMesh.userData?.isMovingSurface)
    ) {
      return false;
    }
    const dist = ctrl.draglineAnchor.distanceTo(_feetPos);
    if (dist >= MIN_BRIDGE_LENGTH && dist <= MAX_BRIDGE_LENGTH) {
      ctrl.grappleSystem.createStrand(ctrl.draglineAnchor, _feetPos);
      ctrl.silkWovenCount += 1;
      if (ctrl.onSilkWeave) ctrl.onSilkWeave();
    }
    ctrl.isTethered = false;
    ctrl.draglineAnchorMesh = null;
    syncSilkButtonLabel(ctrl);
    return true;
  }

  if (!ctrl.isTethered && ctrl.grounded && ctrl.pullTarget && ctrl.puzzleSystem) {
    ctrl.rig.getSpinneretWorldPos(_spinneretPos);
    ctrl.puzzleSystem.triggerPull(ctrl.pullTarget, _spinneretPos);
    if (ctrl.onSilkWeave) ctrl.onSilkWeave();
    return true;
  }

  if (!ctrl.isTethered && ctrl.grounded) {
    ctrl.draglineAnchor.copy(_feetPos);
    ctrl.draglineNormal.copy(ctrl.surfaceNormal).normalize();
    if (groundMesh && groundMesh.userData?.isMovingSurface) {
      ctrl.draglineAnchorMesh = groundMesh;
      ctrl.draglineLocalPos.copy(_feetPos);
      groundMesh.worldToLocal(ctrl.draglineLocalPos);
    } else {
      ctrl.draglineAnchorMesh = null;
    }
    ctrl.isTethered = true;
    syncSilkButtonLabel(ctrl);
    if (ctrl.onSilkWeave) ctrl.onSilkWeave();
    return true;
  }

  if (!ctrl.isTethered && !ctrl.grounded && camera) {
    const hit = ctrl.grappleSystem.findBestGrappleTarget(
      ctrl.pos,
      camera,
      null,
      MIN_BRIDGE_LENGTH,
      MAX_DRAGLINE_LENGTH,
    );
    if (hit && hit.pos.y > ctrl.pos.y + 0.4) {
      ctrl.draglineAnchor.copy(hit.pos);
      ctrl.draglineNormal.copy(hit.normal || WORLD_UP).normalize();
      if (hit.mesh && hit.mesh.userData?.isMovingSurface) {
        ctrl.draglineAnchorMesh = hit.mesh;
        ctrl.draglineLocalPos.copy(hit.pos);
        hit.mesh.worldToLocal(ctrl.draglineLocalPos);
      } else {
        ctrl.draglineAnchorMesh = null;
      }
      ctrl.isTethered = true;
      onEnterRappel();
      return true;
    }
  }
  return false;
}

export function beginAnchorAim(ctrl) {
  if (
    !ctrl.grounded ||
    ctrl.isTethered ||
    ctrl.isRappelling ||
    ctrl.goalReached ||
    ctrl.respawnPhase !== 'none'
  ) {
    return false;
  }
  ctrl.isAnchorAiming = true;
  return true;
}

export function releaseAnchorAim(ctrl) {
  if (!ctrl.isAnchorAiming) return false;
  ctrl.isAnchorAiming = false;
  const valid = ctrl.grappleSystem._anchorPreviewValid;
  const endPos = ctrl.grappleSystem._anchorPreviewEnd;
  const endNormal = ctrl.grappleSystem._anchorPreviewNormal;
  const endMesh = ctrl.grappleSystem._anchorPreviewMesh;
  ctrl.grappleSystem.hideAnchorPreview();

  if (valid && endPos && ctrl.pos.distanceTo(endPos) <= MAX_DRAGLINE_LENGTH) {
    ctrl.draglineAnchor.copy(endPos);
    ctrl.draglineNormal.copy(endNormal || WORLD_UP).normalize();
    if (endMesh && endMesh.userData?.isMovingSurface) {
      ctrl.draglineAnchorMesh = endMesh;
      ctrl.draglineLocalPos.copy(endPos);
      endMesh.worldToLocal(ctrl.draglineLocalPos);
    } else {
      ctrl.draglineAnchorMesh = null;
    }
    ctrl.isTethered = true;
    syncSilkButtonLabel(ctrl);
    if (ctrl.onSilkWeave) ctrl.onSilkWeave();
    return true;
  }
  return false;
}

export function cancelAnchorAim(ctrl) {
  if (!ctrl.isAnchorAiming) return;
  ctrl.isAnchorAiming = false;
  ctrl.grappleSystem.hideAnchorPreview();
}

export function cutDragline(ctrl, onExitRappel) {
  ctrl.isTethered = false;
  if (ctrl.isRappelling) {
    onExitRappel();
  } else {
    ctrl.grappleSystem.detach();
    syncSilkButtonLabel(ctrl);
  }
}

export function syncSilkButtonLabel(ctrl) {
  const mode = ctrl.isRappelling
    ? 'CUT'
    : ctrl.isTethered
      ? 'TIE'
      : ctrl.grounded && ctrl.pullTarget
        ? 'PULL'
        : 'ANCHOR';
  if (mode === ctrl._lastSilkBtnMode) return;
  ctrl._lastSilkBtnMode = mode;
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('btn-silk');
  if (!btn) return;
  const lbl = btn.querySelector('.action-btn__label');
  if (lbl) lbl.textContent = mode;
  btn.style.borderColor =
    mode === 'TIE'
      ? '#2ee59d'
      : mode === 'CUT'
        ? '#ffbe3b'
        : mode === 'PULL'
          ? '#38e8ff'
          : '';
}
