import {
  CatmullRomCurve3,
  Group,
  InstancedMesh,
  Mesh,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  TubeGeometry,
  Vector3,
} from 'three';

const MAX_BRIDGES = 6;
const MAX_AIM_RANGE = 18;
const MAX_BRIDGE_LENGTH = 22;
const MIN_BRIDGE_LENGTH = 1.2;
const MIN_HORIZ_SPAN = 0.65;
const MAX_PENDING_DRIFT = 26;
const LEVER_RANGE = 5.7;

const _camPos = new Vector3();
const _camDir = new Vector3();
const _origin = new Vector3();
const _losDir = new Vector3();
const _up = new Vector3(0, 1, 0);
const _flipX = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);

export class SilkSystem {
  constructor(scene, palette, collisionWorld) {
    this.scene = scene;
    this.palette = palette;
    this.collisionWorld = collisionWorld;
    this.bridges = [];

    this.pendingAnchorA = null;
    this.aimedPoint = null;
    this.aimedNormal = new Vector3(0, 1, 0);
    this.pendingNormalA = new Vector3(0, 1, 0);
    this.candidateLever = null;
    this.isReady = false;
    this._bridgeSeq = 0;

    // Animated dotted preview line (Anchor A -> Anchor B / Spider)
    const previewCount = 16;
    const dotGeo = new OctahedronGeometry(0.055, 0);
    this.previewMesh = new InstancedMesh(dotGeo, palette.silkPreview, previewCount);
    this.previewMesh.visible = false;
    this.previewMesh.frustumCulled = false;
    this.previewCount = previewCount;
    this.previewDummy = new Object3D();
    this.previewTime = 0;
    scene.add(this.previewMesh);

    // Glowing Anchor A marker when first end is pinned
    this.anchorMarker = new Group();
    this.anchorMarker.visible = false;
    const pinCore = new Mesh(new OctahedronGeometry(0.11, 0), palette.pinEmissive);
    const pinRing = new Mesh(new RingGeometry(0.16, 0.24, 16), palette.silkCore);
    pinRing.rotation.x = -Math.PI / 2;
    this.pinCore = pinCore;
    this.anchorMarker.add(pinCore, pinRing);
    scene.add(this.anchorMarker);
  }

  _orientMarker(pos, normal, scale = 1) {
    const n = normal || _up;
    this.anchorMarker.position.copy(pos);
    if (n.y < -0.999) {
      this.anchorMarker.quaternion.copy(_flipX);
    } else {
      this.anchorMarker.quaternion.setFromUnitVectors(_up, n);
    }
    this.anchorMarker.scale.setScalar(scale);
    if (this.pinCore) {
      this.pinCore.rotation.y = this.previewTime * 2.5;
    }
  }

  get activeCount() {
    return this.bridges.length;
  }

  get hasPendingAnchor() {
    return !!this.pendingAnchorA;
  }

  _createBridgeVisual(start, end, sag) {
    // Center group on midpoint so any transform stays anchored on the bridge (never scales world Y!)
    const mid = new Vector3().addVectors(start, end).multiplyScalar(0.5);
    const localStart = new Vector3().subVectors(start, mid);
    const localEnd = new Vector3().subVectors(end, mid);

    const group = new Group();
    group.position.copy(mid);
    group.userData.climbable = true;

    const pts = [];
    const segs = 18;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new Vector3().lerpVectors(localStart, localEnd, t);
      p.y -= sag * 4 * t * (1 - t);
      pts.push(p);
    }

    const curve = new CatmullRomCurve3(pts);
    const coreGeo = new TubeGeometry(curve, 20, 0.075, 6, false);
    const coreMesh = new Mesh(coreGeo, this.palette.silkCore);
    coreMesh.userData.climbable = true;
    group.add(coreMesh);

    const glowMat = this.palette.silkGlow.clone();
    const glowGeo = new TubeGeometry(curve, 20, 0.16, 6, false);
    const glowMesh = new Mesh(glowGeo, glowMat);
    group.add(glowMesh);

    // Twin side guide strands using horizontal perpendicular (guarded against vertical degeneracy)
    const span = new Vector3().subVectors(localEnd, localStart);
    const side = new Vector3(-span.z, 0, span.x);
    if (side.lengthSq() > 0.04) {
      side.normalize().multiplyScalar(0.15);
      for (const s of [-1, 1]) {
        const strandPts = pts.map(
          (p) => new Vector3(p.x + side.x * s, p.y + 0.025, p.z + side.z * s),
        );
        const strandCurve = new CatmullRomCurve3(strandPts);
        const strandGeo = new TubeGeometry(strandCurve, 14, 0.022, 4, false);
        group.add(new Mesh(strandGeo, this.palette.silkCore));
      }
    }

