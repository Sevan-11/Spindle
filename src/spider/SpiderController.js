import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  GRAVITY,
  MAX_DRAGLINE_LENGTH,
  MOVING_SURFACE_MAX_INHERIT_SPEED,
  RAPPEL_REEL_SPEED,
  SPAWN_POSITION,
} from '../config/constants.js';
import { SpiderState, SpiderStateMachine } from './SpiderStateMachine.ts';
import {
  DEFAULT_FORWARD,
  IMPACT_ROLL_DURATION,
  MAX_PHYSICS_DT,
  MAX_SWING_AIR_SPEED,
  SPIDER_FOOT_RADIUS,
  WORLD_UP,
} from './locomotion/constants.js';
import { stepFocusAim, stepGrounded, stepImpactRoll } from './locomotion/groundedLocomotion.js';
import {
  clampSafeVelocity,
  performGroundOrStrandJump,
  stepAirborne,
} from './locomotion/airborneLocomotion.js';
import {
  beginSwing as beginGrappleSwing,
  computeDraglineSwingViable,
  releaseGrapple,
  stepGrappleSwing,
  stepWebZip,
  triggerWebZip as startWebZip,
} from './locomotion/grappleLocomotion.js';
import {
  enterRappelFromDragline,
  exitRappelToFall,
  kickOffRappel,
  stepRappel,
} from './locomotion/rappelLocomotion.js';
import {
  beginAnchorAim as startAnchorAim,
  beginTargetedPounce as startTargetedPounce,
  cancelAnchorAim as stopAnchorAim,
  cancelTargetedPounce as stopTargetedPounce,
  cutDragline as severDragline,
  hidePounceVisuals,
  onAnchorQuickTap as handleAnchorQuickTap,
  releaseAnchorAim as finishAnchorAim,
  releaseTargetedPounce as launchTargetedPounce,
  stepTargetedPounceAim,
  stepTargetedPounceFlight,
  syncSilkButtonLabel,
} from './locomotion/pounceAndSilk.js';

const _movingInv = new Matrix4();
const _movingDelta = new Matrix4();
const _movingQuat = new Quaternion();
const _movingOldPos = new Vector3();
const _movingPos = new Vector3();
const _movingScale = new Vector3();

const _camRight = new Vector3();
const _camUp = new Vector3();
const _camFwd = new Vector3();
const _projFwd = new Vector3();
const _projRight = new Vector3();
const _alignQuat = new Quaternion();
const _targetQuat = new Quaternion();
const _basisRight = new Vector3();
const _basisBack = new Vector3();
const _basisMat = new Matrix4();
const _feetPos = new Vector3();
const _spinneretPos = new Vector3();
const _downRay = new Vector3(0, -1, 0);

