import { MathUtils, Matrix4, Quaternion, Raycaster, Vector3 } from 'three';
const _vec42 = new Vector3(0, 1, 0);
const _vec43 = new Vector3(1, 0, 0);
const _vec44 = new Vector3(0, 1, 0);
const _vec45 = new Vector3(0, 0, -1);
const _tmp3 = MathUtils.degToRad(-55);
const _tmp4 = MathUtils.degToRad(75);
const CONST_9 = 2.5;
const _tmp5 = MathUtils.degToRad(30);
const CONST_10 = 0.2;
const CONST_11 = 0.65;
const _tmp6 = MathUtils.degToRad(25);
const CONST_12 = -22.5;
const _vec46 = new Vector3();
const _vec47 = new Vector3();
const _vec48 = new Vector3();
const _vec49 = new Vector3();
const _vec50 = new Vector3();
const _vec51 = new Vector3();
const _vec52 = new Vector3();
const _vec53 = new Vector3();
const _vec54 = new Vector3();
const _vec55 = new Vector3();
const _quat4 = new Quaternion();
const _quat5 = new Quaternion();
const _quat6 = new Quaternion();
const _quat7 = new Quaternion();
const _quat8 = new Quaternion();
const _mat2 = new Matrix4();
const _quat9 = new Quaternion();
const _vec56 = new Vector3();
const _vec57 = new Vector3();
const _vec58 = new Vector3();
const _vec59 = new Vector3();
const _mat3 = new Matrix4();
const _vec60 = new Vector3();
const _vec61 = new Vector3();
const _vec62 = new Vector3();
const _vec63 = new Vector3();
const _vec64 = new Vector3();
const _vec65 = new Vector3();
const _quat10 = new Quaternion();
const _WHISKER_OFFSETS = [
  [0, 0, 0, 0],
  [0.08, 0, 0.28, 0],
  [-0.08, 0, -0.28, 0],
  [0, 0.06, 0, 0.24],
  [0, -0.06, 0, -0.2],
];
const _SLIDE_OFFSETS = [
  [0, 0.8, 0.35],
  [0.95, 0.25, 0.25],
  [-0.95, 0.25, 0.25],
  [1.35, 0.5, 0.35],
  [-1.35, 0.5, 0.35],
  [0, 1.25, 0.45],
  [0, 0.25, 1.45],
  [0.85, 0.35, 1.25],
  [-0.85, 0.35, 1.25],
];
export class FollowCamera {
  constructor(t, e, { cameraMode: n = 'surface-aligned' } = {}) {
    this.camera = t;
    this.collisionWorld = e;
    this.raycaster = new Raycaster();
    this.cameraMode = n;
    this.basisQuat = new Quaternion();
    this.pitchAngle = 0;
    this._manualOrbitHoldTimer = 0;
    this._focusBlend = 0;
    this._lastTrajTarget = new Vector3(0, 1.68, 3.7);
    this._hasLastTrajTarget = false;
    this.currentPos = new Vector3(0, 1.24, 18.05);
    this.currentLookAt = new Vector3(0, 1.68, 3.7);
    this.currentUp = new Vector3(0, 1, 0);
    this.currentDist = 3.85;
    this.gearLiftOffset = 0;
    this._speedZoom = 0;
    this._committedNormal = new Vector3(0, 1, 0);
    this._pendingNormal = new Vector3(0, 1, 0);
    this._pendingTimer = 0;
    this._pendingEntryPos = new Vector3();
    this._hasPendingNormal = false;
    this._rollVel = 0;
    this.rollAngularSpeed = 0;
    this._majorRollActive = false;
    this.rollComfortIntensity = 0;
    this.cameraBounds = {
      minX: -136,
      maxX: 136,
      minY: -6,
      maxY: 68,
      minZ: -136,
      maxZ: 136,
    };
    this.isPortrait = window.innerHeight > window.innerWidth;
    this._camScratchA = new Vector3();
    this._camScratchB = new Vector3();
    this._camScratchC = new Vector3();
    this._camScratchD = new Vector3();
    this._whiskerOut = { dist: 3.85, occluded: false, hitGear: false };
    this._whiskerSlideOut = { dist: 3.85, occluded: false, hitGear: false };
    this.applyViewport(window.innerWidth, window.innerHeight);
  }
  get pitchOffset() {
    return this.pitchAngle;
  }
  set pitchOffset(t) {
    this.pitchAngle = Math.max(_tmp3, Math.min(_tmp4, Number(t) || 0));
  }
  setMode(t) {
    if (!(t !== 'surface-aligned' && t !== 'world-horizon')) {
      if (this.cameraMode !== t) {
        this.cameraMode = t;
        this._hasPendingNormal = false;
        this._pendingTimer = 0;
        this._rollVel = 0;
        if (t === 'world-horizon') {
          this._committedNormal.copy(_vec42);
          this._majorRollActive = false;
          this.rollAngularSpeed = 0;
          this.rollComfortIntensity = 0;
        }
      }
    }
  }
  get yaw() {
    _vec48.copy(_vec45).applyQuaternion(this.basisQuat);
    return Math.atan2(-_vec48.x, -_vec48.z);
  }
  applyViewport(t, e) {
    const n = t / Math.max(1, e);
    this.isPortrait = n < 0.85;
    this.camera.aspect = n;
    this.camera.near = 0.09;
    this.camera.fov = this.isPortrait ? 68 : 62;
    this.camera.updateProjectionMatrix();
  }
  getBasisVectors(t, e, n) {
    t.copy(_vec43).applyQuaternion(this.basisQuat).normalize();
    e.copy(_vec44).applyQuaternion(this.basisQuat).normalize();
    n.copy(_vec45).applyQuaternion(this.basisQuat).normalize();
  }
  _isOccludingObject(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      if (cur.userData && cur.userData.noCameraOcclude) return false;
      if (cur.isLine || cur.isLineSegments || cur.isPoints) return false;
      cur = cur.parent;
    }
    const mat = obj && obj.material;
    if (mat && mat.transparent && mat.opacity < 0.35 && !(obj.userData && obj.userData.cameraSolid)) {
      return false;
    }
    return true;
  }
  _castWhiskers(origin, desiredPos, rightVec, upVec, out) {
    const dir = this._camScratchA.subVectors(desiredPos, origin);
    const fullDist = dir.length();
    out.dist = fullDist;
    out.occluded = false;
    out.hitGear = false;
    if (fullDist <= 0.05 || this.collisionWorld.cameraOccluders.length === 0) {
      return out;
    }
    let minAllowed = fullDist;
    for (let k = 0; k < _WHISKER_OFFSETS.length; k++) {
      const off = _WHISKER_OFFSETS[k];
      const rayOrig = this._camScratchB
        .copy(origin)
        .addScaledVector(rightVec, off[0])
        .addScaledVector(upVec, off[1]);
      const rayDir = this._camScratchC
        .copy(desiredPos)
        .addScaledVector(rightVec, off[2])
        .addScaledVector(upVec, off[3])
        .sub(rayOrig);
      const rayLen = rayDir.length();
      if (rayLen < 0.05) continue;
      rayDir.divideScalar(rayLen);
      this.raycaster.set(rayOrig, rayDir);
      this.raycaster.near = 0.06;
      this.raycaster.far = rayLen + 0.3;
      const hits = this.raycaster.intersectObjects(this.collisionWorld.cameraOccluders, false);
      for (let h = 0; h < hits.length; h++) {
        const hit = hits[h];
        if (!this._isOccludingObject(hit.object)) continue;
        // Scale hit distance back onto center ray proportion with 0.26u wall clearance
        const allowed = (hit.distance / rayLen) * fullDist - 0.26;
        if (allowed < minAllowed) {
          minAllowed = allowed;
          out.occluded = true;
          if (hit.object && (hit.object.name === 'gear-body' || hit.object.userData?.isGear)) {
            out.hitGear = true;
          }
        }
        break;
      }
    }
    out.dist = Math.max(0.25, minAllowed);
    return out;
  }
  _pushOutOfSolidBoxes(pos, pad = 0.14) {
    const boxes = this.collisionWorld && this.collisionWorld.boxes;
    if (!boxes || boxes.length === 0) return;
    for (let pass = 0; pass < 2; pass++) {
      let pushed = false;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.noCameraOcclude || b.isRampStep) continue;
        if (b.mesh && !this._isOccludingObject(b.mesh)) continue;
        if (
          pos.x > b.minX - pad &&
          pos.x < b.maxX + pad &&
          pos.y > b.minY - pad &&
          pos.y < b.maxY + pad &&
          pos.z > b.minZ - pad &&
          pos.z < b.maxZ + pad
        ) {
          const dxNeg = pos.x - (b.minX - pad);
          const dxPos = b.maxX + pad - pos.x;
          const dyNeg = pos.y - (b.minY - pad);
          const dyPos = b.maxY + pad - pos.y;
          const dzNeg = pos.z - (b.minZ - pad);
          const dzPos = b.maxZ + pad - pos.z;
          let minPen = dxNeg;
          let axis = 0;
          if (dxPos < minPen) { minPen = dxPos; axis = 1; }
          if (dyNeg < minPen) { minPen = dyNeg; axis = 2; }
          if (dyPos < minPen) { minPen = dyPos; axis = 3; }
          if (dzNeg < minPen) { minPen = dzNeg; axis = 4; }
          if (dzPos < minPen) { minPen = dzPos; axis = 5; }
          if (axis === 0) pos.x = b.minX - pad;
          else if (axis === 1) pos.x = b.maxX + pad;
          else if (axis === 2) pos.y = b.minY - pad;
          else if (axis === 3) pos.y = b.maxY + pad;
          else if (axis === 4) pos.z = b.minZ - pad;
          else pos.z = b.maxZ + pad;
          pushed = true;
        }
      }
      if (!pushed) break;
    }
  }
  _preventGlassSplit(spiderPos, camPos, upVec, lookAt = null) {
    const boxes = this.collisionWorld && this.collisionWorld.boxes;
    if (!boxes || boxes.length === 0) return false;
    let clamped = false;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.isWindowGlass) continue;
      if (b.puzzleGateRef && b.puzzleGateRef.openT > 0.32) continue;
      const midX = (b.minX + b.maxX) * 0.5;
      const sSide = spiderPos.x - midX;
      const cSide = camPos.x - midX;
      if (sSide * cSide >= 0) continue;
      const dx = camPos.x - spiderPos.x;
      if (Math.abs(dx) < 1e-4) continue;
      const tHit = (midX - spiderPos.x) / dx;
      if (tHit <= 0 || tHit >= 1) continue;
      const hitY = spiderPos.y + (camPos.y - spiderPos.y) * tHit;
      const hitZ = spiderPos.z + (camPos.z - spiderPos.z) * tHit;
      if (hitY >= b.minY - 0.35 && hitY <= b.maxY + 0.35 && hitZ >= b.minZ - 0.35 && hitZ <= b.maxZ + 0.35) {
        const margin = 0.36;
        camPos.x = sSide < 0 ? b.minX - margin : b.maxX + margin;
        const distNow = camPos.distanceTo(spiderPos);
        if (distNow < 1.85) {
          const lateralSign = spiderPos.z >= 0 ? -1 : 1;
          const lateralShift = Math.min(1.05, Math.sqrt(Math.max(0, 1.85 * 1.85 - distNow * distNow)));
          camPos.z += lateralSign * lateralShift;
          camPos.addScaledVector(upVec, Math.min(0.45, Math.max(0, 1.5 - distNow) * 0.35));
        }
        if (lookAt) {
          // Aim cleanly through Spindle toward the open view so lateral glass-slide never pushes Spindle off-screen
          _vec56.subVectors(spiderPos, camPos);
          if (_vec56.lengthSq() > 1e-4) {
            _vec56.normalize();
            lookAt.copy(spiderPos).addScaledVector(_vec56, 3.2).addScaledVector(upVec, 0.32);
          }
        }
        clamped = true;
      }
    }
    return clamped;
  }
  _enforceSafeZoneFraming(spiderPos, camPos, lookAt, camUp, grounded) {
    // Keep Spindle inside the open lower-middle portrait safe zone ABOVE the bottom 28% thumb control band
    // (NDC y > -0.44 -> target floor NDC y >= -0.34 in portrait, -0.68 in landscape)
    const maxBelowNdc = this.isPortrait ? 0.34 : 0.68;
    const halfFovRad = MathUtils.degToRad((this.camera.fov || 68) * 0.5);
    const maxBelowAngle = Math.atan(Math.tan(halfFovRad) * maxBelowNdc);

    _vec56.subVectors(spiderPos, camPos);
    const spiderDist = _vec56.length();
    if (spiderDist < 0.15) return;
    _vec56.divideScalar(spiderDist);

    _vec57.subVectors(lookAt, camPos);
    const lookDist = _vec57.length();
    if (lookDist < 0.15) return;
    _vec57.divideScalar(lookDist);

    // Measure vertical angle of Spindle below camera forward along camera up
    const sUp = _vec56.dot(camUp);
    const lUp = _vec57.dot(camUp);
    const sFwdProj = Math.sqrt(Math.max(1e-6, 1 - sUp * sUp));
    const lFwdProj = Math.sqrt(Math.max(1e-6, 1 - lUp * lUp));
    const spiderElev = Math.atan2(sUp, sFwdProj);
    const lookElev = Math.atan2(lUp, lFwdProj);
    const belowAngle = lookElev - spiderElev;

    if (grounded && belowAngle > maxBelowAngle) {
      const targetElev = spiderElev + maxBelowAngle;
      // Project horizontal forward direction perpendicular to camUp
      _vec58.copy(_vec57).addScaledVector(camUp, -lUp);
      if (_vec58.lengthSq() > 1e-5) {
        _vec58.normalize();
        const cosE = Math.cos(targetElev);
        const sinE = Math.sin(targetElev);
        _vec59.copy(_vec58).multiplyScalar(cosE).addScaledVector(camUp, sinE).normalize();
        lookAt.copy(camPos).addScaledVector(_vec59, lookDist);
      }
    }
  }
  orbitBy(t, e = 0) {
    if (Math.abs(t) > 1e-7) {
      _vec47.copy(_vec44).applyQuaternion(this.basisQuat).normalize();
      _quat6.setFromAxisAngle(_vec47, t);
      this.basisQuat.premultiply(_quat6).normalize();
    }
    if (Math.abs(e) > 1e-7) {
      this.pitchAngle = Math.max(_tmp3, Math.min(_tmp4, this.pitchAngle + e));
    }
    this._manualOrbitHoldTimer = CONST_9;
  }
  _setBasisFromUpForward(t, e) {
    _vec58.copy(t).normalize();
    _vec56.copy(e).addScaledVector(_vec58, -e.dot(_vec58));
    if (_vec56.lengthSq() < 1e-5) {
      _vec56.set(0, 0, -1).addScaledVector(_vec58, _vec58.z);
      if (_vec56.lengthSq() < 1e-5) {
        _vec56.set(1, 0, 0).addScaledVector(_vec58, -_vec58.x);
      }
    }
    _vec56.normalize();
    _vec59.copy(_vec56).negate();
    _vec57.crossVectors(_vec58, _vec59).normalize();
    _mat3.makeBasis(_vec57, _vec58, _vec59);
    this.basisQuat.setFromRotationMatrix(_mat3).normalize();
  }
  snapToStart(t, e = _vec42, n = _vec45) {
    const i = this.cameraMode === 'world-horizon' ? _vec42 : e;
    this._setBasisFromUpForward(i, n);
    this.pitchAngle = 0;
    this._manualOrbitHoldTimer = 0;
    this._focusBlend = 0;
    this._hasLastTrajTarget = false;
    this.gearLiftOffset = 0;
    this._speedZoom = 0;
    this.camera.fov = this.isPortrait ? 68 : 62;
    this.camera.updateProjectionMatrix();
    this.currentDist = this.isPortrait ? 3.85 : 3.55;
    this.currentUp.copy(i).normalize();
    this._committedNormal.copy(i).normalize();
    this._pendingNormal.copy(i).normalize();
    this._pendingTimer = 0;
    this._hasPendingNormal = false;
    this._rollVel = 0;
    this.rollAngularSpeed = 0;
    this._majorRollActive = false;
    this.rollComfortIntensity = 0;
    this._computeDesired(t, i, null, _vec49, _vec50, true);
    _vec51.copy(t).addScaledVector(i, 0.55);
    this.getBasisVectors(_vec46, _vec47, _vec48);
    const res = this._castWhiskers(_vec51, _vec49, _vec46, _vec47, this._whiskerOut);
    _vec52.subVectors(_vec49, _vec51);
    const r = _vec52.length();
    if (r > 0.05) {
      _vec52.divideScalar(r);
      this.currentDist = res.occluded ? Math.max(0.75, res.dist) : r;
      _vec49.copy(_vec51).addScaledVector(_vec52, this.currentDist);
    }
    this._clampToShaft(_vec49, t, false);
    this.currentPos.copy(_vec49);
    if (i && i.y > 0.7) {
      this.currentPos.y = Math.max(this.currentPos.y, t.y + 0.35);
    }
    this.currentLookAt.copy(_vec50);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
  _computeDesired(t, e, n, i, r, grounded = true) {
    const a = this.isPortrait ? 4.1 : 3.7;
    const o = 1 + 0.2 * this._focusBlend + 0.15 * this.rollComfortIntensity + 0.22 * this._speedZoom;
    const c = a * o;
    this.getBasisVectors(_vec46, _vec47, _vec48);
    const surfN = grounded && e ? e : _vec47;
    const ceilingFactor = grounded && e ? Math.max(0, Math.min(1, (-e.y - 0.25) / 0.5)) : 0;
    const upPitch = (1 - ceilingFactor) * Math.max(0, Math.min(1, this.pitchAngle / 1.1));
    const liftUp = MathUtils.lerp(0.26, -0.18, ceilingFactor);

    // Offset look pivot cleanly off the current surface normal (+0.55u base + extra lift when looking up)
    if (grounded && e) {
      const normalLift = MathUtils.lerp(0.55, 0.52, ceilingFactor) + 0.22 * upPitch;
      _vec60
        .copy(t)
        .addScaledVector(surfN, normalLift)
        .addScaledVector(_vec46, 0.28 * upPitch);
    } else {
      const pivotUp = 0.62 + 0.25 * upPitch;
      _vec60
        .copy(t)
        .addScaledVector(_vec47, pivotUp)
        .addScaledVector(_vec46, 0.28 * upPitch);
    }

    // Apply matched pitchAngle to both camera position and look direction around the pivot
    _quat7.setFromAxisAngle(_vec46, this.pitchAngle);
    _vec62.copy(_vec48).applyQuaternion(_quat7).normalize();
    _vec61
      .copy(_vec62)
      .multiplyScalar(-c)
      .addScaledVector(_vec47, liftUp + this.gearLiftOffset);
    i.copy(_vec60).add(_vec61);

    // Prevent floor/surface look-up collapse: glide smoothly above horizontal tabletops/sills instead of plunging below them
    if (grounded && e && e.y > 0.35) {
      const planeH =
        (i.x - t.x) * e.x + (i.y - t.y) * e.y + (i.z - t.z) * e.z;
      const minSurfaceClearance = 0.38 + 0.18 * upPitch;
      if (planeH < minSurfaceClearance) {
        const liftDelta = minSurfaceClearance - planeH;
        i.addScaledVector(e, liftDelta);
        // Subtle natural zoom-in as upward gaze flattens over the desk (never closer than 1.65u)
        _vec61.subVectors(i, _vec60);
        const curLen = _vec61.length();
        const targetLen = Math.max(1.65, c - liftDelta * 0.45);
        if (curLen > targetLen && curLen > 0.1) {
          i.copy(_vec60).addScaledVector(_vec61, targetLen / curLen);
        }
      }
    }

    // Look straight through the pivot along the pitched aim ray
    r.copy(_vec60).addScaledVector(_vec62, 10.5);
    if (n && n.isActive) {
      if (n.hasLanding && n.landingPos) {
        _vec63.copy(t).lerp(n.landingPos, 0.32);
        _vec63.addScaledVector(_vec42, 0.35);
      } else if (n.launchVel) {
        _vec63.set(
          t.x + n.launchVel.x * 0.52,
          t.y + n.launchVel.y * 0.52 + 0.5 * CONST_12 * 0.52 * 0.52,
          t.z + n.launchVel.z * 0.52,
        );
        _vec63.lerp(t, 0.66);
      } else {
        _vec63.copy(r);
      }
      this._lastTrajTarget.copy(_vec63);
      this._hasLastTrajTarget = true;
    }
    if (this._focusBlend > 0.001 && this._hasLastTrajTarget) {
      _vec63.copy(this._lastTrajTarget);
      if (Math.abs(this.pitchAngle) > 1e-4) {
        _vec63.addScaledVector(_vec47, Math.sin(this.pitchAngle) * 4.2);
      }
      r.lerp(_vec63, 0.78 * this._focusBlend);
    }
    return c;
  }
  _clampToShaft(t) {
    const i = this.cameraBounds;
    t.x = Math.max(i.minX, Math.min(i.maxX, t.x));
    t.y = Math.max(i.minY, Math.min(i.maxY, t.y));
    t.z = Math.max(i.minZ, Math.min(i.maxZ, t.z));
  }
  _applyCameraTransform(t, e, n) {
    this.camera.position.copy(t);
    this.camera.up.copy(n).normalize();
    _mat2.lookAt(t, e, this.camera.up);
    _quat9.setFromRotationMatrix(_mat2);
    this.camera.quaternion.copy(_quat9);
  }
  _updateSurfaceNormalCommitment(t, e, n) {
    // Keep camera horizon readable: never flip sideways (90°) or upside-down (180°) on walls,
    // lampposts, or ledge undersides. Allow only a gentle <=16° bank on sloped surfaces in surface-aligned mode.
    if (this.cameraMode === 'world-horizon' || n.y < 0.25) {
      this._committedNormal.copy(_vec42);
      this._hasPendingNormal = false;
      this._pendingTimer = 0;
      this._majorRollActive = false;
      return;
    }
    _vec62.copy(_vec42).lerp(n, 0.22).normalize();
    this._committedNormal.lerp(_vec62, 1 - Math.exp(-6.5 * t)).normalize();
    this._hasPendingNormal = false;
    this._pendingTimer = 0;
    this._majorRollActive = false;
  }
  update(t, e, n, i) {
    const r = e.pos;
    const a = e.surfaceNormal || _vec42;
    const o = e.grounded !== void 0 ? e.grounded : true;
    const c = !!e.isSwinging;
    const l = typeof n == 'boolean' ? n : !!(n && n.isActive);
    const h = n && typeof n == 'object' ? n : null;
    const u = l ? 1 : 0;
    const d = l ? 7.5 : 5.5;
    this._focusBlend += (u - this._focusBlend) * (1 - Math.exp(-d * t));
    if (this._focusBlend < 0.001 && !l) {
      this._focusBlend = 0;
      this._hasLastTrajTarget = false;
    }
    if (i) {
      this._manualOrbitHoldTimer = CONST_9;
    } else if (this._manualOrbitHoldTimer > 0) {
      this._manualOrbitHoldTimer = Math.max(0, this._manualOrbitHoldTimer - t);
    }
    if (
      !i &&
      !l &&
      this._manualOrbitHoldTimer <= 0 &&
      c &&
      e.vel &&
      Math.hypot(e.vel.x, e.vel.z) > 2.0
    ) {
      this.getBasisVectors(_vec46, _vec47, _vec48);
      _vec64.set(e.vel.x, 0, e.vel.z).normalize();
      const dotFwd = Math.max(-1, Math.min(1, _vec48.dot(_vec64)));
      if (dotFwd > -0.6 && dotFwd < 0.9995) {
        _vec65.crossVectors(_vec48, _vec64);
        const sign = _vec65.dot(_vec47) >= 0 ? 1 : -1;
        const ang = Math.acos(dotFwd) * sign;
        const maxStep = 1.45 * t;
        const step = Math.max(-maxStep, Math.min(maxStep, ang * (1 - Math.exp(-2.2 * t))));
        if (Math.abs(step) > 1e-6) {
          _quat10.setFromAxisAngle(_vec47, step);
          this.basisQuat.premultiply(_quat10).normalize();
        }
      }
      // Gently ease pitch back near horizontal while swinging
      this.pitchAngle += (0.06 - this.pitchAngle) * (1 - Math.exp(-2.4 * t));
    } else if (
      !i &&
      !l &&
      this._manualOrbitHoldTimer <= 0 &&
      o &&
      (e.groundSpeed || 0) > 0.35 &&
      e.forward &&
      (this.getBasisVectors(_vec46, _vec47, _vec48),
      _vec64.copy(e.forward).addScaledVector(_vec47, -e.forward.dot(_vec47)),
      _vec64.lengthSq() > 1e-4)
    ) {
      _vec64.normalize();
      const P = Math.max(-1, Math.min(1, _vec48.dot(_vec64)));
      if (P > -0.72 && P < 0.9995) {
        _vec65.crossVectors(_vec48, _vec64);
        const F = _vec65.dot(_vec47) >= 0 ? 1 : -1;
        const N = Math.acos(P) * F;
        const q = 0.85 * t;
        const $ = Math.max(-q, Math.min(q, N * (1 - Math.exp(-0.95 * t))));
        if (Math.abs($) > 1e-6) {
          _quat10.setFromAxisAngle(_vec47, $);
          this.basisQuat.premultiply(_quat10).normalize();
        }
      }
    }
    _vec55.copy(o && !e.isRappelling ? a : _vec42).normalize();
    this._updateSurfaceNormalCommitment(t, r, _vec55, o && !e.isRappelling);
    const f = this.cameraMode === 'world-horizon' ? _vec42 : this._committedNormal;
    this.getBasisVectors(_vec46, _vec47, _vec48);
    const g = Math.max(-1, Math.min(1, _vec47.dot(f)));
    let v = 0;
    if (g < 0.99996) {
      if (g < -0.9995) {
        _quat4.setFromAxisAngle(_vec46, Math.PI);
      } else {
        _quat4.setFromUnitVectors(_vec47, f);
      }
      _quat5.copy(_quat4).multiply(this.basisQuat).normalize();
      const P = Math.acos(g);
      if (P >= _tmp6 && this.cameraMode === 'surface-aligned') {
        this._majorRollActive = true;
      }
      const F = o ? 4.4 : 3.4;
      const N = Math.max(-F * P, Math.min(0, this._rollVel));
      const q = Math.exp(-F * t);
      const $ = N + F * P;
      const U = Math.max(0, (P + $ * t) * q);
      const Y = (N - F * $ * t) * q;
      const B = Math.max(0, P - U);
      this._rollVel = Y;
      this.rollAngularSpeed = B / Math.max(1e-4, t);
      v = U;
      if (B > 1e-6) {
        this.basisQuat.rotateTowards(_quat5, B).normalize();
      }
    } else {
      this._rollVel = 0;
      this.rollAngularSpeed = 0;
      this._majorRollActive = false;
      v = 0;
    }
    this.getBasisVectors(_vec46, _vec47, _vec48);
    if (this.cameraMode === 'world-horizon') {
      this.currentUp.copy(_vec42);
      this._majorRollActive = false;
      this.rollAngularSpeed = 0;
      this.rollComfortIntensity = 0;
    } else {
      this.currentUp.lerp(_vec47, 1 - Math.exp(-16 * t)).normalize();
      if (v < 0.06 && this.rollAngularSpeed < 0.16) {
        this._majorRollActive = false;
      }
      let P = 0;
      if (this._majorRollActive) {
        const N = Math.max(0, Math.min(1, (this.rollAngularSpeed - 0.12) / 1.75));
        const q = Math.max(0, Math.min(1, v / 0.55));
        P = Math.min(1, Math.max(N, q * 0.85));
      }
      const F = P > this.rollComfortIntensity ? 7.5 : 4.2;
      this.rollComfortIntensity += (P - this.rollComfortIntensity) * (1 - Math.exp(-F * t));
      if (this.rollComfortIntensity < 0.002 && P === 0) {
        this.rollComfortIntensity = 0;
      }
    }
    const spd = e.vel ? Math.hypot(e.vel.x, e.vel.y, e.vel.z) : 0;
    const swingZoom = !o || c ? Math.min(1, Math.max(0, (spd - 5) / 16)) : 0;
    const sprintZoom = e.isSprinting ? 0.44 : 0; // +5.3 deg FOV, +9.7% pull-back
    const targetZoom = Math.max(swingZoom, sprintZoom);
    this._speedZoom += (targetZoom - this._speedZoom) * (1 - Math.exp(-5.5 * t));
    const m = (this.isPortrait ? 68 : 62) + 12 * this._speedZoom + (this.isPortrait && this.pitchAngle > 0.25 ? Math.min(6, (this.pitchAngle - 0.25) * 8) : 0) + (e.pounceState === 'aim' ? -5 : 0);
    if (Math.abs(this.camera.fov - m) > 0.05) {
      this.camera.fov += (m - this.camera.fov) * Math.min(1, t * 8);
      this.camera.updateProjectionMatrix();
    }
    this._computeDesired(r, a, h, _vec49, _vec50, o);
    const surfN = o ? a : _vec47;
    // Start occlusion whiskers cleanly off the spider's surface so tabletop/wall faces don't self-hit
    _vec51.copy(r).addScaledVector(surfN, 0.55);
    const fullDesiredDist = _vec49.distanceTo(_vec51);
    const res = this._castWhiskers(_vec51, _vec49, _vec46, _vec47, this._whiskerOut);
    let bestTarget = _vec49;
    let bestDist = res.dist;
    let isOccluded = res.occluded;
    let hitGear = res.hitGear;

    // Tangential obstacle slide FIRST: when occlusion cuts standoff below 78% of desired boom,
    // test lateral & upward tangential nudges to preserve comfortable distance before shortening boom.
    if (isOccluded && bestDist < Math.max(1.85, fullDesiredDist * 0.78)) {
      let chosenIdx = -1;
      for (let s = 0; s < _SLIDE_OFFSETS.length; s++) {
        const off = _SLIDE_OFFSETS[s];
        const cand = this._camScratchD
          .copy(_vec49)
          .addScaledVector(_vec46, off[0])
          .addScaledVector(_vec47, off[1])
          .addScaledVector(surfN, off[2]);
        const test = this._castWhiskers(_vec51, cand, _vec46, _vec47, this._whiskerSlideOut);
        if (test.dist > bestDist + 0.14) {
          bestDist = test.dist;
          isOccluded = test.occluded;
          chosenIdx = s;
        }
      }
      if (chosenIdx >= 0) {
        const off = _SLIDE_OFFSETS[chosenIdx];
        _vec49
          .addScaledVector(_vec46, off[0])
          .addScaledVector(_vec47, off[1])
          .addScaledVector(surfN, off[2]);
        bestTarget = _vec49;
      }
    }

    _vec52.subVectors(bestTarget, _vec51);
    const S = _vec52.length();
    if (S > 0.05) {
      _vec52.divideScalar(S);
    } else {
      _vec52.copy(_vec48).negate();
    }

    const C = hitGear && !o ? 0.45 : 0;
    this.gearLiftOffset += (C - this.gearLiftOffset) * Math.min(1, t * 8);

    // Enforce clean minimum standoff (>= 1.15u when geometry permits, hard floor 0.75u)
    const minFloor = isOccluded ? 0.75 : 1.15;
    const targetDist = Math.max(minFloor, Math.min(S, bestDist));

    // Asymmetric damping: pull in immediately on real occlusion, spring back smoothly on clearance
    if (isOccluded && targetDist < this.currentDist) {
      this.currentDist = targetDist;
    } else {
      this.currentDist += (targetDist - this.currentDist) * (1 - Math.exp(-4.8 * t));
    }
    this.currentDist = Math.max(0.75, this.currentDist);
    _vec54.copy(_vec51).addScaledVector(_vec52, this.currentDist);
    this._pushOutOfSolidBoxes(_vec54, 0.14);
    const glassClamped = this._preventGlassSplit(r, _vec54, this.currentUp, _vec50);

    // Hard spider bounding-sphere protection (never pierce Spindle's mesh < 0.75u)
    _vec53.copy(r).addScaledVector(surfN, 0.18);
    const spiderDist = _vec54.distanceTo(_vec53);
    if (spiderDist < 0.75) {
      if (spiderDist > 0.02) {
        _vec54.sub(_vec53).multiplyScalar(0.75 / spiderDist).add(_vec53);
      } else {
        _vec54.copy(_vec53).addScaledVector(surfN, 0.75);
      }
      this._pushOutOfSolidBoxes(_vec54, 0.12);
    }

    const R = c || r.y >= 13;
    this._clampToShaft(_vec54, r, R);
    if (!o || c || i || isOccluded || glassClamped) {
      // Lock pivot tightly during swings, airtime, manual orbiting, glass clamp, and solid wall occlusion
      this.currentPos.copy(_vec54);
      this.currentLookAt.copy(_vec50);
    } else {
      const b = 14;
      const x = 16;
      this.currentPos.lerp(_vec54, 1 - Math.exp(-b * t));
      this.currentLookAt.lerp(_vec50, 1 - Math.exp(-x * t));
      this._pushOutOfSolidBoxes(this.currentPos, 0.12);
    }
    if (o && a.y > 0.7) {
      this.currentPos.y = Math.max(this.currentPos.y, r.y + 0.28);
      this._pushOutOfSolidBoxes(this.currentPos, 0.12);
    }
    this._preventGlassSplit(r, this.currentPos, this.currentUp, this.currentLookAt);

    // Portrait-aware safe-zone framing: keep Spindle cleanly visible above the bottom 28% thumb controls
    this._enforceSafeZoneFraming(r, this.currentPos, this.currentLookAt, this.currentUp, o && !c);

    // Kill the vanishing-spider bug: keep Spindle at 100% opacity during normal play & open ledges;
    // ONLY soften slightly (floor >= 0.35, NEVER 0.0) if an ultra-tight nook physically forces dist < 0.65u.
    if (typeof e.setVisualOpacity === 'function') {
      const finalSpiderDist = this.currentPos.distanceTo(_vec53);
      if (isOccluded && finalSpiderDist < 0.65) {
        const fade = Math.max(0.35, Math.min(1, (finalSpiderDist - 0.32) / 0.33));
        e.setVisualOpacity(fade);
      } else {
        e.setVisualOpacity(1);
      }
    }

    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
  updateTitleOrbit(t) {
    const e = this.isPortrait ? 66 : 56;
    if (Math.abs(this.camera.fov - e) > 0.05) {
      this.camera.fov = e;
      this.camera.updateProjectionMatrix();
    }
    const n = Math.sin(t * 0.18) * (this.isPortrait ? 4.5 : 8.5);
    const i = 9.2 + Math.sin(t * 0.14 + 0.4) * 1.1;
    const r = 27.5 + Math.cos(t * 0.16) * 2.2;
    this.currentPos.set(n, i, r);
    this.currentLookAt.set(Math.sin(t * 0.12) * 1.4, 15.5 + Math.cos(t * 0.11) * 0.8, -36);
    this.currentUp.copy(_vec42);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
  startEntryGlide(t, e = _vec42, n = _vec45, { cinematicPan = false, beaconPos = null } = {}) {
    this._entryStartPos = this.currentPos.clone();
    this._entryStartLook = this.currentLookAt.clone();
    this._entryStartUp = this.currentUp.clone();
    this._entryStartFov = this.camera.fov;
    const i = this.cameraMode === 'world-horizon' ? _vec42 : e;
    this._setBasisFromUpForward(i, n);
    this.pitchAngle = 0;
    this._manualOrbitHoldTimer = 0;
    this._focusBlend = 0;
    this._hasLastTrajTarget = false;
    this.gearLiftOffset = 0;
    this._speedZoom = 0;
    this.currentDist = this.isPortrait ? 3.85 : 3.55;
    this._committedNormal.copy(i).normalize();
    this._pendingNormal.copy(i).normalize();
    this._pendingTimer = 0;
    this._hasPendingNormal = false;
    this._rollVel = 0;
    this.rollAngularSpeed = 0;
    this._majorRollActive = false;
    this.rollComfortIntensity = 0;
    this._entryEndPos = new Vector3();
    this._entryEndLook = new Vector3();
    this._computeDesired(t, i, null, this._entryEndPos, this._entryEndLook, true);
    this._clampToShaft(this._entryEndPos, t, false);
    this._entryCinematic = !!cinematicPan;
    if (this._entryCinematic) {
      const targetBeacon = beaconPos || new Vector3(0, 26, -44);
      this._entryMidPos = new Vector3(
        targetBeacon.x * 0.35 + (this.isPortrait ? 8 : 14),
        Math.max(15, targetBeacon.y * 0.65),
        Math.max(-24, targetBeacon.z * 0.25 + 6),
      );
      this._entryMidLook = new Vector3(
        targetBeacon.x * 0.7,
        Math.max(14, targetBeacon.y * 0.8),
        targetBeacon.z * 0.75,
      );
      this._entryDuration = 3.0;
    } else {
      this._entryMidPos = null;
      this._entryMidLook = null;
      this._entryDuration = 1.1;
    }
    this._entryElapsed = 0;
    this._entryStartTimeMs = performance.now();
    this.isGliding = true;
  }
  skipEntryGlide() {
    if (!this.isGliding) return;
    const r = this.isPortrait ? 68 : 62;
    this.isGliding = false;
    this.camera.fov = r;
    this.camera.updateProjectionMatrix();
    this.currentPos.copy(this._entryEndPos);
    this.currentLookAt.copy(this._entryEndLook);
    this.currentUp.copy(_vec42);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
  stepEntryGlide(t) {
    if (!this.isGliding) {
      return true;
    }
    const e = (performance.now() - this._entryStartTimeMs) / 1e3;
    this._entryElapsed = Math.max(this._entryElapsed + t, e);
    const n = Math.min(1, this._entryElapsed / this._entryDuration);
    const i = n * n * n * (n * (n * 6 - 15) + 10);
    const r = this.isPortrait ? 68 : 62;
    this.camera.fov = this._entryStartFov + (r - this._entryStartFov) * i;
    this.camera.updateProjectionMatrix();
    if (this._entryCinematic && this._entryMidPos && this._entryMidLook) {
      if (i < 0.52) {
        const k = i / 0.52;
        const ks = k * k * (3 - 2 * k);
        this.currentPos.lerpVectors(this._entryStartPos, this._entryMidPos, ks);
        this.currentLookAt.lerpVectors(this._entryStartLook, this._entryMidLook, ks);
      } else {
        const k = (i - 0.52) / 0.48;
        const ks = k * k * (3 - 2 * k);
        this.currentPos.lerpVectors(this._entryMidPos, this._entryEndPos, ks);
        this.currentLookAt.lerpVectors(this._entryMidLook, this._entryEndLook, ks);
      }
    } else {
      this.currentPos.lerpVectors(this._entryStartPos, this._entryEndPos, i);
      this.currentLookAt.lerpVectors(this._entryStartLook, this._entryEndLook, i);
    }
    this.currentUp.lerpVectors(this._entryStartUp, _vec42, i).normalize();
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
    return n >= 1
      ? ((this.isGliding = false),
        (this.camera.fov = r),
        this.camera.updateProjectionMatrix(),
        this.currentPos.copy(this._entryEndPos),
        this.currentLookAt.copy(this._entryEndLook),
        this.currentUp.copy(_vec42),
        true)
      : false;
  }
  updateVictoryOrbit(t, e, n) {
    const i = Math.sin(e * 0.34) * 0.58;
    const r = this.isPortrait ? 4.4 : 4.1;
    _vec49.set(
      n.x + Math.sin(i) * r,
      n.y + 1.65 + Math.sin(e * 0.45) * 0.28,
      Math.max(this.cameraBounds.minZ, n.z + Math.cos(i) * r),
    );
    _vec50.set(n.x * 0.5, n.y + 2.4, -24);
    this.currentPos.lerp(_vec49, 1 - Math.exp(-3.2 * t));
    this.currentLookAt.lerp(_vec50, 1 - Math.exp(-3.6 * t));
    this.currentUp.lerp(_vec42, 1 - Math.exp(-4 * t)).normalize();
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
}