    const knotGeo = new OctahedronGeometry(0.08, 0);
    const knotA = new Mesh(knotGeo, this.palette.pinEmissive);
    knotA.position.copy(localStart);
    const knotB = new Mesh(knotGeo, this.palette.pinEmissive);
    knotB.position.copy(localEnd);
    group.add(knotA, knotB);

    this.scene.add(group);
    return { group, coreMesh, glowMesh, glowMat };
  }

  _isValidBridgeSpan(a, b) {
    const dist = a.distanceTo(b);
    if (dist < MIN_BRIDGE_LENGTH || dist > MAX_BRIDGE_LENGTH) return false;
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    if (horiz < MIN_HORIZ_SPAN) return false;
    return true;
  }

  _spawnBridge(pointA, pointB) {
    while (this.bridges.length >= MAX_BRIDGES) {
      this._removeBridgeAt(0);
    }
    const start = pointA.clone();
    const end = pointB.clone();
    const dist = start.distanceTo(end);
    const sag = Math.min(0.24, dist * 0.02);
    const visual = this._createBridgeVisual(start, end, sag);
    const id = `silk_free_${++this._bridgeSeq}`;
    const collider = {
      id,
      start,
      end,
      sag,
      active: true,
      progress: 0,
    };
    this.collisionWorld.silkBridges.push(collider);
    this.bridges.push({
      id,
      collider,
      group: visual.group,
      coreMesh: visual.coreMesh,
      glowMesh: visual.glowMesh,
      glowMat: visual.glowMat,
      progress: 0,
    });
  }

  triggerSilk(spiderPos, surfaceNormal, grounded) {
    if (this.candidateLever && !this.candidateLever.pulled) {
      this.candidateLever.pulled = true;
      if (typeof this.candidateLever.onPull === 'function') {
        this.candidateLever.onPull();
      }
      this.candidateLever = null;
      return true;
    }

    if (!this.pendingAnchorA) {
      if (grounded && spiderPos) {
        const n = surfaceNormal || _up;
        this.pendingAnchorA = spiderPos.clone().addScaledVector(n, 0.08);
        this.pendingNormalA.copy(n);
      } else if (this.aimedPoint) {
        this.pendingAnchorA = this.aimedPoint.clone();
        this.pendingNormalA.copy(this.aimedNormal);
      } else {
        return false;
      }
      this.anchorMarker.visible = true;
      this._orientMarker(this.pendingAnchorA, this.pendingNormalA, 1);
      return true;
    }

    // Anchor A is placed -> tie off Anchor B at valid aimed surface or spider's current pos
    let pointB = null;
    if (this.aimedPoint && this._isValidBridgeSpan(this.pendingAnchorA, this.aimedPoint)) {
      pointB = this.aimedPoint.clone();
    }
    if (!pointB && spiderPos) {
      const candidate = spiderPos.clone().addScaledVector(surfaceNormal || _up, 0.08);
      if (this._isValidBridgeSpan(this.pendingAnchorA, candidate)) {
        pointB = candidate;
      }
    }

    if (!pointB) {
      this.cancelPending();
      return false;
    }

    this._spawnBridge(this.pendingAnchorA, pointB);
    this.cancelPending();
    return true;
  }

  cancelPending() {
    this.pendingAnchorA = null;
    this.anchorMarker.visible = false;
    this.previewMesh.visible = false;
  }

  _removeBridgeAt(idx) {
    const b = this.bridges.splice(idx, 1)[0];
    if (!b) return;
    b.collider.active = false;
    const ci = this.collisionWorld.silkBridges.indexOf(b.collider);
    if (ci !== -1) {
      this.collisionWorld.silkBridges.splice(ci, 1);
    }
    this.scene.remove(b.group);
    b.group.traverse((child) => {
      if (child.geometry) {
        child.geometry.dispose();
      }
    });
    if (b.glowMat) {
      b.glowMat.dispose();
    }
  }

  reset() {
    while (this.bridges.length > 0) {
      this._removeBridgeAt(0);
    }
    this.cancelPending();
    this.aimedPoint = null;
    this.candidateLever = null;
    this.isReady = false;
  }

  update(dt, spiderPos, camera, grounded = true) {
    this.previewTime += dt;

    // Animate newly woven bridges smoothly via opacity only (never shift world Y via scale!)
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      if (b.progress < 1) {
        b.progress = Math.min(1, b.progress + dt * 5.2);
        b.collider.progress = b.progress;
        b.glowMesh.material.opacity = 0.18 + 0.34 * b.progress;
      }
    }

    // Raycast from camera center toward aimed climbable surface (within spider reach & LOS)
    this.aimedPoint = null;
    if (camera && spiderPos) {
      camera.getWorldPosition(_camPos);
      camera.getWorldDirection(_camDir).normalize();
      _origin.copy(spiderPos).addScaledVector(_up, 0.32);
      const camDist = _camPos.distanceTo(spiderPos);
      const hit = this.collisionWorld.raycastSurface(_camPos, _camDir, MAX_AIM_RANGE + camDist + 2, 0);
      if (hit && hit.climbable !== false && hit.distance >= camDist * 0.7) {
        const spiderDist = _origin.distanceTo(hit.point);
        if (spiderDist >= 0.8 && spiderDist <= MAX_AIM_RANGE) {
          _losDir.subVectors(hit.point, _origin).divideScalar(spiderDist);
          const blocked = this.collisionWorld.raycastSurface(_origin, _losDir, spiderDist - 0.25, 0);
          if (!blocked) {
            this.aimedPoint = hit.point.clone().addScaledVector(hit.normal || _up, 0.08);
            this.aimedNormal.copy(hit.normal || _up);
          }
        }
      }
    }

    if (this.pendingAnchorA && spiderPos) {
      if (spiderPos.distanceTo(this.pendingAnchorA) > MAX_PENDING_DRIFT) {
        this.cancelPending();
      } else {
        this.anchorMarker.visible = true;
        this._orientMarker(this.pendingAnchorA, this.pendingNormalA, 1);
      }
    } else if (this.aimedPoint && !this.candidateLever) {
      this.anchorMarker.visible = true;
      this._orientMarker(this.aimedPoint, this.aimedNormal, 0.72);
    } else {
      this.anchorMarker.visible = false;
    }

    this.candidateLever = null;
    if (!this.pendingAnchorA && this.collisionWorld.tetherLevers && spiderPos) {
      let bestLever = null;
      let bestDist = LEVER_RANGE;
      for (let i = 0; i < this.collisionWorld.tetherLevers.length; i++) {
        const lev = this.collisionWorld.tetherLevers[i];
        if (lev.pulled || lev.disabled) continue;
        const d = spiderPos.distanceTo(lev.pos);
        if (d < bestDist) {
          bestDist = d;
          bestLever = lev;
        }
      }
      this.candidateLever = bestLever;
    }

    let prevStart = null;
    let prevEnd = null;

    if (this.pendingAnchorA) {
      prevStart = this.pendingAnchorA;
      if (this.aimedPoint && this._isValidBridgeSpan(this.pendingAnchorA, this.aimedPoint)) {
        prevEnd = this.aimedPoint;
      }
      if (!prevEnd && spiderPos && this._isValidBridgeSpan(this.pendingAnchorA, spiderPos)) {
        prevEnd = spiderPos;
      }
      this.isReady = !!prevEnd;
    } else if (this.candidateLever) {
      prevStart = spiderPos;
      prevEnd = this.candidateLever.pos;
      this.isReady = true;
    } else {
      this.isReady = !!(grounded || this.aimedPoint);
    }

    if (prevStart && prevEnd) {
      const sag = Math.min(0.24, prevStart.distanceTo(prevEnd) * 0.02);
      this.previewMesh.visible = true;
      for (let i = 0; i < this.previewCount; i++) {
        const frac = (i / this.previewCount + this.previewTime * 0.45) % 1;
        const x = prevStart.x + (prevEnd.x - prevStart.x) * frac;
        const y =
          prevStart.y + (prevEnd.y - prevStart.y) * frac - sag * 4 * frac * (1 - frac);
        const z = prevStart.z + (prevEnd.z - prevStart.z) * frac;
        this.previewDummy.position.set(x, y, z);
        this.previewDummy.rotation.set(0, this.previewTime * 3 + i, 0);
        this.previewDummy.scale.setScalar(0.85 + 0.25 * Math.sin(frac * Math.PI));
        this.previewDummy.updateMatrix();
        this.previewMesh.setMatrixAt(i, this.previewDummy.matrix);
      }
      this.previewMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.previewMesh.visible = false;
    }
  }
}