export class SpiderController {
  constructor(rig, collisionWorld, focusPounce, silkSystem, grappleSystem) {
    this.rig = rig;
    this.collisionWorld = collisionWorld;
    this.focusPounce = focusPounce;
    this.silkSystem = silkSystem;
    this.grappleSystem = grappleSystem;

    this.fsm = new SpiderStateMachine(SpiderState.GROUNDED);
    this.pos = SPAWN_POSITION.clone();
    this.vel = new Vector3();
    this.moveDir = new Vector3();
    this.surfaceNormal = WORLD_UP.clone();
    this.forward = DEFAULT_FORWARD.clone();
    this.visualQuat = new Quaternion();

    this.grounded = true;
    this.currentSupport = null;
    this.ridingGear = null;
    this.lastCheckpoint = SPAWN_POSITION.clone();
    this.lastCheckpointForward = DEFAULT_FORWARD.clone();
    this.activeCheckpointId = null;
    this.goalReached = false;

    this.onGoalReached = null;
    this.onRespawnVisual = null;
    this.onCameraReset = null;
    this.onScuttleStep = null;
    this.onPounceLaunch = null;
    this.onLand = null;
    this.onNonStickSlip = null;
    this.onSilkWeave = null;
    this.onSwingLaunch = null;
    this.onCheckpointActivated = null;

    this.groundSpeed = 0;
    this.airborneTime = 0;
    this.coyoteTimer = 0;
    this.edgeWrapCooldown = 0;
    this.postGrappleAirDampTimer = 0;
    this.nonStickSlipCount = 0;
    this.silkWovenCount = 0;
    this.fallCount = 0;
    this._stepDistAccum = 0;

    this.respawnPhase = 'none';
    this.respawnTimer = 0;
    this.impactRollTimer = 0;
    this.impactRollVel = new Vector3();
    this.swingReleaseCooldown = 0;
    this.swingInputBuffer = 0;
    this.isSprinting = false;
    this._sprintBlend = 0;
    this.hangtimeSlowTimer = 0;
    this.hangtimeTimeScale = 1;

    this.pounceState = 'none';
    this.pounceCooldown = 0;
    this.pounceTarget = null;
    this._pounceStart = new Vector3();
    this._pounceEnd = new Vector3();
    this._pounceEndNormal = WORLD_UP.clone();
    this._pounceArcHeight = 1.2;
    this._pounceDuration = 0.35;
    this._pounceElapsed = 0;
    this._pounceLine = null;
    this._pounceRing = null;
    this._pounceArcPts = new Float32Array(17 * 3);

    this.isRappelling = false;
    this.isTethered = false;
    this.isAnchorAiming = false;
    this.draglineAnchor = new Vector3();
    this.draglineNormal = WORLD_UP.clone();
    this._rappelAnchor = new Vector3();
    this._rappelStartPos = new Vector3();
    this._rappelStartNormal = WORLD_UP.clone();
    this._rappelFwd = DEFAULT_FORWARD.clone();
    this._rappelSwayVel = new Vector3();
    this._rappelLength = 1;
    this._rappelReelDir = 0;
    this._lastSilkBtnMode = '';

    this.puzzleSystem = null;
    this.pullTarget = null;
    this._movingSurfaceVel = new Vector3();
    this.draglineAnchorMesh = null;
    this.draglineLocalPos = new Vector3();
    this._visualMats = null;
    this._lastVisualOpacity = 1;

    this._computeTargetQuat(this.surfaceNormal, this.forward, this.visualQuat);
    this._syncRigTransform(1);
  }

  get locomotionState() {
    return this.fsm.current;
  }

  get yaw() {
    return Math.atan2(-this.forward.x, -this.forward.z);
  }

  set yaw(angle) {
    this.forward.set(-Math.sin(angle), 0, -Math.cos(angle));
    this._orthogonalizeForward();
  }

  get isSwinging() {
    return this.grappleSystem.isSwinging || this.grappleSystem.isZipping;
  }

