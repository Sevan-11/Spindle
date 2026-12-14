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
    this.camera.fov = this.isPortrait ? 68 : 62;
    this.camera.updateProjectionMatrix();
  }
  getBasisVectors(t, e, n) {
    t.copy(_vec43).applyQuaternion(this.basisQuat).normalize();
    e.copy(_vec44).applyQuaternion(this.basisQuat).normalize();
    n.copy(_vec45).applyQuaternion(this.basisQuat).normalize();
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
    _vec51.copy(t).addScaledVector(i, 0.34);
    _vec52.subVectors(_vec49, _vec51);
    const r = _vec52.length();
    if (r > 0.05 && this.collisionWorld.cameraOccluders.length > 0) {
      _vec52.divideScalar(r);
      this.raycaster.set(_vec51, _vec52);
      this.raycaster.near = 0.12;
      this.raycaster.far = r + 0.35;
      const a = this.raycaster.intersectObjects(this.collisionWorld.cameraOccluders, false);
      if (a.length > 0) {
        const dist = a[0].distance;
        this.currentDist = Math.max(0.02, Math.min(dist - 0.14, Math.max(0.32, dist - 0.25)));
        _vec49.copy(_vec51).addScaledVector(_vec52, this.currentDist);
      }
    }
    this._clampToShaft(_vec49, t, false);
    this.currentPos.copy(_vec49);
    if (i && i.y > 0.7) {
      this.currentPos.y = Math.max(this.currentPos.y, t.y + 0.14);
    }
    this.currentLookAt.copy(_vec50);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
  _computeDesired(t, e, n, i, r, grounded = true) {
    const a = this.isPortrait ? 4.1 : 3.7;
    const o = 1 + 0.2 * this._focusBlend + 0.15 * this.rollComfortIntensity + 0.22 * this._speedZoom;
    const c = a * o;
    this.getBasisVectors(_vec46, _vec47, _vec48);
    const ceilingFactor = grounded && e ? Math.max(0, Math.min(1, (-e.y - 0.25) / 0.5)) : 0;
    const upPitch = (1 - ceilingFactor) * Math.max(0, Math.min(1, this.pitchAngle / 1.1));
    const pivotUp = MathUtils.lerp(0.72, -0.58, ceilingFactor) + 0.36 * upPitch;
    const liftUp = MathUtils.lerp(0.28, -0.18, ceilingFactor);
    // True third-person orbit pivot just above the spider (inverted smoothly under ceilings)
    _vec60.copy(t).addScaledVector(_vec47, pivotUp).addScaledVector(_vec46, 0.34 * upPitch);
    // Apply matched pitchAngle to both camera position and look direction around the pivot
    _quat7.setFromAxisAngle(_vec46, this.pitchAngle);
    _vec62.copy(_vec48).applyQuaternion(_quat7).normalize();
    // Place camera behind the pitched look direction, with slight vertical framing lift
    _vec61
      .copy(_vec62)
      .multiplyScalar(-c)
      .addScaledVector(_vec47, liftUp + this.gearLiftOffset);
    i.copy(_vec60).add(_vec61);
    // Look straight through the pivot along the pitched aim ray (keeps spider locked in lower-center frame)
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
    const m = (this.isPortrait ? 68 : 62) + 12 * this._speedZoom + (e.pounceState === 'aim' ? -5 : 0);
    if (Math.abs(this.camera.fov - m) > 0.05) {
      this.camera.fov += (m - this.camera.fov) * Math.min(1, t * 8);
      this.camera.updateProjectionMatrix();
    }
    this._computeDesired(r, a, h, _vec49, _vec50, o);
    const p = o ? a : _vec47;
    _vec51.copy(r).addScaledVector(p, 0.28);
    _vec52.subVectors(_vec49, _vec51);
    const S = _vec52.length();
    let y = S;
    let _ = false;
    if (S > 0.05 && this.collisionWorld.cameraOccluders.length > 0) {
      _vec52.divideScalar(S);
      const P = [
        [0, 0],
        [0.2, 0],
        [-0.2, 0],
        [0, 0.18],
        [0, -0.18],
      ];
      for (let F = 0; F < P.length; F++) {
        const [N, q] = P[F];
        _vec53.copy(_vec51).addScaledVector(_vec46, N).addScaledVector(_vec47, q);
        this.raycaster.set(_vec53, _vec52);
        this.raycaster.near = 0.08;
        this.raycaster.far = S + 0.35;
        const $ = this.raycaster.intersectObjects(this.collisionWorld.cameraOccluders, false);
        if ($.length > 0) {
          const U = $[0];
          const dist = U.distance;
          const Y = Math.max(0.45, dist - 0.25);
          if (Y < y) {
            y = Y;
            if (U.object && (U.object.name === 'gear-body' || U.object.userData?.isGear)) {
              _ = true;
            }
          }
        }
      }
    }
    const C = _ && !o ? 0.45 : 0;
    this.gearLiftOffset += (C - this.gearLiftOffset) * Math.min(1, t * 8);
    if (y < this.currentDist) {
      this.currentDist = y;
    } else {
      this.currentDist += (y - this.currentDist) * (1 - Math.exp(-6.2 * t));
    }
    this.currentDist = Math.max(y < S - 0.05 ? 0.45 : 0.95, this.currentDist);
    _vec54.copy(_vec51).addScaledVector(_vec52, this.currentDist);
    if (y < S - 0.35 && (e.isRappelling || o)) {
      const cramp = Math.max(0, Math.min(1, (1.6 - this.currentDist) / 0.65));
      _vec54.addScaledVector(_vec46, 0.28 * cramp).addScaledVector(_vec47, 0.22 * cramp);
    }
    const R = c || r.y >= 13;
    this._clampToShaft(_vec54, r, R);
    if (!o || c || i) {
      // Lock pivot tightly during swings, airtime, and manual orbiting so framing never drifts
      this.currentPos.copy(_vec54);
      this.currentLookAt.copy(_vec50);
    } else {
      const b = y < S - 0.15 ? 26 : 18;
      const x = 18;
      this.currentPos.lerp(_vec54, 1 - Math.exp(-b * t));
      this.currentLookAt.lerp(_vec50, 1 - Math.exp(-x * t));
    }
    if (o && a.y > 0.7) {
      this.currentPos.y = Math.max(this.currentPos.y, r.y + 0.18);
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
