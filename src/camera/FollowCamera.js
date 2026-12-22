import { MathUtils, Matrix4, Quaternion, Raycaster, Vector3 } from 'three';

const WORLD_UP = new Vector3(0, 1, 0);
const BASIS_RIGHT = new Vector3(1, 0, 0);
const BASIS_UP = new Vector3(0, 1, 0);
const BASIS_FORWARD = new Vector3(0, 0, -1);

const MIN_PITCH_RAD = MathUtils.degToRad(-55);
const MAX_PITCH_RAD = MathUtils.degToRad(75);
const MANUAL_ORBIT_HOLD_SEC = 2.5;
const MAJOR_ROLL_THRESHOLD_RAD = MathUtils.degToRad(25);
const TRAJ_GRAVITY = -22.5;

const _rightVec = new Vector3();
const _upVec = new Vector3();
const _fwdVec = new Vector3();
const _desiredPos = new Vector3();
const _desiredLookAt = new Vector3();
const _whiskerOrigin = new Vector3();
const _whiskerDir = new Vector3();
const _spiderCenter = new Vector3();
const _resolvedPos = new Vector3();
const _targetSurfaceNormal = new Vector3();

const _basisForward = new Vector3();
const _basisRight = new Vector3();
const _basisUp = new Vector3();
const _basisBack = new Vector3();
const _pivotPos = new Vector3();
const _camOffset = new Vector3();
const _aimDir = new Vector3();
const _focusTarget = new Vector3();
const _autoYawDir = new Vector3();
const _autoYawCross = new Vector3();

const _alignDeltaQuat = new Quaternion();
const _targetBasisQuat = new Quaternion();
const _orbitQuat = new Quaternion();
const _pitchQuat = new Quaternion();
const _lookQuat = new Quaternion();
const _autoYawQuat = new Quaternion();
const _lookMatrix = new Matrix4();
const _basisMatrix = new Matrix4();

const WHISKER_OFFSETS = [
  [0, 0, 0, 0],
  [0.08, 0, 0.28, 0],
  [-0.08, 0, -0.28, 0],
  [0, 0.06, 0, 0.24],
  [0, -0.06, 0, -0.2],
];

/**
 * Third-person follow camera supporting 360° surface-aligned comfort banking,
 * horizon-lock mode, whisker occlusion avoidance, speed FOV punch, and entry/victory orbits.
 */
export class FollowCamera {
  constructor(camera, collisionWorld, { cameraMode = 'surface-aligned' } = {}) {
    this.camera = camera;
    this.collisionWorld = collisionWorld;
    this.raycaster = new Raycaster();
    this.cameraMode = cameraMode;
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

    const initW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const initH = typeof window !== 'undefined' ? window.innerHeight : 720;
    this.isPortrait = initH > initW;

    this._camScratchA = new Vector3();
    this._camScratchB = new Vector3();
    this._camScratchC = new Vector3();
    this._whiskerOut = { dist: 3.85, occluded: false, hitGear: false };
    this.applyViewport(initW, initH);
  }

  get pitchOffset() {
    return this.pitchAngle;
  }

  set pitchOffset(val) {
    this.pitchAngle = Math.max(MIN_PITCH_RAD, Math.min(MAX_PITCH_RAD, Number(val) || 0));
  }

  setMode(mode) {
    if (mode !== 'surface-aligned' && mode !== 'world-horizon') return;
    if (this.cameraMode === mode) return;
    this.cameraMode = mode;
    this._hasPendingNormal = false;
    this._pendingTimer = 0;
    this._rollVel = 0;
    if (mode === 'world-horizon') {
      this._committedNormal.copy(WORLD_UP);
      this._majorRollActive = false;
      this.rollAngularSpeed = 0;
      this.rollComfortIntensity = 0;
    }
  }

  get yaw() {
    _fwdVec.copy(BASIS_FORWARD).applyQuaternion(this.basisQuat);
    return Math.atan2(-_fwdVec.x, -_fwdVec.z);
  }