  setVisualOpacity(alpha) {
    const clamped = Math.max(0.14, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
    if (
      Math.abs(clamped - this._lastVisualOpacity) < 0.015 &&
      (clamped < 0.995 || this._lastVisualOpacity >= 0.995)
    ) {
      return;
    }
    this._lastVisualOpacity = clamped;
    if (this.rig && typeof this.rig.setOpacity === 'function') {
      this.rig.setOpacity(clamped);
      return;
    }
    if (!this._visualMats && this.rig && this.rig.bodyGroup) {
      const seen = new Set();
      this.rig.bodyGroup.traverse((obj) => {
        if (obj.isMesh && obj.material && !seen.has(obj.material)) {
          seen.add(obj.material);
        }
      });
      this._visualMats = Array.from(seen);
    }
    if (!this._visualMats) return;
    const isTransparent = clamped < 0.995;
    for (let idx = 0; idx < this._visualMats.length; idx++) {
      const mat = this._visualMats[idx];
      if (mat.transparent !== isTransparent) {
        mat.transparent = isTransparent;
        mat.depthWrite = !isTransparent;
        mat.needsUpdate = true;
      }
      mat.opacity = clamped;
    }
  }

  reset() {
    this.pos.copy(SPAWN_POSITION);
    this.vel.set(0, 0, 0);
    this.moveDir.set(0, 0, 0);
    this.surfaceNormal.copy(WORLD_UP);
    this.forward.copy(DEFAULT_FORWARD);
    this.grounded = true;
    this.currentSupport = null;
    this.ridingGear = null;
    this.lastCheckpoint.copy(SPAWN_POSITION);
    this.lastCheckpointForward.copy(DEFAULT_FORWARD);
    this.activeCheckpointId = null;
    this.goalReached = false;
    this.groundSpeed = 0;
    this.airborneTime = 0;
    this.coyoteTimer = 0;
    this.edgeWrapCooldown = 0;
    this.postGrappleAirDampTimer = 0;
    this.nonStickSlipCount = 0;
    this.silkWovenCount = 0;
    this.fallCount = 0;
    this._stepDistAccum = 0;
    this.respawnPhase = 'none';
    this.respawnTimer = 0;
    this.impactRollTimer = 0;
    this.impactRollVel.set(0, 0, 0);
    this.swingReleaseCooldown = 0;
    this.swingInputBuffer = 0;
    this.isSprinting = false;
    this._sprintBlend = 0;
    this.hangtimeSlowTimer = 0;
    this.hangtimeTimeScale = 1;
    this.pounceState = 'none';
    this.pounceCooldown = 0;
    this.pounceTarget = null;
    this.isRappelling = false;
    this.isTethered = false;
    this.isAnchorAiming = false;
    this._rappelSwayVel.set(0, 0, 0);
    this.fsm.reset(SpiderState.GROUNDED);
    syncSilkButtonLabel(this);
    this.setVisualOpacity(1);
    hidePounceVisuals(this);
    this.focusPounce.cancel();
    this.grappleSystem.reset();
    this.silkSystem.reset();
    if (this.onRespawnVisual) {
      this.onRespawnVisual('none');
    }
    this._computeTargetQuat(this.surfaceNormal, this.forward, this.visualQuat);
    this._syncRigTransform(1);
  }

  respawnAtLastCheckpoint() {
    this._completeCheckpointRespawn();
  }

  triggerJump() {
    if (this.goalReached || this.respawnPhase !== 'none') return false;
    if (this.isRappelling) {
      kickOffRappel(this);
      return true;
    }
    if (this.grappleSystem.isSwinging || this.grappleSystem.isZipping) {
      releaseGrapple(this, true);
      if (this.onPounceLaunch) {
        this.onPounceLaunch();
      }
      return true;
    }
    if (this.grounded || this.coyoteTimer > 0) {
      return performGroundOrStrandJump(this, () => enterRappelFromDragline(this));
    }
    return false;
  }

  beginPounceAim() {
    this.triggerJump();
  }

  releasePounce() {}

  cancelPounceAim() {
    if (this.focusPounce.isActive) {
      this.focusPounce.cancel();
    }
  }

  beginTargetedPounce() {
    return startTargetedPounce(this);
  }

  releaseTargetedPounce() {
    return launchTargetedPounce(this);
  }

  cancelTargetedPounce() {
    stopTargetedPounce(this);
  }

  triggerSilk(camera = null) {
    return this.onAnchorQuickTap(camera);
  }

  onAnchorQuickTap(camera = null) {
    return handleAnchorQuickTap(
      this,
      camera,
      () => enterRappelFromDragline(this),
      () => exitRappelToFall(this),
    );
  }

  beginAnchorAim() {
    return startAnchorAim(this);
  }

  releaseAnchorAim() {
    return finishAnchorAim(this);
  }

  cancelAnchorAim() {
    stopAnchorAim(this);
  }

  cutDragline() {
    severDragline(this, () => exitRappelToFall(this));
  }

  beginSwing() {
    return beginGrappleSwing(this);
  }

  endSwing() {
    this.swingInputBuffer = 0;
    if (this.grappleSystem.isSwinging) {
      releaseGrapple(this, false);
      return true;
    }
    return false;
  }

  triggerWebZip() {
    return startWebZip(this);
  }

  triggerSwing() {
    if (this.grappleSystem.isSwinging) {
      releaseGrapple(this, true);
      return true;
    }
    return this.beginSwing();
  }

  update(rawDt, scaledDt, input, followCam) {
    if (this.respawnPhase !== 'none') {
      this._syncStateMachine(rawDt);
      this._stepRespawnTransition(rawDt);
      return;
    }

    if (this.edgeWrapCooldown > 0) {
      this.edgeWrapCooldown = Math.max(0, this.edgeWrapCooldown - rawDt);
    }

    this._applyGearCarry(scaledDt);

    this.focusPounce.update(
      rawDt,
      this,
      input.moveX,
      input.moveZ,
      followCam,
      this.grounded && !this.grappleSystem.isSwinging && !this.goalReached,
    );

    const moveMag = this._computeCameraRelativeMoveDir(input, followCam);
    this._stepTimersAndSprint(rawDt, input, moveMag);
    this._applyMovingSurfaceCarry(scaledDt);

    const activeState = this._syncStateMachine(rawDt);
    switch (activeState) {
      case SpiderState.RAPPELLING:
        stepRappel(this, scaledDt, input, followCam);
        break;
      case SpiderState.ZIPPING:
        stepWebZip(this, scaledDt);
        break;
      case SpiderState.SWINGING:
        stepGrappleSwing(this, scaledDt, moveMag);
        break;
      case SpiderState.POUNCE_FLIGHT:
        stepTargetedPounceFlight(this, scaledDt);
        break;
      case SpiderState.POUNCE_AIM:
        stepTargetedPounceAim(this, rawDt, followCam.camera);
        break;
      case SpiderState.IMPACT_ROLL:
        stepImpactRoll(this, scaledDt, moveMag);
        break;
      case SpiderState.FOCUS_AIM:
        stepFocusAim(this, rawDt);
        break;
      case SpiderState.GROUNDED:
        stepGrounded(this, scaledDt, moveMag);
        break;
      case SpiderState.AIRBORNE:
      default:
        stepAirborne(this, scaledDt, moveMag);
        break;
    }

    this._stepPostLocomotionSystems(rawDt, scaledDt, followCam);
    if (this.pos.y < this.collisionWorld.shaftBounds.abyssY) {
      this._triggerFallRespawn();
      this._syncStateMachine(0);
      return;
    }
    this._syncStateMachine(0);
    this._syncRigAndVisuals(rawDt, followCam);
  }

  _syncStateMachine(dt) {
    return this.fsm.sync(
      {
        respawnPhase: this.respawnPhase,
        isRappelling: this.isRappelling,
        isZipping: Boolean(this.grappleSystem.isZipping && this.grappleSystem.activeAnchor),
        isSwinging: Boolean(this.grappleSystem.isSwinging && this.grappleSystem.activeAnchor),
        pounceState: this.pounceState,
        impactRollTimer: this.impactRollTimer,
        focusActive: Boolean(this.focusPounce.isActive),
        grounded: this.grounded,
      },
      dt,
    );
  }

  _applyGearCarry(scaledDt) {
    if (!this.grounded || !this.ridingGear) return;
    const gear = this.ridingGear;
    const angle = gear.angularVelocity * scaledDt;
    const relX = this.pos.x - gear.cx;
    const relZ = this.pos.z - gear.cz;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    this.pos.x = gear.cx + relX * cosA + relZ * sinA;
    this.pos.z = gear.cz - relX * sinA + relZ * cosA;
    const fwdX = this.forward.x;
    const fwdZ = this.forward.z;
    this.forward.x = fwdX * cosA + fwdZ * sinA;
    this.forward.z = -fwdX * sinA + fwdZ * cosA;
    this.forward.normalize();
  }

  _computeCameraRelativeMoveDir(input, followCam) {
    const moveMag = Math.min(1, Math.hypot(input.moveX, input.moveZ));
    if (moveMag > 0.08 && !this.goalReached) {
      followCam.getBasisVectors(_camRight, _camUp, _camFwd);
      const activeNormal = this.grounded ? this.surfaceNormal : WORLD_UP;
      const alignDot = Math.max(-1, Math.min(1, _camUp.dot(activeNormal)));
      if (alignDot > 0.9995) {
        _projFwd.copy(_camFwd);
        _projRight.copy(_camRight);
      } else if (alignDot < -0.35) {
        _projFwd.copy(_camFwd).addScaledVector(activeNormal, -_camFwd.dot(activeNormal));
        if (_projFwd.lengthSq() < 1e-4) {
          _projFwd.copy(this.forward).addScaledVector(activeNormal, -this.forward.dot(activeNormal));
        }
        if (_projFwd.lengthSq() < 1e-4) {
          _projFwd.set(0, 0, -1).addScaledVector(activeNormal, activeNormal.z);
        }
        _projFwd.normalize();
        _projRight.copy(_camRight).addScaledVector(activeNormal, -_camRight.dot(activeNormal));
        if (_projRight.lengthSq() < 1e-4) {
          _projRight.crossVectors(activeNormal, _projFwd);
        }
        _projRight.normalize();
      } else {
        _alignQuat.setFromUnitVectors(_camUp, activeNormal);
        _projFwd.copy(_camFwd).applyQuaternion(_alignQuat).normalize();
        _projRight.copy(_camRight).applyQuaternion(_alignQuat).normalize();
      }
      this.moveDir.copy(_projRight).multiplyScalar(input.moveX).addScaledVector(_projFwd, -input.moveZ);
      if (this.moveDir.lengthSq() > 1e-5) {
        this.moveDir.normalize();
      } else {
        this.moveDir.set(0, 0, 0);
      }
    } else {
      this.moveDir.set(0, 0, 0);
    }
    return moveMag;
  }

  _stepTimersAndSprint(rawDt, input, moveMag) {
    if (this.swingReleaseCooldown > 0) {
      this.swingReleaseCooldown = Math.max(0, this.swingReleaseCooldown - rawDt);
    }
    if (this.swingInputBuffer > 0) {
      this.swingInputBuffer = Math.max(0, this.swingInputBuffer - rawDt);
      if (
        !this.grounded &&
        !this.isSwinging &&
        this.swingReleaseCooldown <= 0 &&
        this.grappleSystem.isReady
      ) {
        this.beginSwing();
      }
    }
    if (this.grounded || this.isSwinging) {
      this.hangtimeSlowTimer = 0;
      this.hangtimeTimeScale = 1;
    } else if (this.hangtimeSlowTimer > 0) {
      this.hangtimeSlowTimer = Math.max(0, this.hangtimeSlowTimer - Math.min(rawDt, MAX_PHYSICS_DT));
      if (this.hangtimeSlowTimer > 0.15) {
        this.hangtimeTimeScale = 0.55;
      } else if (this.hangtimeSlowTimer > 0) {
        this.hangtimeTimeScale = 0.55 + 0.45 * (1 - this.hangtimeSlowTimer / 0.15);
      } else {
        this.hangtimeTimeScale = 1;
      }
    }

    const wantsSprint =
      !!(input && input.sprint) &&
      (this.grounded || this._sprintBlend > 0.15) &&
      !(this.grappleSystem.isSwinging || this.grappleSystem.isZipping) &&
      moveMag > 0.08 &&
      !this.focusPounce.isActive &&
      this.impactRollTimer <= 0;
    const sprintTarget = wantsSprint ? 1 : 0;
    const sprintRate = 1 / 0.15;
    this._sprintBlend +=
      Math.sign(sprintTarget - this._sprintBlend) *
      Math.min(Math.abs(sprintTarget - this._sprintBlend), sprintRate * rawDt);
    this.isSprinting = wantsSprint && this._sprintBlend > 0.15;

    if (this.grounded) {
      this.coyoteTimer = 0.14;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - rawDt);
    }
    if (this.pounceCooldown > 0) {
      this.pounceCooldown = Math.max(0, this.pounceCooldown - rawDt);
    }
  }

