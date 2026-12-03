import {
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';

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

const MAX_WEB_RANGE = 28;
const MIN_WEB_RANGE = 2.2;
const MIN_ROPE_LENGTH = 3.2;
const MAX_ROPE_LENGTH = 22;

// Smart-assist ray offsets from camera center: [yawOffsetRad, pitchOffsetRad, scorePenalty]
const ASSIST_RAYS = [
  [0, 0, 0.0],
  [0, 0.16, 0.9],
  [0, 0.34, 1.4],
  [0, 0.52, 2.0],
  [-0.18, 0.22, 1.8],
  [0.18, 0.22, 1.8],
  [-0.34, 0.38, 2.6],
  [0.34, 0.38, 2.6],
  [0, -0.1, 2.8],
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

    // Silk tether line + glow
    const coreGeo = new CylinderGeometry(0.022, 0.022, 1, 5);
    this.ropeMesh = new Mesh(coreGeo, palette.silkCore);
    this.ropeMesh.visible = false;
    this.ropeMesh.frustumCulled = false;
    scene.add(this.ropeMesh);

    const glowGeo = new CylinderGeometry(0.068, 0.068, 1, 5);
    this.ropeGlowMesh = new Mesh(glowGeo, palette.silkGlow);
    this.ropeGlowMesh.visible = false;
    this.ropeGlowMesh.frustumCulled = false;
    scene.add(this.ropeGlowMesh);

    // 3D smart-assist anchor reticle (depthTest: false so it never clips into walls/cobbles)
    this.reticleGroup = new Group();
    this.reticleGroup.visible = false;
    this.reticleGroup.renderOrder = 20;
    const reticleRingMat = palette.grappleGlow.clone();
    reticleRingMat.depthTest = false;
    reticleRingMat.transparent = true;
    const reticleDotMat = palette.silkCore.clone();
    reticleDotMat.depthTest = false;
    const ringGeo = new RingGeometry(0.2, 0.29, 24);
    this.reticleRing = new Mesh(ringGeo, reticleRingMat);
    this.reticleRing.renderOrder = 20;
    this.reticleGroup.add(this.reticleRing);
    const outerRingGeo = new RingGeometry(0.35, 0.39, 24);
    const outerRingMat = palette.brassBright.clone();
    outerRingMat.depthTest = false;
    this.reticleOuter = new Mesh(outerRingGeo, outerRingMat);
    this.reticleOuter.renderOrder = 20;
    this.reticleGroup.add(this.reticleOuter);
    const coreDotGeo = new OctahedronGeometry(0.09, 0);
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

  updateAvailability(dt, spiderPos, camera) {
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
      this.reticleGroup.visible = false;
      return;
    }

    let best = null;
    let bestScore = Infinity;

    if (camera) {
      camera.getWorldPosition(_camPos);
      camera.getWorldDirection(_camFwd).normalize();
      _camRight.crossVectors(_camFwd, _up);
      if (_camRight.lengthSq() < 1e-4) {
        _camRight.set(1, 0, 0);
      } else {
        _camRight.normalize();
      }
      _camUp.crossVectors(_camRight, _camFwd).normalize();

      _origin.copy(spiderPos).addScaledVector(_up, 0.38);
      const camToSpiderDist = _camPos.distanceTo(spiderPos);
      const camMaxDist = MAX_WEB_RANGE + camToSpiderDist + 2;

      // 1. Raycast from camera through screen aim + smart-assist cone, then verify spider LOS
      for (let i = 0; i < ASSIST_RAYS.length; i++) {
        const [yawOff, pitchOff, penalty] = ASSIST_RAYS[i];
        _rayDir
          .copy(_camFwd)
          .addScaledVector(_camRight, yawOff)
          .addScaledVector(_camUp, pitchOff)
          .normalize();

        const hit = this.collisionWorld.raycastSurface(_camPos, _rayDir, camMaxDist, 0);
        if (!hit || hit.climbable === false) continue;

        // Ignore hits behind the spider relative to the camera
        if (hit.distance < camToSpiderDist * 0.75) continue;

        // Skip flat ground at/below spider feet so swing reticle locks onto elevated anchors
        if (hit.normal && hit.normal.y > 0.85 && hit.point.y <= spiderPos.y + 0.85) continue;

        const dist = _origin.distanceTo(hit.point);
        if (dist < MIN_WEB_RANGE || dist > MAX_WEB_RANGE) continue;

        // Verify clear unobstructed line from spider to target
        if (!this._hasClearLineOfSight(_origin, hit.point)) continue;

        const heightDelta = hit.point.y - spiderPos.y;
        const heightBonus = heightDelta > 1.5 ? -2.6 : heightDelta > 0.2 ? -0.5 : 2.5;
        const distScore = Math.abs(dist - 12) * 0.22;
        const score = penalty + distScore + heightBonus;

        if (score < bestScore) {
          bestScore = score;
          best = {
            pos: hit.point.clone(),
            normal: hit.normal ? hit.normal.clone() : _up.clone(),
            distance: dist,
            isHook: false,
          };
        }
      }

      // 2. Also consider dedicated grapple hooks in front of the camera
      for (let i = 0; i < hooks.length; i++) {
        const h = hooks[i];
        const dist = spiderPos.distanceTo(h.pos);
        if (dist < MIN_WEB_RANGE || dist > Math.max(h.range || 18, MAX_WEB_RANGE)) continue;
        _dir.subVectors(h.pos, spiderPos).divideScalar(dist);
        const align = _dir.dot(_camFwd);
        if (align < 0.25) continue;
        const score = (1 - align) * 4.0 + Math.abs(dist - 12) * 0.15 - 2.0;
        if (score < bestScore) {
          bestScore = score;
          best = {
            pos: h.pos.clone(),
            normal: _up.clone(),
            distance: dist,
            isHook: true,
          };
        }
      }
    }

    this.target = best;
    this.isReady = !!best;

    if (best && camera) {
      this.reticleGroup.visible = true;
      this.reticleGroup.position.copy(best.pos).addScaledVector(best.normal, 0.08);
      this.reticleGroup.lookAt(_camPos);
      const pulseScale = 0.92 + 0.14 * Math.sin(this.pulse * 7.5);
      const distScale = Math.max(0.75, Math.min(2.2, best.distance * 0.095));
      this.reticleGroup.scale.setScalar(pulseScale * distScale);
      this.reticleDot.rotation.z = this.pulse * 2.4;
    } else {
      this.reticleGroup.visible = false;
    }
  }

  attachSwing(spiderPos) {
    if (!this.target) return null;
    this.activeAnchor = this.target.pos.clone();
    this.activeNormal.copy(this.target.normal);
    this.isSwinging = true;
    this.isZipping = false;
    this.swingElapsed = 0;
    const dist = spiderPos.distanceTo(this.activeAnchor);
    this.ropeLength = Math.max(MIN_ROPE_LENGTH, Math.min(MAX_ROPE_LENGTH, dist));
    this.reticleGroup.visible = false;
    // Do not show beam until updateTetherVisual positions it cleanly on the exact endpoints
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
    this.isZipping = true;
    this.isSwinging = false;
    this.zipElapsed = 0;
    this.ropeLength = spiderPos.distanceTo(this.activeAnchor);
    this.reticleGroup.visible = false;
    this.ropeMesh.visible = false;
    this.ropeGlowMesh.visible = false;
    return this.activeAnchor;
  }

  detach() {
    this.isSwinging = false;
    this.isZipping = false;
    this.activeAnchor = null;
    this.ropeMesh.visible = false;
    this.ropeGlowMesh.visible = false;
  }

  updateTetherVisual(fromPos) {
    if ((!this.isSwinging && !this.isZipping) || !this.activeAnchor) {
      this.ropeMesh.visible = false;
      this.ropeGlowMesh.visible = false;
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
  }

  reset() {
    this.detach();
    this.target = null;
    this.isReady = false;
    this.reticleGroup.visible = false;
  }
}
