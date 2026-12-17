import {
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import {
  BRIDGE_COLLIDER_WIDTH,
  MAX_ACTIVE_STRANDS,
  MAX_BRIDGE_LENGTH,
  MAX_DRAGLINE_LENGTH,
  MIN_BRIDGE_LENGTH,
  STRAND_BOUNCE_MIN_SPEED,
  STRAND_JUMP_IMPULSE,
  STRAND_MAX_BOUNCE_IMPULSE,
  STRAND_RETRIGGER_COOLDOWN,
} from '../config/constants.js';

const _dir = new Vector3();
const _mid = new Vector3();
const _up = new Vector3(0, 1, 0);
const _quat = new Quaternion();
const _camPos = new Vector3();
const _camFwd = new Vector3();
const _camRight = new Vector3();
const _camUp = new Vector3();
const _rayDir = new Vector3();
const _origin = new Vector3();
const _losDir = new Vector3();

const MAX_WEB_RANGE = 34;
const MIN_WEB_RANGE = 2.2;
const MIN_ROPE_LENGTH = 3.2;
const MAX_ROPE_LENGTH = 30;

const _autoHorizFwd = new Vector3();
const _autoRight = new Vector3();
const _autoScanDir = new Vector3();
const _autoBestPos = new Vector3();
const _autoBestNorm = new Vector3();
const _autoResult = { pos: _autoBestPos, normal: _autoBestNorm, distance: 0, isHook: false };

// 11-ray forward + lateral + upward fan for Spider-Man Auto-Anchor: [yawOffsetRad, pitchRad, penalty]
const AUTO_SWING_RAYS = [
  [0, 0.34, 0.0],
  [0, 0.56, 0.25],
  [0, 0.78, 0.65],
  [-0.22, 0.36, 0.35],
  [0.22, 0.36, 0.35],
  [-0.24, 0.62, 0.55],
  [0.24, 0.62, 0.55],
  [-0.46, 0.4, 0.9],
  [0.46, 0.4, 0.9],
  [-0.46, 0.66, 1.15],
  [0.46, 0.66, 1.15],
];

export class GrappleSystem {
  constructor(scene, palette, collisionWorld) {
    this.scene = scene;
    this.collisionWorld = collisionWorld;

    this.target = null;
    this.activeAnchor = null;
    this.activeNormal = new Vector3(0, 1, 0);

    this.isReady = false;
    this.isSwinging = false;
    this.isZipping = false;
    this.ropeLength = 10;
    this.swingElapsed = 0;
    this.zipElapsed = 0;
    this._crosshairAllowed = false;

    // Delicate pearlescent spider-silk thread + subtle glow
    const coreGeo = new CylinderGeometry(0.016, 0.016, 1, 5);
    this.ropeMesh = new Mesh(coreGeo, palette.silkCore);
    this.ropeMesh.visible = false;
    this.ropeMesh.frustumCulled = false;
    scene.add(this.ropeMesh);

    const glowGeo = new CylinderGeometry(0.032, 0.032, 1, 5);
    this.ropeGlowMesh = new Mesh(glowGeo, palette.silkGlow);
    this.ropeGlowMesh.visible = false;
    this.ropeGlowMesh.frustumCulled = false;
    scene.add(this.ropeGlowMesh);

    // Second segment for bent ledge-wrap dragline (draglineAnchor -> rappelPivot)
    this._bendRopeMesh = new Mesh(coreGeo, palette.silkCore);
    this._bendRopeMesh.visible = false;
    this._bendRopeMesh.frustumCulled = false;
    scene.add(this._bendRopeMesh);

    // Small pearlescent silk dab/knot (~0.12m radius) for draglineAnchor
    this._silkKnotMesh = new Mesh(
      new OctahedronGeometry(0.11, 1),
      new MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.92 }),
    );
    this._silkKnotMesh.visible = false;
    scene.add(this._silkKnotMesh);

    // Subtle warm ivory/aged-brass 3D anchor indicator (only shown during active swing/air-chain or anchor-aim, never stray during grounded walking)
    this.reticleGroup = new Group();
    this.reticleGroup.visible = false;
    this.reticleGroup.renderOrder = 20;
    const backdropGeo = new RingGeometry(0.15, 0.34, 24);
    const backdropMat = new MeshBasicMaterial({
      color: 0x1c140e,
      transparent: true,
      opacity: 0.45,
      depthTest: false,
      depthWrite: false,
    });
    this.reticleBackdrop = new Mesh(backdropGeo, backdropMat);
    this.reticleBackdrop.renderOrder = 19;
    this.reticleGroup.add(this.reticleBackdrop);
    const reticleRingMat = new MeshBasicMaterial({
      color: 0xe8c47a,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    });
    const reticleDotMat = new MeshBasicMaterial({
      color: 0xf7eed8,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    });
    const ringGeo = new RingGeometry(0.18, 0.24, 24);
    this.reticleRing = new Mesh(ringGeo, reticleRingMat);
    this.reticleRing.renderOrder = 20;
    this.reticleGroup.add(this.reticleRing);
    const outerRingGeo = new RingGeometry(0.28, 0.31, 24);
    const outerRingMat = new MeshBasicMaterial({
      color: 0xd4a95a,
      transparent: true,
      opacity: 0.65,
      depthTest: false,
      depthWrite: false,
    });
    this.reticleOuter = new Mesh(outerRingGeo, outerRingMat);
    this.reticleOuter.renderOrder = 20;
    this.reticleGroup.add(this.reticleOuter);
    const coreDotGeo = new OctahedronGeometry(0.075, 0);
    this.reticleDot = new Mesh(coreDotGeo, reticleDotMat);
    this.reticleDot.renderOrder = 21;
    this.reticleGroup.add(this.reticleDot);
    scene.add(this.reticleGroup);

    this.pulse = 0;
  }

  get activeHook() {
    return this.activeAnchor ? { pos: this.activeAnchor } : null;
  }

  _hasClearLineOfSight(fromPos, toPoint) {
    _losDir.subVectors(toPoint, fromPos);
    const dist = _losDir.length();
    if (dist < 0.2) return false;
    _losDir.divideScalar(dist);
    const hit = this.collisionWorld.raycastSurface(fromPos, _losDir, dist - 0.25, 0);
    return !hit;
  }

  updateAvailability(dt, spiderPos, camera, onCooldown = false, surfaceNormal = null, isGrounded = true) {
    this.pulse += dt;

    const hooks = this.collisionWorld.grappleHooks;
    for (let i = 0; i < hooks.length; i++) {
      const h = hooks[i];
      if (h.halo) {
        const isCurrent =
          this.activeAnchor && this.activeAnchor.distanceToSquared(h.pos) < 0.25;
        const s = isCurrent ? 1.15 + 0.14 * Math.sin(this.pulse * 6.5) : 0.85;
        h.halo.scale.setScalar(s);
        h.halo.material.opacity = isCurrent ? 0.95 : 0.35;
      }
    }

    if (this.isSwinging || this.isZipping) {
      this.isReady = true;
      this._updateCrosshair('attached');
      if (this.activeAnchor && camera) {
        camera.getWorldPosition(_camPos);
        this.reticleGroup.visible = true;
        this.reticleGroup.position.copy(this.activeAnchor).addScaledVector(this.activeNormal, 0.08);
        this.reticleGroup.lookAt(_camPos);
        const dist = spiderPos ? spiderPos.distanceTo(this.activeAnchor) : 10;
        const distScale = Math.max(0.65, Math.min(1.8, dist * 0.08));
        const pulseScale = 0.96 + 0.06 * Math.sin(this.pulse * 8.5);
        this.reticleGroup.scale.setScalar(pulseScale * distScale);
        this.reticleDot.rotation.z = this.pulse * 3.2;
      } else {
        this.reticleGroup.visible = false;
      }
      return;
    }

    if (onCooldown) {
      this.target = null;
      this.isReady = false;
      this._updateCrosshair('cooldown');
      this.reticleGroup.visible = false;
      return;
    }

    let best = null;
    if (camera) {
      best = this.findAutoSwingAnchor(spiderPos, camera, surfaceNormal);
    }

    this.target = best;
    this.isReady = !!best;
    this._updateCrosshair(this.isReady ? 'ready' : 'idle');

    // Only display the 3D world anchor marker while airborne (mid-air swing chaining) — never plaster stray floating rings during casual grounded walking!
    if (best && camera && !isGrounded) {
      camera.getWorldPosition(_camPos);
      this.reticleGroup.visible = true;
      this.reticleGroup.position.copy(best.pos).addScaledVector(best.normal, 0.08);
      this.reticleGroup.lookAt(_camPos);
      const pulseScale = 0.92 + 0.1 * Math.sin(this.pulse * 7.5);
      const distScale = Math.max(0.65, Math.min(1.75, best.distance * 0.08));
      this.reticleGroup.scale.setScalar(pulseScale * distScale);
      this.reticleDot.rotation.z = this.pulse * 2.4;
    } else {
      this.reticleGroup.visible = false;
    }
  }

  findAutoSwingAnchor(spiderPos, camera, surfaceNormal = null) {
    if (!camera || !spiderPos) return null;
    camera.getWorldPosition(_camPos);
    camera.getWorldDirection(_camFwd).normalize();
    _autoHorizFwd.set(_camFwd.x, 0, _camFwd.z);
    if (_autoHorizFwd.lengthSq() < 1e-4) {
      _autoHorizFwd.set(0, 0, -1);
    } else {
      _autoHorizFwd.normalize();
    }
    _autoRight.crossVectors(_autoHorizFwd, _up).normalize();
    _origin.copy(spiderPos).addScaledVector(surfaceNormal || _up, 0.42);

    const below = this.collisionWorld.sampleSurfaceBelow(
      spiderPos.x,
      spiderPos.y + 0.5,
      spiderPos.z,
      0.13,
    );
    const floorY = below ? below.y : 0;
    const minAnchorY = floorY + 3.2;
    const spiderElevated = spiderPos.y > floorY + 4.5;

    let bestScore = Infinity;
    let found = false;

    for (let i = 0; i < AUTO_SWING_RAYS.length; i++) {
      const [yawOff, pitchRad, penalty] = AUTO_SWING_RAYS[i];
      const cosP = Math.cos(pitchRad);
      const sinP = Math.sin(pitchRad);
      const cosY = Math.cos(yawOff);
      const sinY = Math.sin(yawOff);
      _autoScanDir
        .set(
          (_autoHorizFwd.x * cosY + _autoRight.x * sinY) * cosP,
          sinP,
          (_autoHorizFwd.z * cosY + _autoRight.z * sinY) * cosP,
        )
        .normalize();

      const hit = this.collisionWorld.raycastSurface(_origin, _autoScanDir, MAX_WEB_RANGE, 0);
      if (!hit || hit.climbable === false) continue;
      const dist = hit.distance;
      if (dist < MIN_WEB_RANGE || dist > MAX_WEB_RANGE) continue;
      // High-Anchor Filter: reject floor-level or too-low hits so swings always clear the ground
      if (hit.point.y < minAnchorY) continue;
      if (!spiderElevated && hit.point.y < spiderPos.y + 1.2) continue;

      const heightBonus = -Math.min(4.0, (hit.point.y - spiderPos.y) * 0.32);
      const distPenalty = Math.abs(dist - 14) * 0.16;
      const score = penalty + distPenalty + heightBonus;
      if (score < bestScore) {
        bestScore = score;
        _autoBestPos.copy(hit.point);
        if (hit.normal) {
          _autoBestNorm.copy(hit.normal);
        } else {
          _autoBestNorm.copy(_up);
        }
        _autoResult.distance = dist;
        _autoResult.mesh = hit.ref?.mesh || null;
        found = true;
      }
    }
    return found ? _autoResult : null;
  }

  findBestGrappleTarget(
    spiderPos,
    camera,
    surfaceNormal = null,
    minRange = MIN_WEB_RANGE,
    maxRange = MAX_WEB_RANGE,
  ) {
    if (!camera || !spiderPos) return null;
    camera.getWorldPosition(_camPos);
    camera.getWorldDirection(_camFwd).normalize();
    _origin.copy(spiderPos).addScaledVector(surfaceNormal || _up, 0.32);
    const camToSpiderDist = _camPos.distanceTo(spiderPos);
    const camMaxDist = maxRange + camToSpiderDist + 2;

    const testRay = (dir) => {
      const hit = this.collisionWorld.raycastSurface(_camPos, dir, camMaxDist, 0);
      if (
        !hit ||
        hit.climbable === false ||
        hit.distance < camToSpiderDist * 0.85 ||
        _losDir.subVectors(hit.point, spiderPos).dot(_camFwd) <= -0.2
      ) {
        return null;
      }
      const dist = _origin.distanceTo(hit.point);
      if (dist < minRange || dist > maxRange) return null;
      if (!this._hasClearLineOfSight(_origin, hit.point)) return null;
      return {
        pos: hit.point.clone(),
        normal: hit.normal ? hit.normal.clone() : _up.clone(),
        distance: dist,
        isHook: false,
        mesh: hit.ref?.mesh || null,
      };
    };

    // Step A: exact center-screen (0, 0) NDC ray
    const centerHit = testRay(_camFwd);
    if (centerHit) return centerHit;

    // Step B: forgiving 8-point NDC ring (radius 0.05) around center
    const ringRadius = 0.05;
    let best = null;
    let bestScreenDistSq = Infinity;
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      _rayDir
        .set(Math.cos(ang) * ringRadius, Math.sin(ang) * ringRadius, 0.5)
        .unproject(camera)
        .sub(_camPos)
        .normalize();
      const cand = testRay(_rayDir);
      if (!cand) continue;
      _dir.copy(cand.pos).project(camera);
      const dSq = _dir.x * _dir.x + _dir.y * _dir.y;
      if (dSq < bestScreenDistSq) {
        bestScreenDistSq = dSq;
        best = cand;
      }
    }
    return best;
  }

  setCrosshairVisible(visible) {
    this._crosshairAllowed = !!visible;
    if (this._crosshairEl) {
      this._crosshairEl.style.opacity = this._crosshairAllowed ? '1' : '0';
    }
  }

  _updateCrosshair(state = 'idle') {
    if (!this._crosshairEl) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:11;pointer-events:none;border-radius:50%;opacity:0;transition:width 90ms ease,height 90ms ease,border-color 90ms ease,background 90ms ease,opacity 100ms ease;';
      document.body.appendChild(el);
      this._crosshairEl = el;
    }
    if (!this._crosshairAllowed) {
      this._crosshairEl.style.opacity = '0';
      return;
    }
    this._crosshairEl.style.opacity = '1';
    if (state === 'ready') {
      this._crosshairEl.style.width = '11px';
      this._crosshairEl.style.height = '11px';
      this._crosshairEl.style.border = '1.75px solid rgba(235,198,122,0.88)';
      this._crosshairEl.style.background = 'rgba(255,244,218,0.14)';
      this._crosshairEl.style.boxShadow =
        '0 0 0 1px rgba(24,16,10,0.62), 0 0 6px rgba(232,190,110,0.32)';
    } else if (state === 'cooldown') {
      this._crosshairEl.style.width = '8px';
      this._crosshairEl.style.height = '8px';
      this._crosshairEl.style.border = '1.5px solid rgba(188,144,92,0.72)';
      this._crosshairEl.style.background = 'rgba(28,20,14,0.35)';
      this._crosshairEl.style.boxShadow = '0 0 0 1px rgba(24,16,10,0.55)';
    } else if (state === 'attached') {
      this._crosshairEl.style.width = '8px';
      this._crosshairEl.style.height = '8px';
      this._crosshairEl.style.border = '1.5px solid rgba(28,20,14,0.78)';
      this._crosshairEl.style.background = '#f5e6c4';
      this._crosshairEl.style.boxShadow = '0 0 6px rgba(245,222,168,0.5)';
    } else {
      this._crosshairEl.style.width = '5px';
      this._crosshairEl.style.height = '5px';
      this._crosshairEl.style.border = '1px solid rgba(36,24,16,0.58)';
      this._crosshairEl.style.background = 'rgba(252,244,228,0.68)';
      this._crosshairEl.style.boxShadow = '0 0 3px rgba(18,12,8,0.42)';
    }
  }

  _bindMovingAnchor(anchorMesh) {
    if (anchorMesh && anchorMesh.userData && anchorMesh.userData.isMovingSurface && this.activeAnchor) {
      this.anchorMesh = anchorMesh;
      if (!this.anchorLocalPos) this.anchorLocalPos = new Vector3();
      this.anchorLocalPos.copy(this.activeAnchor);
      anchorMesh.worldToLocal(this.anchorLocalPos);
    } else {
      this.anchorMesh = null;
    }
  }

  syncMovingAnchor() {
    if (this.anchorMesh && this.anchorLocalPos && this.activeAnchor) {
      this.activeAnchor.copy(this.anchorLocalPos).applyMatrix4(this.anchorMesh.matrixWorld);
    }
  }

  attachSwing(spiderPos) {
    if (!this.target) return null;
    this.activeAnchor = this.target.pos.clone();
    this.activeNormal.copy(this.target.normal);
    this._bindMovingAnchor(this.target.mesh || null);
    this.isSwinging = true;
    this.isZipping = false;
    this.swingElapsed = 0;
    const dist = spiderPos.distanceTo(this.activeAnchor);
    this.ropeLength = Math.max(MIN_WEB_RANGE, Math.min(MAX_ROPE_LENGTH, dist));
    if (this.activeAnchor.y > spiderPos.y + 0.8) {
      const shorten = Math.min(2.0, Math.max(1.2, this.ropeLength * 0.14));
      this.reelStartLen = this.ropeLength;
      this.reelTargetLen = Math.max(MIN_WEB_RANGE, this.ropeLength - shorten);
      this.reelDuration = 0.26;
      this.reelElapsed = 0;
    } else {
      this.reelDuration = 0;
      this.reelElapsed = 0;
    }
    this.reticleGroup.visible = false;
    // Do not show beam until updateTetherVisual positions it cleanly on the exact endpoints
    this.ropeMesh.visible = false;
    this.ropeGlowMesh.visible = false;
    return this.activeAnchor;
  }

  stepReel(dt) {
    this.syncMovingAnchor();
    if (!this.isSwinging || !this.reelDuration || this.reelElapsed >= this.reelDuration) return;
    this.reelElapsed = Math.min(this.reelDuration, this.reelElapsed + dt);
    const k = this.reelElapsed / this.reelDuration;
    const ease = 1 - (1 - k) * (1 - k);
    this.ropeLength = this.reelStartLen + (this.reelTargetLen - this.reelStartLen) * ease;
  }

  attachDirectSwing(spiderPos, anchorPos, anchorNormal = null, keepKnot = true, anchorMesh = null) {
    if (!anchorPos) return null;
    this.activeAnchor = anchorPos.clone();
    this.activeNormal.copy(anchorNormal || _up).normalize();
    this._bindMovingAnchor(anchorMesh);
    this.isSwinging = true;
    this.isZipping = false;
    this.swingElapsed = 0;
    const dist = spiderPos ? spiderPos.distanceTo(this.activeAnchor) : MIN_WEB_RANGE;
    this.ropeLength = Math.max(MIN_WEB_RANGE, Math.min(MAX_ROPE_LENGTH, dist));
    this.reelDuration = 0;
    this.reelElapsed = 0;
    this._keepKnotVisible = !!keepKnot;
    this.reticleGroup.visible = false;
    if (this._bendRopeMesh) this._bendRopeMesh.visible = false;
    this.ropeMesh.visible = false;
    this.ropeGlowMesh.visible = false;
    return this.activeAnchor;
  }

  attachZip(spiderPos) {
    // Reuse current activeAnchor if transitioning directly from a quick-tap swing start
    const anchorPos = this.activeAnchor ? this.activeAnchor.clone() : this.target ? this.target.pos.clone() : null;
    const anchorNorm = this.activeAnchor ? this.activeNormal.clone() : this.target ? this.target.normal.clone() : null;
    if (!anchorPos) return null;
    this.activeAnchor = anchorPos;
    this.activeNormal.copy(anchorNorm || _up);
    this.anchorMesh = null;
    this.isZipping = true;
    this.isSwinging = false;
    this.zipElapsed = 0;
    this.ropeLength = spiderPos.distanceTo(this.activeAnchor);
    this._keepKnotVisible = false;
    this.reticleGroup.visible = false;
    this.ropeMesh.visible = false;
    this.ropeGlowMesh.visible = false;
    return this.activeAnchor;
  }

  detach() {
    this.isSwinging = false;
    this.isZipping = false;
    this.activeAnchor = null;
    this.anchorMesh = null;
    this._keepKnotVisible = false;
    this.ropeMesh.visible = false;
    this.ropeGlowMesh.visible = false;
    if (this._bendRopeMesh) this._bendRopeMesh.visible = false;
    if (this._silkKnotMesh) this._silkKnotMesh.visible = false;
  }

  updateTetherVisual(fromPos) {
    this.syncMovingAnchor();
    if ((!this.isSwinging && !this.isZipping) || !this.activeAnchor) {
      this.ropeMesh.visible = false;
      this.ropeGlowMesh.visible = false;
      if (this._silkKnotMesh && !this._keepKnotVisible) this._silkKnotMesh.visible = false;
      return;
    }
    const anchor = this.activeAnchor;
    _dir.subVectors(anchor, fromPos);
    const len = _dir.length();
    if (!Number.isFinite(len) || len < 0.15) {
      this.ropeMesh.visible = false;
      this.ropeGlowMesh.visible = false;
      return;
    }
    _mid.addVectors(fromPos, anchor).multiplyScalar(0.5);
    _dir.divideScalar(len);
    if (_dir.y < -0.9995) {
      _quat.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
    } else {
      _quat.setFromUnitVectors(_up, _dir);
    }
    this.ropeMesh.visible = true;
    this.ropeMesh.position.copy(_mid);
    this.ropeMesh.quaternion.copy(_quat);
    this.ropeMesh.scale.set(1, len, 1);
    this.ropeGlowMesh.visible = true;
    this.ropeGlowMesh.position.copy(_mid);
    this.ropeGlowMesh.quaternion.copy(_quat);
    this.ropeGlowMesh.scale.set(1, len, 1);
    if (this._bendRopeMesh) this._bendRopeMesh.visible = false;
    if (this._silkKnotMesh) {
      this._silkKnotMesh.visible = !!this._keepKnotVisible;
      if (this._keepKnotVisible) this._silkKnotMesh.position.copy(anchor);
    }
  }

  updateRappelVisual(fromPos, pivotPos, anchorPos = null) {
    if (!fromPos || !pivotPos) {
      this.ropeMesh.visible = false;
      this.ropeGlowMesh.visible = false;
      if (this._bendRopeMesh) this._bendRopeMesh.visible = false;
      if (this._silkKnotMesh) this._silkKnotMesh.visible = false;
      return;
    }
    _dir.subVectors(pivotPos, fromPos);
    const len = _dir.length();
    if (!Number.isFinite(len) || len < 0.1) {
      this.ropeMesh.visible = false;
      this.ropeGlowMesh.visible = false;
    } else {
      _mid.addVectors(fromPos, pivotPos).multiplyScalar(0.5);
      _dir.divideScalar(len);
      if (_dir.y < -0.9995) {
        _quat.setFromAxisAngle(_autoRight.set(1, 0, 0), Math.PI);
      } else {
        _quat.setFromUnitVectors(_up, _dir);
      }
      this.ropeMesh.visible = true;
      this.ropeMesh.position.copy(_mid);
      this.ropeMesh.quaternion.copy(_quat);
      this.ropeMesh.scale.set(1, len, 1);
      this.ropeGlowMesh.visible = true;
      this.ropeGlowMesh.position.copy(_mid);
      this.ropeGlowMesh.quaternion.copy(_quat);
      this.ropeGlowMesh.scale.set(1, len, 1);
    }

    if (this._bendRopeMesh) {
      if (anchorPos && anchorPos.distanceToSquared(pivotPos) > 0.04) {
        _dir.subVectors(anchorPos, pivotPos);
        const bLen = _dir.length();
        _mid.addVectors(pivotPos, anchorPos).multiplyScalar(0.5);
        _dir.divideScalar(bLen);
        if (_dir.y < -0.9995) {
          _quat.setFromAxisAngle(_autoRight.set(1, 0, 0), Math.PI);
        } else {
          _quat.setFromUnitVectors(_up, _dir);
        }
        this._bendRopeMesh.visible = true;
        this._bendRopeMesh.position.copy(_mid);
        this._bendRopeMesh.quaternion.copy(_quat);
        this._bendRopeMesh.scale.set(1, bLen, 1);
      } else {
        this._bendRopeMesh.visible = false;
      }
    }

    if (this._silkKnotMesh) {
      this._silkKnotMesh.visible = true;
      this._silkKnotMesh.position.copy(anchorPos || pivotPos);
    }
  }

  _ensureStrandResources() {
    if (this._anchorLine) return;
    this.strands = [];
    this._strandSeq = 0;
    this._anchorPreviewEnd = new Vector3();
    this._anchorPreviewNormal = new Vector3(0, 1, 0);
    this._anchorPreviewValid = false;
    this._strandDiff = new Vector3();
    this._strandSeg = new Vector3();
    this._strandNormal = new Vector3();
    this._strandLaunchVel = new Vector3();
    this._strandTangVel = new Vector3();
    this._strandRight = new Vector3();

    this._anchorLinePts = new Float32Array(6);
    const lineGeo = new BufferGeometry();
    lineGeo.setAttribute('position', new Float32BufferAttribute(this._anchorLinePts, 3));
    this._anchorLineMat = new LineBasicMaterial({ color: 0xeef6ff, transparent: true, opacity: 0.9 });
    this._anchorLine = new Line(lineGeo, this._anchorLineMat);
    this._anchorLine.visible = false;
    this._anchorLine.frustumCulled = false;
    this.scene.add(this._anchorLine);

    this._strandMat = new MeshBasicMaterial({
      color: 0xf3f7ff,
      side: DoubleSide,
      transparent: true,
      opacity: 0.84,
    });
    this._strandKnotGeo = new OctahedronGeometry(0.08, 1);
    this._strandKnotMat = new MeshBasicMaterial({ color: 0xf4f8ff });
  }

  updateAnchorPreview(feetPos, camera, surfaceNormal) {
    this._ensureStrandResources();
    if (!feetPos || !camera) {
      this.hideAnchorPreview();
      return;
    }
    const cand = this.findBestGrappleTarget(
      feetPos,
      camera,
      surfaceNormal,
      MIN_BRIDGE_LENGTH,
      MAX_DRAGLINE_LENGTH,
    );
    const validCand =
      cand && cand.pos.distanceTo(feetPos) <= MAX_DRAGLINE_LENGTH - 0.15 ? cand : null;
    const posAttr = this._anchorLine.geometry.getAttribute('position');
    posAttr.setXYZ(0, feetPos.x, feetPos.y + 0.08, feetPos.z);
    if (validCand) {
      this._anchorPreviewEnd.copy(validCand.pos);
      this._anchorPreviewNormal.copy(validCand.normal).normalize();
      this._anchorPreviewMesh = validCand.mesh || null;
      this._anchorPreviewValid = true;
      posAttr.setXYZ(1, validCand.pos.x, validCand.pos.y, validCand.pos.z);
      this._anchorLineMat.color.setHex(0xf4e8ce);
      this._anchorLineMat.opacity = 0.88;
      this.reticleGroup.visible = true;
      this.reticleGroup.position.copy(validCand.pos).addScaledVector(validCand.normal, 0.05);
      camera.getWorldPosition(_camPos);
      this.reticleGroup.lookAt(_camPos);
      this.reticleGroup.scale.setScalar(0.75);
    } else {
      camera.getWorldDirection(_dir).normalize();
      this._anchorPreviewValid = false;
      this.reticleGroup.visible = false;
      posAttr.setXYZ(
        1,
        feetPos.x + _dir.x * 6,
        feetPos.y + _dir.y * 6,
        feetPos.z + _dir.z * 6,
      );
      this._anchorLineMat.color.setHex(0xc84b4b);
      this._anchorLineMat.opacity = 0.45;
    }
    posAttr.needsUpdate = true;
    this._anchorLine.visible = true;
  }

  hideAnchorPreview() {
    if (this._anchorLine) this._anchorLine.visible = false;
    if (this.reticleGroup) this.reticleGroup.visible = false;
    this._anchorPreviewValid = false;
  }

  createStrand(pointA, pointB) {
    this._ensureStrandResources();
    const dist = pointA.distanceTo(pointB);
    if (dist < MIN_BRIDGE_LENGTH || dist > MAX_BRIDGE_LENGTH) return false;
    while (this.strands.length >= MAX_ACTIVE_STRANDS) {
      this._removeStrandAt(0);
    }

    const start = pointA.clone();
    const end = pointB.clone();
    const dir = new Vector3().subVectors(end, start).divideScalar(dist);
    const refUp = Math.abs(dir.y) > 0.96 ? new Vector3(1, 0, 0) : _up;
    const right = new Vector3().crossVectors(refUp, dir).normalize();
    const perp = new Vector3().crossVectors(dir, right).normalize();
    if (perp.y < 0) perp.negate();

    // 10-segment ribbon mesh (22 vertices, 20 triangles) for in-place twang animation
    const segs = 10;
    const basePositions = new Float32Array((segs + 1) * 2 * 3);
    const positions = new Float32Array(basePositions.length);
    const indices = [];
    const halfW = 0.08;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const cx = start.x + (end.x - start.x) * u;
      const cy = start.y + (end.y - start.y) * u;
      const cz = start.z + (end.z - start.z) * u;
      const idx = i * 6;
      basePositions[idx] = cx - right.x * halfW;
      basePositions[idx + 1] = cy - right.y * halfW;
      basePositions[idx + 2] = cz - right.z * halfW;
      basePositions[idx + 3] = cx + right.x * halfW;
      basePositions[idx + 4] = cy + right.y * halfW;
      basePositions[idx + 5] = cz + right.z * halfW;
      if (i < segs) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    positions.set(basePositions);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mesh = new Mesh(geo, this._strandMat);
    mesh.frustumCulled = false;

    const group = new Group();
    const knotA = new Mesh(this._strandKnotGeo, this._strandKnotMat);
    knotA.position.copy(start);
    const knotB = new Mesh(this._strandKnotGeo, this._strandKnotMat);
    knotB.position.copy(end);
    group.add(mesh, knotA, knotB);
    this.scene.add(group);

    const id = `silk_strand_${++this._strandSeq}`;
    const collider = {
      id,
      start,
      end,
      sag: 0,
      width: BRIDGE_COLLIDER_WIDTH,
      active: true,
      progress: 1,
    };
    this.collisionWorld.silkBridges.push(collider);
    this.strands.push({
      id,
      collider,
      group,
      mesh,
      geo,
      basePositions,
      perp,
      segs,
      cooldown: 0.08,
      twangTimer: 0,
      twangAmp: 0,
    });
    return true;
  }

  _removeStrandAt(idx) {
    const s = this.strands.splice(idx, 1)[0];
    if (!s) return;
    s.collider.active = false;
    const ci = this.collisionWorld.silkBridges.indexOf(s.collider);
    if (ci !== -1) this.collisionWorld.silkBridges.splice(ci, 1);
    this.scene.remove(s.group);
    s.geo.dispose();
  }

  clearAllStrands() {
    this.hideAnchorPreview();
    if (!this.strands) return;
    while (this.strands.length > 0) {
      this._removeStrandAt(0);
    }
  }

  triggerStrandTwang(collider, strength = 1) {
    if (!this.strands || !collider) return;
    for (let i = 0; i < this.strands.length; i++) {
      if (this.strands[i].collider === collider) {
        this.strands[i].twangTimer = 0.35;
        this.strands[i].twangAmp = 0.28 * strength;
        this.strands[i].cooldown = STRAND_RETRIGGER_COOLDOWN;
        return;
      }
    }
  }

  getStrandNormalAndMidpoint(collider, pos, outNormal) {
    let midWeight = 0.5;
    outNormal.set(0, 1, 0);
    if (!collider) return midWeight;
    this._strandSeg.subVectors(collider.end, collider.start);
    const lenSq = this._strandSeg.lengthSq();
    if (lenSq > 1e-4) {
      this._strandDiff.subVectors(pos, collider.start);
      const t = Math.max(0, Math.min(1, this._strandDiff.dot(this._strandSeg) / lenSq));
      midWeight = 1 - Math.abs(t * 2 - 1);
      const invLen = 1 / Math.sqrt(lenSq);
      this._strandSeg.multiplyScalar(invLen);
      const refUp = Math.abs(this._strandSeg.y) > 0.96 ? this._strandRight.set(1, 0, 0) : _up;
      this._strandRight.crossVectors(refUp, this._strandSeg).normalize();
      outNormal.crossVectors(this._strandSeg, this._strandRight).normalize();
      if (outNormal.y < 0) outNormal.negate();
      if (Math.abs(outNormal.y) < 0.35) {
        outNormal.y += 0.25;
        outNormal.normalize();
      }
    }
    return midWeight;
  }

  checkBounceStrands(pos, vel, radius, dt) {
    if (!this.strands || this.strands.length === 0) return null;
    let triggered = null;
    for (let i = 0; i < this.strands.length; i++) {
      const s = this.strands[i];
      if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);

      // In-place 10-segment damped sine twang animation (zero allocations)
      if (s.twangTimer > 0) {
        s.twangTimer = Math.max(0, s.twangTimer - dt);
        const p = 1 - s.twangTimer / 0.35;
        const osc = Math.sin(p * Math.PI * 5) * (1 - p) * s.twangAmp;
        const posAttr = s.geo.getAttribute('position');
        const arr = posAttr.array;
        const base = s.basePositions;
        for (let k = 0; k <= s.segs; k++) {
          const disp = osc * Math.sin((k / s.segs) * Math.PI);
          const idx = k * 6;
          arr[idx] = base[idx] + s.perp.x * disp;
          arr[idx + 1] = base[idx + 1] + s.perp.y * disp;
          arr[idx + 2] = base[idx + 2] + s.perp.z * disp;
          arr[idx + 3] = base[idx + 3] + s.perp.x * disp;
          arr[idx + 4] = base[idx + 4] + s.perp.y * disp;
          arr[idx + 5] = base[idx + 5] + s.perp.z * disp;
        }
        posAttr.needsUpdate = true;
      }

      if (triggered || s.cooldown > 0 || !vel) continue;

      const c = s.collider;
      this._strandSeg.subVectors(c.end, c.start);
      const lenSq = this._strandSeg.lengthSq();
      if (lenSq < 1e-4) continue;
      this._strandDiff.subVectors(pos, c.start);
      const t = Math.max(0, Math.min(1, this._strandDiff.dot(this._strandSeg) / lenSq));
      this._strandDiff.subVectors(pos, c.start).addScaledVector(this._strandSeg, -t);

      const perpDist = this._strandDiff.dot(s.perp);
      if (perpDist < -0.25 || perpDist > 0.35 + (radius || 0.13)) continue;
      this._strandDiff.addScaledVector(s.perp, -perpDist);
      const latMax = BRIDGE_COLLIDER_WIDTH + (radius || 0.13) + 0.12;
      if (this._strandDiff.lengthSq() > latMax * latMax) continue;

      // Only rebound on high-speed inward/downward impact (never while crawling/sprinting)
      const impactSpeed = Math.max(0, -vel.dot(s.perp));
      if (impactSpeed < STRAND_BOUNCE_MIN_SPEED) continue;

      const midWeight = 1 - Math.abs(t * 2 - 1);
      const midFactor = 0.75 + 0.35 * midWeight;
      this._strandNormal.copy(s.perp);
      if (Math.abs(this._strandNormal.y) < 0.35) {
        this._strandNormal.y += 0.25;
        this._strandNormal.normalize();
      }
      const bonus = Math.min(1, (impactSpeed - STRAND_BOUNCE_MIN_SPEED) / 10);
      const speed = Math.min(
        STRAND_MAX_BOUNCE_IMPULSE,
        (STRAND_JUMP_IMPULSE + (STRAND_MAX_BOUNCE_IMPULSE - STRAND_JUMP_IMPULSE) * bonus) * midFactor,
      );
      this._strandLaunchVel.copy(this._strandNormal).multiplyScalar(speed);
      const vn = vel.dot(this._strandNormal);
      this._strandTangVel.copy(vel).addScaledVector(this._strandNormal, -vn).multiplyScalar(0.3);
      this._strandLaunchVel.add(this._strandTangVel);

      s.cooldown = STRAND_RETRIGGER_COOLDOWN;
      s.twangTimer = 0.35;
      s.twangAmp = 0.28 * (0.8 + 0.4 * bonus);
      triggered = { launchVel: this._strandLaunchVel, normal: this._strandNormal, collider: c };
    }
    return triggered;
  }

  reset() {
    this.detach();
    this.clearAllStrands();
    this.target = null;
    this.isReady = false;
    this.reticleGroup.visible = false;
    this.setCrosshairVisible(false);
    this._updateCrosshair('idle');
  }
}