  _applyMovingSurfaceCarry(scaledDt) {
    const groundMesh = this.grounded ? this.currentSupport?.ref?.mesh : null;
    if (groundMesh && groundMesh.userData?.isMovingSurface && groundMesh.userData.prevMatrixWorld) {
      _movingInv.copy(groundMesh.userData.prevMatrixWorld).invert();
      _movingDelta.multiplyMatrices(groundMesh.matrixWorld, _movingInv);
      _movingOldPos.copy(this.pos);
      this.pos.applyMatrix4(_movingDelta);
      const invDt = 1 / Math.max(scaledDt, 0.001);
      this._movingSurfaceVel.subVectors(this.pos, _movingOldPos).multiplyScalar(invDt);
      const surfSpd = this._movingSurfaceVel.length();
      if (!Number.isFinite(surfSpd)) {
        this._movingSurfaceVel.set(0, 0, 0);
      } else if (surfSpd > MOVING_SURFACE_MAX_INHERIT_SPEED) {
        this._movingSurfaceVel.multiplyScalar(MOVING_SURFACE_MAX_INHERIT_SPEED / surfSpd);
      }
      _movingDelta.decompose(_movingPos, _movingQuat, _movingScale);
      this.surfaceNormal.applyQuaternion(_movingQuat).normalize();
      this.forward.applyQuaternion(_movingQuat);
      this._orthogonalizeForward();
    } else if (this.grounded) {
      this._movingSurfaceVel.set(0, 0, 0);
    }

    if ((this.isTethered || this.isRappelling) && this.draglineAnchorMesh?.userData?.isMovingSurface) {
      this.draglineAnchor
        .copy(this.draglineLocalPos)
        .applyMatrix4(this.draglineAnchorMesh.matrixWorld);
      if (this.isRappelling) {
        this._rappelAnchor.copy(this.draglineAnchor);
      }
    }
  }