  applyViewport(width, height) {
    const aspect = width / Math.max(1, height);
    this.isPortrait = aspect < 0.85;
    this.camera.aspect = aspect;
    this.camera.near = 0.09;
    this.camera.fov = this.isPortrait ? 68 : 62;
    this.camera.updateProjectionMatrix();
  }

  getBasisVectors(rightOut, upOut, forwardOut) {
    rightOut.copy(BASIS_RIGHT).applyQuaternion(this.basisQuat).normalize();
    upOut.copy(BASIS_UP).applyQuaternion(this.basisQuat).normalize();
    forwardOut.copy(BASIS_FORWARD).applyQuaternion(this.basisQuat).normalize();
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
    for (let k = 0; k < WHISKER_OFFSETS.length; k++) {
      const off = WHISKER_OFFSETS[k];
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
        const box = boxes[i];
        if (box.noCameraOcclude || box.isRampStep) continue;
        if (box.mesh && !this._isOccludingObject(box.mesh)) continue;
        if (
          pos.x > box.minX - pad &&
          pos.x < box.maxX + pad &&
          pos.y > box.minY - pad &&
          pos.y < box.maxY + pad &&
          pos.z > box.minZ - pad &&
          pos.z < box.maxZ + pad
        ) {
          const dxNeg = pos.x - (box.minX - pad);
          const dxPos = box.maxX + pad - pos.x;
          const dyNeg = pos.y - (box.minY - pad);
          const dyPos = box.maxY + pad - pos.y;
          const dzNeg = pos.z - (box.minZ - pad);
          const dzPos = box.maxZ + pad - pos.z;
          let minPen = dxNeg;
          let axis = 0;
          if (dxPos < minPen) { minPen = dxPos; axis = 1; }
          if (dyNeg < minPen) { minPen = dyNeg; axis = 2; }
          if (dyPos < minPen) { minPen = dyPos; axis = 3; }
          if (dzNeg < minPen) { minPen = dzNeg; axis = 4; }
          if (dzPos < minPen) axis = 5;
          if (axis === 0) pos.x = box.minX - pad;
          else if (axis === 1) pos.x = box.maxX + pad;
          else if (axis === 2) pos.y = box.minY - pad;
          else if (axis === 3) pos.y = box.maxY + pad;
          else if (axis === 4) pos.z = box.minZ - pad;
          else pos.z = box.maxZ + pad;
          pushed = true;
        }
      }
      if (!pushed) break;
    }
  }

  orbitBy(yawDelta, pitchDelta = 0) {
    if (Math.abs(yawDelta) > 1e-7) {
      _upVec.copy(BASIS_UP).applyQuaternion(this.basisQuat).normalize();
      _orbitQuat.setFromAxisAngle(_upVec, yawDelta);
      this.basisQuat.premultiply(_orbitQuat).normalize();
    }
    if (Math.abs(pitchDelta) > 1e-7) {
      this.pitchAngle = Math.max(MIN_PITCH_RAD, Math.min(MAX_PITCH_RAD, this.pitchAngle + pitchDelta));
    }
    this._manualOrbitHoldTimer = MANUAL_ORBIT_HOLD_SEC;
  }

  _setBasisFromUpForward(up, forward) {
    _basisUp.copy(up).normalize();
    _basisForward.copy(forward).addScaledVector(_basisUp, -forward.dot(_basisUp));
    if (_basisForward.lengthSq() < 1e-5) {
      _basisForward.set(0, 0, -1).addScaledVector(_basisUp, _basisUp.z);
      if (_basisForward.lengthSq() < 1e-5) {
        _basisForward.set(1, 0, 0).addScaledVector(_basisUp, -_basisUp.x);
      }
    }
    _basisForward.normalize();
    _basisBack.copy(_basisForward).negate();
    _basisRight.crossVectors(_basisUp, _basisBack).normalize();
    _basisMatrix.makeBasis(_basisRight, _basisUp, _basisBack);
    this.basisQuat.setFromRotationMatrix(_basisMatrix).normalize();
  }

  snapToStart(spiderPos, surfaceNormal = WORLD_UP, forward = BASIS_FORWARD) {
    const startUp = this.cameraMode === 'world-horizon' ? WORLD_UP : surfaceNormal;
    this._setBasisFromUpForward(startUp, forward);
    this.pitchAngle = 0;
    this._manualOrbitHoldTimer = 0;
    this._focusBlend = 0;
    this._hasLastTrajTarget = false;
    this.gearLiftOffset = 0;
    this._speedZoom = 0;
    this.camera.fov = this.isPortrait ? 68 : 62;
    this.camera.updateProjectionMatrix();
    this.currentDist = this.isPortrait ? 3.85 : 3.55;
    this.currentUp.copy(startUp).normalize();
    this._committedNormal.copy(startUp).normalize();
    this._pendingNormal.copy(startUp).normalize();
    this._pendingTimer = 0;
    this._hasPendingNormal = false;
    this._rollVel = 0;
    this.rollAngularSpeed = 0;
    this._majorRollActive = false;
    this.rollComfortIntensity = 0;

    this._computeDesired(spiderPos, startUp, null, _desiredPos, _desiredLookAt, true);
    _whiskerOrigin.copy(spiderPos).addScaledVector(startUp, 0.55);
    this.getBasisVectors(_rightVec, _upVec, _fwdVec);
    const res = this._castWhiskers(_whiskerOrigin, _desiredPos, _rightVec, _upVec, this._whiskerOut);
    _whiskerDir.subVectors(_desiredPos, _whiskerOrigin);
    const fullDist = _whiskerDir.length();
    if (fullDist > 0.05) {
      _whiskerDir.divideScalar(fullDist);
      this.currentDist = res.occluded ? Math.max(0.75, res.dist) : fullDist;
      _desiredPos.copy(_whiskerOrigin).addScaledVector(_whiskerDir, this.currentDist);
    }
    this._clampToBounds(_desiredPos);
    this.currentPos.copy(_desiredPos);
    if (startUp && startUp.y > 0.7) {
      this.currentPos.y = Math.max(this.currentPos.y, spiderPos.y + 0.35);
    }
    this.currentLookAt.copy(_desiredLookAt);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }

  _computeDesired(spiderPos, surfaceNormal, focusPounce, outPos, outLookAt, grounded = true) {
    const baseDist = this.isPortrait ? 4.1 : 3.7;
    const zoomScale =
      1 + 0.2 * this._focusBlend + 0.15 * this.rollComfortIntensity + 0.22 * this._speedZoom;
    const desiredDist = baseDist * zoomScale;
    this.getBasisVectors(_rightVec, _upVec, _fwdVec);

    const surfNormal = grounded && surfaceNormal ? surfaceNormal : _upVec;
    const ceilingFactor =
      grounded && surfaceNormal ? Math.max(0, Math.min(1, (-surfaceNormal.y - 0.25) / 0.5)) : 0;
    const upPitch = (1 - ceilingFactor) * Math.max(0, Math.min(1, this.pitchAngle / 1.1));
    const liftUp = MathUtils.lerp(0.26, -0.18, ceilingFactor);

    // Strict Center Lock: anchor orbit/look pivot strictly to spiderPos + surfaceNormal * 0.45
    _pivotPos.copy(spiderPos).addScaledVector(grounded && surfaceNormal ? surfNormal : _upVec, 0.45);

    // Apply matched pitchAngle to both camera position and look direction around the pivot
    _pitchQuat.setFromAxisAngle(_rightVec, this.pitchAngle);
    _aimDir.copy(_fwdVec).applyQuaternion(_pitchQuat).normalize();
    _camOffset
      .copy(_aimDir)
      .multiplyScalar(-desiredDist)
      .addScaledVector(_upVec, liftUp + this.gearLiftOffset);
    outPos.copy(_pivotPos).add(_camOffset);

    // Prevent floor/surface look-up collapse: glide smoothly above horizontal tabletops/sills
    if (grounded && surfaceNormal && surfaceNormal.y > 0.35) {
      const planeHeight =
        (outPos.x - spiderPos.x) * surfaceNormal.x +
        (outPos.y - spiderPos.y) * surfaceNormal.y +
        (outPos.z - spiderPos.z) * surfaceNormal.z;
      const minSurfaceClearance = 0.38 + 0.18 * upPitch;
      if (planeHeight < minSurfaceClearance) {
        const liftDelta = minSurfaceClearance - planeHeight;
        outPos.addScaledVector(surfaceNormal, liftDelta);
        _camOffset.subVectors(outPos, _pivotPos);
        const curLen = _camOffset.length();
        const targetLen = Math.max(1.65, desiredDist - liftDelta * 0.45);
        if (curLen > targetLen && curLen > 0.1) {
          outPos.copy(_pivotPos).addScaledVector(_camOffset, targetLen / curLen);
        }
      }
    }

    // Look straight through the pivot along the pitched aim ray
    outLookAt.copy(_pivotPos).addScaledVector(_aimDir, 10.5);
    if (focusPounce && focusPounce.isActive) {
      if (focusPounce.hasLanding && focusPounce.landingPos) {
        _focusTarget.copy(spiderPos).lerp(focusPounce.landingPos, 0.32);
        _focusTarget.addScaledVector(WORLD_UP, 0.35);
      } else if (focusPounce.launchVel) {
        _focusTarget.set(
          spiderPos.x + focusPounce.launchVel.x * 0.52,
          spiderPos.y + focusPounce.launchVel.y * 0.52 + 0.5 * TRAJ_GRAVITY * 0.52 * 0.52,
          spiderPos.z + focusPounce.launchVel.z * 0.52,
        );
        _focusTarget.lerp(spiderPos, 0.66);
      } else {
        _focusTarget.copy(outLookAt);
      }
      this._lastTrajTarget.copy(_focusTarget);
      this._hasLastTrajTarget = true;
    }
    if (this._focusBlend > 0.001 && this._hasLastTrajTarget) {
      _focusTarget.copy(this._lastTrajTarget);
      if (Math.abs(this.pitchAngle) > 1e-4) {
        _focusTarget.addScaledVector(_upVec, Math.sin(this.pitchAngle) * 4.2);
      }
      outLookAt.lerp(_focusTarget, 0.78 * this._focusBlend);
    }
    return desiredDist;
  }

  _clampToBounds(pos) {
    const b = this.cameraBounds;
    pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x));
    pos.y = Math.max(b.minY, Math.min(b.maxY, pos.y));
    pos.z = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
  }

  _applyCameraTransform(pos, lookAt, up) {
    this.camera.position.copy(pos);
    this.camera.up.copy(up).normalize();
    _lookMatrix.lookAt(pos, lookAt, this.camera.up);
    _lookQuat.setFromRotationMatrix(_lookMatrix);
    this.camera.quaternion.copy(_lookQuat);
  }

  _updateSurfaceNormalCommitment(dt, surfaceNormal) {
    // Keep camera horizon readable: never flip sideways (90°) or upside-down (180°) on walls
    // or ledge undersides. Allow only a gentle <=16° bank on sloped surfaces in surface-aligned mode.
    if (this.cameraMode === 'world-horizon' || surfaceNormal.y < 0.25) {
      this._committedNormal.copy(WORLD_UP);
      this._hasPendingNormal = false;
      this._pendingTimer = 0;
      this._majorRollActive = false;
      return;
    }
    _aimDir.copy(WORLD_UP).lerp(surfaceNormal, 0.22).normalize();
    this._committedNormal.lerp(_aimDir, 1 - Math.exp(-6.5 * dt)).normalize();
    this._hasPendingNormal = false;
    this._pendingTimer = 0;
    this._majorRollActive = false;
  }

  update(dt, spider, focusPounceOrFlag, isOrbiting) {
    const spiderPos = spider.pos;
    const surfaceNormal = spider.surfaceNormal || WORLD_UP;
    const isGrounded = spider.grounded !== undefined ? spider.grounded : true;
    const isSwinging = Boolean(spider.isSwinging);
    const focusActive =
      typeof focusPounceOrFlag === 'boolean'
        ? focusPounceOrFlag
        : Boolean(focusPounceOrFlag && focusPounceOrFlag.isActive);
    const focusPounce =
      focusPounceOrFlag && typeof focusPounceOrFlag === 'object' ? focusPounceOrFlag : null;

    const focusGoal = focusActive ? 1 : 0;
    const focusRate = focusActive ? 7.5 : 5.5;
    this._focusBlend += (focusGoal - this._focusBlend) * (1 - Math.exp(-focusRate * dt));
    if (this._focusBlend < 0.001 && !focusActive) {
      this._focusBlend = 0;
      this._hasLastTrajTarget = false;
    }

    if (isOrbiting) {
      this._manualOrbitHoldTimer = MANUAL_ORBIT_HOLD_SEC;
    } else if (this._manualOrbitHoldTimer > 0) {
      this._manualOrbitHoldTimer = Math.max(0, this._manualOrbitHoldTimer - dt);
    }

    // Auto-follow yaw while swinging or sprinting/scuttling forward
    if (
      !isOrbiting &&
      !focusActive &&
      this._manualOrbitHoldTimer <= 0 &&
      isSwinging &&
      spider.vel &&
      Math.hypot(spider.vel.x, spider.vel.z) > 2.0
    ) {
      this.getBasisVectors(_rightVec, _upVec, _fwdVec);
      _autoYawDir.set(spider.vel.x, 0, spider.vel.z).normalize();
      const dotFwd = Math.max(-1, Math.min(1, _fwdVec.dot(_autoYawDir)));
      if (dotFwd > -0.6 && dotFwd < 0.9995) {
        _autoYawCross.crossVectors(_fwdVec, _autoYawDir);
        const sign = _autoYawCross.dot(_upVec) >= 0 ? 1 : -1;
        const ang = Math.acos(dotFwd) * sign;
        const maxStep = 1.45 * dt;
        const step = Math.max(-maxStep, Math.min(maxStep, ang * (1 - Math.exp(-2.2 * dt))));
        if (Math.abs(step) > 1e-6) {
          _autoYawQuat.setFromAxisAngle(_upVec, step);
          this.basisQuat.premultiply(_autoYawQuat).normalize();
        }
      }
      this.pitchAngle += (0.06 - this.pitchAngle) * (1 - Math.exp(-2.4 * dt));
    } else if (
      !isOrbiting &&
      !focusActive &&
      this._manualOrbitHoldTimer <= 0 &&
      isGrounded &&
      (spider.groundSpeed || 0) > 0.35 &&
      spider.forward
    ) {
      this.getBasisVectors(_rightVec, _upVec, _fwdVec);
      _autoYawDir.copy(spider.forward).addScaledVector(_upVec, -spider.forward.dot(_upVec));
      if (_autoYawDir.lengthSq() > 1e-4) {
        _autoYawDir.normalize();
        const dotFwd = Math.max(-1, Math.min(1, _fwdVec.dot(_autoYawDir)));
        if (dotFwd > -0.72 && dotFwd < 0.9995) {
          _autoYawCross.crossVectors(_fwdVec, _autoYawDir);
          const sign = _autoYawCross.dot(_upVec) >= 0 ? 1 : -1;
          const ang = Math.acos(dotFwd) * sign;
          const maxStep = 0.85 * dt;
          const step = Math.max(-maxStep, Math.min(maxStep, ang * (1 - Math.exp(-0.95 * dt))));
          if (Math.abs(step) > 1e-6) {
            _autoYawQuat.setFromAxisAngle(_upVec, step);
            this.basisQuat.premultiply(_autoYawQuat).normalize();
          }
        }
      }
    }

    _targetSurfaceNormal.copy(isGrounded && !spider.isRappelling ? surfaceNormal : WORLD_UP).normalize();
    this._updateSurfaceNormalCommitment(dt, _targetSurfaceNormal);
    const targetUp = this.cameraMode === 'world-horizon' ? WORLD_UP : this._committedNormal;

    this.getBasisVectors(_rightVec, _upVec, _fwdVec);
    const upDot = Math.max(-1, Math.min(1, _upVec.dot(targetUp)));
    let remainingRollAngle = 0;
    if (upDot < 0.99996) {
      if (upDot < -0.9995) {
        _alignDeltaQuat.setFromAxisAngle(_rightVec, Math.PI);
      } else {
        _alignDeltaQuat.setFromUnitVectors(_upVec, targetUp);
      }
      _targetBasisQuat.copy(_alignDeltaQuat).multiply(this.basisQuat).normalize();
      const angle = Math.acos(upDot);
      if (angle >= MAJOR_ROLL_THRESHOLD_RAD && this.cameraMode === 'surface-aligned') {
        this._majorRollActive = true;
      }
      const springFreq = isGrounded ? 4.4 : 3.4;
      const clampedVel = Math.max(-springFreq * angle, Math.min(0, this._rollVel));
      const decay = Math.exp(-springFreq * dt);
      const springCoeff = clampedVel + springFreq * angle;
      const nextAngle = Math.max(0, (angle + springCoeff * dt) * decay);
      const nextVel = (clampedVel - springFreq * springCoeff * dt) * decay;
      const deltaAngle = Math.max(0, angle - nextAngle);
      this._rollVel = nextVel;
      this.rollAngularSpeed = deltaAngle / Math.max(1e-4, dt);
      remainingRollAngle = nextAngle;
      if (deltaAngle > 1e-6) {
        this.basisQuat.rotateTowards(_targetBasisQuat, deltaAngle).normalize();
      }
    } else {
      this._rollVel = 0;
      this.rollAngularSpeed = 0;
      this._majorRollActive = false;
    }

    this.getBasisVectors(_rightVec, _upVec, _fwdVec);
    if (this.cameraMode === 'world-horizon') {
      this.currentUp.copy(WORLD_UP);
      this._majorRollActive = false;
      this.rollAngularSpeed = 0;
      this.rollComfortIntensity = 0;
    } else {
      this.currentUp.lerp(_upVec, 1 - Math.exp(-16 * dt)).normalize();
      if (remainingRollAngle < 0.06 && this.rollAngularSpeed < 0.16) {
        this._majorRollActive = false;
      }
      let targetComfort = 0;
      if (this._majorRollActive) {
        const velFactor = Math.max(0, Math.min(1, (this.rollAngularSpeed - 0.12) / 1.75));
        const angleFactor = Math.max(0, Math.min(1, remainingRollAngle / 0.55));
        targetComfort = Math.min(1, Math.max(velFactor, angleFactor * 0.85));
      }
      const comfortRate = targetComfort > this.rollComfortIntensity ? 7.5 : 4.2;
      this.rollComfortIntensity +=
        (targetComfort - this.rollComfortIntensity) * (1 - Math.exp(-comfortRate * dt));
      if (this.rollComfortIntensity < 0.002 && targetComfort === 0) {
        this.rollComfortIntensity = 0;
      }
    }

    const speed = spider.vel ? Math.hypot(spider.vel.x, spider.vel.y, spider.vel.z) : 0;
    const swingZoom = !isGrounded || isSwinging ? Math.min(1, Math.max(0, (speed - 5) / 16)) : 0;
    const sprintZoom = spider.isSprinting ? 0.44 : 0;
    const targetZoom = Math.max(swingZoom, sprintZoom);
    this._speedZoom += (targetZoom - this._speedZoom) * (1 - Math.exp(-5.5 * dt));

    const targetFov =
      (this.isPortrait ? 68 : 62) + 12 * this._speedZoom + (spider.pounceState === 'aim' ? -5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    this._computeDesired(spiderPos, surfaceNormal, focusPounce, _desiredPos, _desiredLookAt, isGrounded);
    const surfNormal = isGrounded ? surfaceNormal : _upVec;
    _whiskerOrigin.copy(spiderPos).addScaledVector(surfNormal, 0.45);
    const whisker = this._castWhiskers(
      _whiskerOrigin,
      _desiredPos,
      _rightVec,
      _upVec,
      this._whiskerOut,
    );

    _whiskerDir.subVectors(_desiredPos, _whiskerOrigin);
    const desiredLen = _whiskerDir.length();
    if (desiredLen > 0.05) {
      _whiskerDir.divideScalar(desiredLen);
    } else {
      _whiskerDir.copy(_fwdVec).negate();
    }

    const targetGearLift = whisker.hitGear && !isGrounded ? 0.45 : 0;
    this.gearLiftOffset += (targetGearLift - this.gearLiftOffset) * Math.min(1, dt * 8);

    const minFloor = whisker.occluded ? 0.75 : 1.15;
    const targetDist = Math.max(minFloor, Math.min(desiredLen, whisker.dist));
    if (whisker.occluded && targetDist < this.currentDist) {
      this.currentDist = targetDist;
    } else {
      this.currentDist += (targetDist - this.currentDist) * (1 - Math.exp(-4.8 * dt));
    }
    this.currentDist = Math.max(0.75, this.currentDist);

    _resolvedPos.copy(_whiskerOrigin).addScaledVector(_whiskerDir, this.currentDist);
    this._pushOutOfSolidBoxes(_resolvedPos, 0.14);

    // Hard spider bounding-sphere protection (never pierce Spindle's mesh < 0.75u)
    _spiderCenter.copy(spiderPos).addScaledVector(surfNormal, 0.18);
    const spiderDist = _resolvedPos.distanceTo(_spiderCenter);
    if (spiderDist < 0.75) {
      if (spiderDist > 0.02) {
        _resolvedPos.sub(_spiderCenter).multiplyScalar(0.75 / spiderDist).add(_spiderCenter);
      } else {
        _resolvedPos.copy(_spiderCenter).addScaledVector(surfNormal, 0.75);
      }
      this._pushOutOfSolidBoxes(_resolvedPos, 0.12);
    }

    this._clampToBounds(_resolvedPos);
    if (!isGrounded || isSwinging || isOrbiting || whisker.occluded) {
      this.currentPos.copy(_resolvedPos);
      this.currentLookAt.copy(_desiredLookAt);
    } else {
      this.currentPos.lerp(_resolvedPos, 1 - Math.exp(-14 * dt));
      this.currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-16 * dt));
      this._pushOutOfSolidBoxes(this.currentPos, 0.12);
    }
    if (isGrounded && surfaceNormal.y > 0.7) {
      this.currentPos.y = Math.max(this.currentPos.y, spiderPos.y + 0.35);
      this._pushOutOfSolidBoxes(this.currentPos, 0.12);
    }

    // Keep Spindle visible: opacity 1.0 normally; clamp >= 0.50 only on ultra-close occlusion
    if (typeof spider.setVisualOpacity === 'function') {
      const finalSpiderDist = this.currentPos.distanceTo(_spiderCenter);
      if (whisker.occluded && finalSpiderDist < 0.85) {
        const fade = Math.max(0.5, Math.min(1, (finalSpiderDist - 0.5) / 0.35));
        spider.setVisualOpacity(fade);
      } else {
        spider.setVisualOpacity(1);
      }
    }

    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }

  updateTitleOrbit(elapsedSec) {
    const targetFov = this.isPortrait ? 66 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    const x = Math.sin(elapsedSec * 0.18) * (this.isPortrait ? 4.5 : 8.5);
    const y = 9.2 + Math.sin(elapsedSec * 0.14 + 0.4) * 1.1;
    const z = 27.5 + Math.cos(elapsedSec * 0.16) * 2.2;
    this.currentPos.set(x, y, z);
    this.currentLookAt.set(
      Math.sin(elapsedSec * 0.12) * 1.4,
      15.5 + Math.cos(elapsedSec * 0.11) * 0.8,
      -36,
    );
    this.currentUp.copy(WORLD_UP);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }

  startEntryGlide(
    spiderPos,
    surfaceNormal = WORLD_UP,
    forward = BASIS_FORWARD,
    { cinematicPan = false, beaconPos = null } = {},
  ) {
    this._entryStartPos = this.currentPos.clone();
    this._entryStartLook = this.currentLookAt.clone();
    this._entryStartUp = this.currentUp.clone();
    this._entryStartFov = this.camera.fov;
    const startUp = this.cameraMode === 'world-horizon' ? WORLD_UP : surfaceNormal;
    this._setBasisFromUpForward(startUp, forward);
    this.pitchAngle = 0;
    this._manualOrbitHoldTimer = 0;
    this._focusBlend = 0;
    this._hasLastTrajTarget = false;
    this.gearLiftOffset = 0;
    this._speedZoom = 0;
    this.currentDist = this.isPortrait ? 3.85 : 3.55;
    this._committedNormal.copy(startUp).normalize();
    this._pendingNormal.copy(startUp).normalize();
    this._pendingTimer = 0;
    this._hasPendingNormal = false;
    this._rollVel = 0;
    this.rollAngularSpeed = 0;
    this._majorRollActive = false;
    this.rollComfortIntensity = 0;

    this._entryEndPos = new Vector3();
    this._entryEndLook = new Vector3();
    this._computeDesired(spiderPos, startUp, null, this._entryEndPos, this._entryEndLook, true);
    this._clampToBounds(this._entryEndPos);

    this._entryCinematic = Boolean(cinematicPan);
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
    const targetFov = this.isPortrait ? 68 : 62;
    this.isGliding = false;
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
    this.currentPos.copy(this._entryEndPos);
    this.currentLookAt.copy(this._entryEndLook);
    this.currentUp.copy(WORLD_UP);
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }

  stepEntryGlide(dt) {
    if (!this.isGliding) return true;
    const wallElapsed = (performance.now() - this._entryStartTimeMs) / 1000;
    this._entryElapsed = Math.max(this._entryElapsed + dt, wallElapsed);
    const t = Math.min(1, this._entryElapsed / this._entryDuration);
    const smooth = t * t * t * (t * (t * 6 - 15) + 10);
    const targetFov = this.isPortrait ? 68 : 62;
    this.camera.fov = this._entryStartFov + (targetFov - this._entryStartFov) * smooth;
    this.camera.updateProjectionMatrix();

    if (this._entryCinematic && this._entryMidPos && this._entryMidLook) {
      if (smooth < 0.52) {
        const k = smooth / 0.52;
        const ks = k * k * (3 - 2 * k);
        this.currentPos.lerpVectors(this._entryStartPos, this._entryMidPos, ks);
        this.currentLookAt.lerpVectors(this._entryStartLook, this._entryMidLook, ks);
      } else {
        const k = (smooth - 0.52) / 0.48;
        const ks = k * k * (3 - 2 * k);
        this.currentPos.lerpVectors(this._entryMidPos, this._entryEndPos, ks);
        this.currentLookAt.lerpVectors(this._entryMidLook, this._entryEndLook, ks);
      }
    } else {
      this.currentPos.lerpVectors(this._entryStartPos, this._entryEndPos, smooth);
      this.currentLookAt.lerpVectors(this._entryStartLook, this._entryEndLook, smooth);
    }
    this.currentUp.lerpVectors(this._entryStartUp, WORLD_UP, smooth).normalize();
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);

    if (t >= 1) {
      this.isGliding = false;
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
      this.currentPos.copy(this._entryEndPos);
      this.currentLookAt.copy(this._entryEndLook);
      this.currentUp.copy(WORLD_UP);
      return true;
    }
    return false;
  }

  updateVictoryOrbit(dt, elapsedSec, spiderPos) {
    const orbitAngle = Math.sin(elapsedSec * 0.34) * 0.52;
    const radius = this.isPortrait ? 4.4 : 4.1;
    // Frame Spindle on the sunlit eastern sill overlooking the painted valley
    _desiredPos.set(
      spiderPos.x - Math.cos(orbitAngle) * radius,
      spiderPos.y + 1.55 + Math.sin(elapsedSec * 0.45) * 0.25,
      spiderPos.z + Math.sin(orbitAngle) * radius,
    );
    _desiredLookAt.set(spiderPos.x + 14, spiderPos.y + 1.4, spiderPos.z);
    this.currentPos.lerp(_desiredPos, 1 - Math.exp(-3.2 * dt));
    this.currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-3.6 * dt));
    this.currentUp.lerp(WORLD_UP, 1 - Math.exp(-4 * dt)).normalize();
    this._applyCameraTransform(this.currentPos, this.currentLookAt, this.currentUp);
  }
}