  _stepPostLocomotionSystems(rawDt, scaledDt, followCam) {
    if (this.isAnchorAiming) {
      _feetPos.copy(this.pos).addScaledVector(this.surfaceNormal, -SPIDER_FOOT_RADIUS);
      this.grappleSystem.updateAnchorPreview(_feetPos, followCam.camera, this.surfaceNormal);
    }

    const strandBounce =
      !this.grounded && !this.isSwinging && !this.isRappelling && this.pounceState !== 'flight'
        ? this.grappleSystem.checkBounceStrands(this.pos, this.vel, SPIDER_FOOT_RADIUS, scaledDt)
        : this.grappleSystem.checkBounceStrands(this.pos, null, SPIDER_FOOT_RADIUS, scaledDt);
    if (strandBounce) {
      this.grounded = false;
      this.impactRollTimer = 0;
      this.impactRollVel.set(0, 0, 0);
      this.coyoteTimer = 0;
      this.airborneTime = 0.08;
      this.currentSupport = null;
      this.ridingGear = null;
      this.surfaceNormal.copy(WORLD_UP);
      this.pos.addScaledVector(strandBounce.normal, 0.18);
      this.vel.copy(strandBounce.launchVel);
      this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
      const bounceHoriz = Math.hypot(this.vel.x, this.vel.z);
      if (bounceHoriz > 0.35) {
        this.forward.set(this.vel.x / bounceHoriz, 0, this.vel.z / bounceHoriz);
      }
      this._orthogonalizeForward();
      this.rig.triggerLandPulse(0.75);
    }

    if (this.isTethered && !this.isRappelling && this.pounceState !== 'flight') {
      if (this.grounded && this.pos.distanceTo(this.draglineAnchor) > MAX_DRAGLINE_LENGTH) {
        this.isTethered = false;
        this.grappleSystem.detach();
      } else if (
        !this.grounded &&
        !this.isSwinging &&
        this.pounceState === 'none' &&
        (this.draglineNormal.y < -0.35 || this.pos.y < this.draglineAnchor.y - 0.25)
      ) {
        const airCheck = this.collisionWorld.raycastSurface(this.pos, _downRay, 1.25, 0);
        if (!airCheck || airCheck.distance >= 1.1) {
          enterRappelFromDragline(this);
        }
      }
    }

    if (
      this.puzzleSystem &&
      this.grounded &&
      !this.isTethered &&
      !this.isRappelling &&
      !this.isAnchorAiming &&
      this.pounceState === 'none'
    ) {
      this.pullTarget = this.puzzleSystem.findPullTarget(this.pos, followCam.camera);
    } else {
      this.pullTarget = null;
    }

    syncSilkButtonLabel(this);
    this._checkDiegeticCheckpoints();

    if (!this.isRappelling && !this.isAnchorAiming) {
      this.grappleSystem.updateAvailability(
        rawDt,
        this.pos,
        followCam.camera,
        this.swingReleaseCooldown > 0,
        this.surfaceNormal,
        this.grounded,
      );
    }
    if (!this.grounded && (this.isRappelling || this.isTethered) && computeDraglineSwingViable(this)) {
      this.grappleSystem.isReady = true;
    } else if (this.isRappelling) {
      this.grappleSystem.isReady = false;
    }
  }

  _syncRigAndVisuals(rawDt) {
    this._syncRigTransform(1 - Math.exp(-15 * rawDt));
    if (this.rig.bodyGroup) {
      if (this.isRappelling) {
        const targetPitch = this._rappelReelDir < -0.1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        this.rig.bodyGroup.rotation.x +=
          (targetPitch - this.rig.bodyGroup.rotation.x) * (1 - Math.exp(-12 * rawDt));
        this.rig.bodyGroup.rotation.y = 0;
        this.rig.bodyGroup.rotation.z = 0;
      } else if (this.impactRollTimer > 0) {
        const rollPhase = 1 - this.impactRollTimer / IMPACT_ROLL_DURATION;
        this.rig.bodyGroup.rotation.set(-rollPhase * Math.PI * 2, 0, 0);
      } else if (!this.grounded) {
        const targetPitch = Math.max(-0.42, Math.min(0.42, this.vel.y * 0.032));
        const rightX = -this.forward.z;
        const rightZ = this.forward.x;
        const latVel = this.vel.x * rightX + this.vel.z * rightZ;
        const targetBank = Math.max(-0.32, Math.min(0.32, -latVel * 0.04));
        const blend = 1 - Math.exp(-10 * rawDt);
        this.rig.bodyGroup.rotation.x += (targetPitch - this.rig.bodyGroup.rotation.x) * blend;
        this.rig.bodyGroup.rotation.z += (targetBank - this.rig.bodyGroup.rotation.z) * blend;
        this.rig.bodyGroup.rotation.y = 0;
      } else {
        this.rig.bodyGroup.rotation.set(0, 0, 0);
      }
    }

    this.rig.update(rawDt, {
      speed: this.isRappelling ? Math.abs(this._rappelReelDir) * RAPPEL_REEL_SPEED : this.groundSpeed,
      grounded: this.grounded,
      isGrounded: this.grounded,
      isPounceAiming: this.pounceState === 'aim' || this.focusPounce.isActive,
      isFocusing: this.focusPounce.isActive,
      isSwinging: this.grappleSystem.isSwinging || this.grappleSystem.isZipping,
      isAirborne: !this.grounded && !this.isRappelling,
      isRappelling: this.isRappelling,
      isSprinting: this.isSprinting,
      velocityY: this.vel.y,
    });

    if (this.isRappelling) {
      this.rig.getSpinneretWorldPos(_spinneretPos);
      this.grappleSystem.updateRappelVisual(_spinneretPos, this._rappelAnchor, this.draglineAnchor);
    } else if (this.isTethered) {
      this.rig.getSpinneretWorldPos(_spinneretPos);
      this.grappleSystem.updateRappelVisual(_spinneretPos, this.draglineAnchor);
    } else if (this.grappleSystem.isSwinging || this.grappleSystem.isZipping) {
      this.rig.getSpinneretWorldPos(_spinneretPos);
      this.grappleSystem.updateTetherVisual(_spinneretPos);
    } else {
      this.grappleSystem.updateTetherVisual(this.pos);
    }

    const belowShadow = this.grounded
      ? null
      : this.collisionWorld.sampleSurfaceBelow(
          this.pos.x,
          this.pos.y + 0.08,
          this.pos.z,
          SPIDER_FOOT_RADIUS,
        );
    this.rig.updateShadow(this.pos, belowShadow, this.grounded, this.surfaceNormal);
  }

  _checkDiegeticCheckpoints() {
    const checkpoints = this.collisionWorld.checkpoints;
    for (let idx = 0; idx < checkpoints.length; idx++) {
      const checkpoint = checkpoints[idx];
      if (
        this.pos.distanceTo(checkpoint.pos) <= checkpoint.radius &&
        Math.abs(this.pos.y - checkpoint.pos.y) <= 2.4
      ) {
        const newlyActivated = checkpoint.activate();
        this.lastCheckpoint.copy(checkpoint.spawnPos);
        this.lastCheckpointForward.copy(checkpoint.spawnForward);
        this.activeCheckpointId = checkpoint.id;
        if (newlyActivated && this.onCheckpointActivated) {
          this.onCheckpointActivated(checkpoint.id);
        }
      }
    }
  }

  _triggerFallRespawn() {
    this.fallCount += 1;
    this.respawnPhase = 'fade';
    this.respawnTimer = 0.24;
    this.grounded = false;
    this.ridingGear = null;
    this.currentSupport = null;
    this.focusPounce.cancel();
    this.grappleSystem.detach();
    if (this.onRespawnVisual) {
      this.onRespawnVisual('fade');
    }
  }

  _stepRespawnTransition(dt) {
    this.respawnTimer -= dt;
    if (this.respawnPhase === 'impact') {
      this.vel.y += GRAVITY * dt;
      this.pos.addScaledVector(this.vel, dt);
      this._syncRigTransform(Math.min(1, dt * 12));
    }
    if (this.respawnTimer <= 0) {
      this._completeCheckpointRespawn();
    }
  }

  _completeCheckpointRespawn() {
    this.respawnPhase = 'none';
    this.respawnTimer = 0;
    this.pos.copy(this.lastCheckpoint);
    this.vel.set(0, 0, 0);
    this.surfaceNormal.copy(WORLD_UP);
    this.forward.copy(this.lastCheckpointForward).normalize();
    this.grounded = true;
    this.impactRollTimer = 0;
    this.impactRollVel.set(0, 0, 0);
    this.airborneTime = 0;
    this.edgeWrapCooldown = 0;
    this.postGrappleAirDampTimer = 0;
    this.currentSupport = null;
    this.ridingGear = null;
    this.fsm.reset(SpiderState.GROUNDED);
    this.focusPounce.cancel();
    this.grappleSystem.detach();
    this._computeTargetQuat(this.surfaceNormal, this.forward, this.visualQuat);
    this._syncRigTransform(1);
    this.rig.triggerLandPulse(0.7);
    if (this.onCameraReset) {
      this.onCameraReset(this.pos, this.surfaceNormal, this.forward);
    }
    if (this.onRespawnVisual) {
      this.onRespawnVisual('none');
    }
  }

  _clampSafeVelocity(maxSpeed = MAX_SWING_AIR_SPEED) {
    clampSafeVelocity(this.vel, maxSpeed);
  }

  _orthogonalizeForward() {
    this.forward.addScaledVector(this.surfaceNormal, -this.forward.dot(this.surfaceNormal));
    if (this.forward.lengthSq() < 1e-5) {
      if (Math.abs(this.surfaceNormal.y) < 0.9) {
        this.forward.set(0, 1, 0).addScaledVector(this.surfaceNormal, -this.surfaceNormal.y);
      } else {
        this.forward.set(0, 0, -1).addScaledVector(this.surfaceNormal, this.surfaceNormal.z);
      }
    }
    this.forward.normalize();
  }

  _computeTargetQuat(surfaceNormal, forwardDir, outQuat) {
    _basisBack.copy(forwardDir).negate();
    if (_basisBack.lengthSq() < 1e-6) {
      _basisBack.set(0, 0, 1);
    } else {
      _basisBack.normalize();
    }
    _basisRight.crossVectors(surfaceNormal, _basisBack);
    if (_basisRight.lengthSq() < 1e-6) {
      _basisBack.set(
        Math.abs(surfaceNormal.x) < 0.9 ? 1 : 0,
        0,
        Math.abs(surfaceNormal.x) < 0.9 ? 0 : 1,
      );
      _basisRight.crossVectors(surfaceNormal, _basisBack);
    }
    _basisRight.normalize();
    _basisBack.crossVectors(_basisRight, surfaceNormal).normalize();
    _basisMat.makeBasis(_basisRight, surfaceNormal, _basisBack);
    outQuat.setFromRotationMatrix(_basisMat).normalize();
  }

  _syncRigTransform(blend) {
    this._computeTargetQuat(this.surfaceNormal, this.forward, _targetQuat);
    if (blend >= 0.999) {
      this.visualQuat.copy(_targetQuat);
    } else {
      this.visualQuat.slerp(_targetQuat, blend).normalize();
    }
    this.rig.root.position.copy(this.pos);
    this.rig.root.quaternion.copy(this.visualQuat);
  }
}
