import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import {
  CLOCK_FACE_POSITION,
  CLOCK_FACE_RADIUS,
  GRAVITY,
  MAX_BRIDGE_LENGTH,
  MAX_DRAGLINE_LENGTH,
  MAX_POUNCE_RANGE,
  MAX_RAPPEL_LENGTH,
  MIN_BRIDGE_LENGTH,
  MIN_POUNCE_RANGE,
  MIN_RAPPEL_LENGTH,
  MOVING_SURFACE_JUMP_INHERIT,
  MOVING_SURFACE_MAX_INHERIT_SPEED,
  POUNCE_COOLDOWN,
  POUNCE_MAX_DURATION,
  POUNCE_MIN_DURATION,
  RAPPEL_REEL_SPEED,
  RAPPEL_SWAY_ACCEL,
  RAPPEL_SWAY_DAMPING,
  SPAWN_POSITION,
  SPRINT_MULTIPLIER,
  STRAND_JUMP_IMPULSE,
} from '../config/constants.js';
const _msInv = new Matrix4();
const _msDelta = new Matrix4();
const _msQuat = new Quaternion();
const _msOldPos = new Vector3();
const _msPos = new Vector3();
const _msScale = new Vector3();
const CONST_2 = 4.6;
const CONST_3 = 5.1;
const CONST_4 = 8.5;
const CONST_5 = 0.13;
const MAX_SWING_AIR_SPEED = 24;
const MAX_PHYSICS_DT = 0.05;
const IMPACT_ROLL_DURATION = 0.3;
const SWING_RELEASE_COOLDOWN = 0.07;
const SWING_RELEASE_LIFT = 3.6;
const SWING_GROUND_CLEARANCE = 1.3;
const SWING_INPUT_BUFFER = 0.25;
const _vec18 = new Vector3(0, 1, 0);
const _vec19 = new Vector3(0, 0, -1);
const _vec20 = new Vector3();
const _vec21 = new Vector3();
const _vec22 = new Vector3();
const _vec23 = new Vector3();
const _vec24 = new Vector3();
const _vec25 = new Vector3();
const _vec26 = new Vector3();
const _vec27 = new Vector3();
const _vec28 = new Vector3();
const _vec29 = new Vector3();
const _vec30 = new Vector3();
const _vec31 = new Vector3();
const _vec32 = new Vector3();
const _vec33 = new Vector3();
const _vec34 = new Vector3();
const _vec35 = new Vector3();
const _vec36 = new Vector3();
const _quat1 = new Quaternion();
const _quat2 = new Quaternion();
const _vec37 = new Vector3();
const _vec38 = new Vector3();
const _mat1 = new Matrix4();
export class SpiderController {
  constructor(t, e, n, i, r) {
    this.rig = t;
    this.collisionWorld = e;
    this.focusPounce = n;
    this.silkSystem = i;
    this.grappleSystem = r;
    this.pos = SPAWN_POSITION.clone();
    this.vel = new Vector3();
    this.surfaceNormal = _vec18.clone();
    this.forward = _vec19.clone();
    this.visualQuat = new Quaternion();
    this.grounded = true;
    this.currentSupport = null;
    this.ridingGear = null;
    this.lastCheckpoint = SPAWN_POSITION.clone();
    this.lastCheckpointForward = _vec19.clone();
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
    this.onPendulumImpact = null;
    this.onTowerCompleted = null;
    this.towerCompleted = false;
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
    this._pounceEndNormal = new Vector3(0, 1, 0);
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
    this.draglineNormal = new Vector3(0, 1, 0);
    this._rappelAnchor = new Vector3();
    this._rappelStartPos = new Vector3();
    this._rappelStartNormal = new Vector3(0, 1, 0);
    this._rappelFwd = new Vector3(0, 0, -1);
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
  setVisualOpacity(alpha) {
    const a = Math.max(0.14, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
    if (Math.abs(a - this._lastVisualOpacity) < 0.015 && (a < 0.995 || this._lastVisualOpacity >= 0.995)) {
      return;
    }
    this._lastVisualOpacity = a;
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
    const isTrans = a < 0.995;
    for (let i = 0; i < this._visualMats.length; i++) {
      const mat = this._visualMats[i];
      if (mat.transparent !== isTrans) {
        mat.transparent = isTrans;
        mat.depthWrite = !isTrans;
        mat.needsUpdate = true;
      }
      mat.opacity = a;
    }
  }
  get yaw() {
    return Math.atan2(-this.forward.x, -this.forward.z);
  }
  set yaw(t) {
    this.forward.set(-Math.sin(t), 0, -Math.cos(t));
    this._orthogonalizeForward();
  }
  get isSwinging() {
    return this.grappleSystem.isSwinging || this.grappleSystem.isZipping;
  }
  reset() {
    this.pos.copy(SPAWN_POSITION);
    this.vel.set(0, 0, 0);
    this.surfaceNormal.copy(_vec18);
    this.forward.copy(_vec19);
    this.grounded = true;
    this.currentSupport = null;
    this.ridingGear = null;
    this.lastCheckpoint.copy(SPAWN_POSITION);
    this.lastCheckpointForward.copy(_vec19);
    this.activeCheckpointId = null;
    this.goalReached = false;
    this.towerCompleted = false;
    this.collisionWorld.setTowerUnlocked(false);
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
    this._syncSilkButtonLabel();
    this.setVisualOpacity(1);
    this._hidePounceVisuals();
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
    if (this.goalReached || this.respawnPhase !== 'none') {
      return false;
    }
    if (this.isRappelling) {
      this._kickOffRappel();
      return true;
    }
    if (this.grappleSystem.isSwinging || this.grappleSystem.isZipping) {
      this._releaseGrapple(true);
      if (this.onPounceLaunch) {
        this.onPounceLaunch();
      }
      return true;
    }
    if (this.grounded || this.coyoteTimer > 0) {
      const n = this.surfaceNormal;
      if (this.isTethered && n.y < -0.35) {
        this._enterRappelFromDragline();
        return true;
      }
      if (this.currentSupport?.type === 'silk' && this.currentSupport.ref) {
        const midWeight = this.grappleSystem.getStrandNormalAndMidpoint(
          this.currentSupport.ref,
          this.pos,
          _vec27,
        );
        const boost = STRAND_JUMP_IMPULSE * (0.75 + 0.35 * midWeight);
        this.vel.copy(_vec27).multiplyScalar(boost);
        if (_vec25.lengthSq() > 0.01) {
          this.vel.x += _vec25.x * 3.5;
          this.vel.z += _vec25.z * 3.5;
        }
        this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
        this.grappleSystem.triggerStrandTwang(this.currentSupport.ref, 1);
        this.pos.addScaledVector(_vec27, 0.22);
        this.grounded = false;
        this.coyoteTimer = 0;
        this.airborneTime = 0.08;
        this.currentSupport = null;
        this.ridingGear = null;
        this.surfaceNormal.copy(_vec18);
        this._orthogonalizeForward();
        if (this.onPounceLaunch) this.onPounceLaunch();
        return true;
      }
      const moveLen = _vec25.lengthSq() > 0.01 ? 1 : 0;
      const horizSpeed = moveLen ? Math.max(6.8, this.groundSpeed + 1.2) : 2.2;
      const dirX = moveLen ? _vec25.x : this.forward.x;
      const dirZ = moveLen ? _vec25.z : this.forward.z;

      // Combine surface normal push (for crisp wall-jumps) with upward lift & forward momentum
      const jumpY = n.y < -0.25 ? Math.min(-2.0, n.y * 5.2 - 1.2) : Math.max(7.6, n.y * 8.4 + 2.2);
      this.vel.set(
        n.x * 5.2 + dirX * horizSpeed,
        jumpY,
        n.z * 5.2 + dirZ * horizSpeed,
      );
      if (this._movingSurfaceVel.lengthSq() > 1e-4) {
        this.vel.addScaledVector(this._movingSurfaceVel, MOVING_SURFACE_JUMP_INHERIT);
        this._movingSurfaceVel.set(0, 0, 0);
      }
      this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
      this.pos.addScaledVector(n, 0.16);
      this.grounded = false;
      this.impactRollTimer = 0;
      this.impactRollVel.set(0, 0, 0);
      this.coyoteTimer = 0;
      this.airborneTime = 0;
      this.currentSupport = null;
      this.ridingGear = null;
      this.surfaceNormal.copy(_vec18);
      const h = Math.hypot(this.vel.x, this.vel.z);
      if (h > 0.25) {
        this.forward.set(this.vel.x / h, 0, this.vel.z / h);
      }
      this._orthogonalizeForward();
      if (this.onPounceLaunch) {
        this.onPounceLaunch();
      }
      return true;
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
  _ensurePounceVisuals() {
    if (this._pounceLine || !this.grappleSystem?.scene) return;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this._pounceArcPts, 3));
    this._pounceLineMat = new LineBasicMaterial({ color: 0x2ee59d, transparent: true, opacity: 0.9 });
    this._pounceLine = new Line(geo, this._pounceLineMat);
    this._pounceLine.visible = false;
    this._pounceLine.frustumCulled = false;
    const ringGeo = new RingGeometry(0.26, 0.36, 24);
    this._pounceRingMat = new MeshBasicMaterial({
      color: 0xf2dc9b,
      side: DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    this._pounceRing = new Mesh(ringGeo, this._pounceRingMat);
    this._pounceRing.visible = false;
    this.grappleSystem.scene.add(this._pounceLine, this._pounceRing);
  }
  _hidePounceVisuals() {
    if (this._pounceLine) this._pounceLine.visible = false;
    if (this._pounceRing) this._pounceRing.visible = false;
  }
  beginTargetedPounce() {
    if (
      !this.grounded ||
      this.goalReached ||
      this.respawnPhase !== 'none' ||
      this.pounceCooldown > 0 ||
      this.isSwinging
    ) {
      return false;
    }
    this._ensurePounceVisuals();
    this.pounceState = 'aim';
    this.pounceTarget = null;
    return true;
  }
  releaseTargetedPounce() {
    if (this.pounceState !== 'aim') return false;
    this._hidePounceVisuals();
    if (this.pounceTarget && this.pounceTarget.valid) {
      this._pounceStart.copy(this.pos);
      this._pounceEnd.copy(this.pounceTarget.endPos);
      this._pounceEndNormal.copy(this.pounceTarget.normal).normalize();
      this._pounceArcHeight = this.pounceTarget.arcHeight;
      this._pounceDuration = this.pounceTarget.duration;
      this._pounceElapsed = 0;
      this.pounceState = 'flight';
      this.grounded = false;
      this.coyoteTimer = 0;
      this.airborneTime = 0;
      this.currentSupport = null;
      this.ridingGear = null;
      this.surfaceNormal.copy(_vec18);
      if (this.rig.bodyGroup) {
        this.rig.bodyGroup.position.y = 0;
        this.rig.bodyGroup.scale.set(1, 1, 1);
      }
      return true;
    }
    this.pounceState = 'none';
    this.pounceTarget = null;
    if (this.rig.bodyGroup) {
      this.rig.bodyGroup.position.y = 0;
      this.rig.bodyGroup.scale.set(1, 1, 1);
    }
    return false;
  }
  cancelTargetedPounce() {
    if (this.pounceState === 'aim') {
      this.pounceState = 'none';
      this.pounceTarget = null;
      this._hidePounceVisuals();
      if (this.rig.bodyGroup) {
        this.rig.bodyGroup.position.y = 0;
        this.rig.bodyGroup.scale.set(1, 1, 1);
      }
    }
  }
  triggerSilk(camera = null) {
    return this.onAnchorQuickTap(camera);
  }
  onAnchorQuickTap(camera = null) {
    if (this.goalReached || this.respawnPhase !== 'none') return false;
    if (this.isRappelling) {
      this._exitRappelToFall();
      return true;
    }
    const feetPos = _vec26.copy(this.pos);
    const groundMesh = this.currentSupport?.ref?.mesh || null;
    if (this.isTethered && this.grounded) {
      if (
        (groundMesh && groundMesh.userData?.isMovingSurface) ||
        (this.draglineAnchorMesh && this.draglineAnchorMesh.userData?.isMovingSurface)
      ) {
        return false;
      }
      const dist = this.draglineAnchor.distanceTo(feetPos);
      if (dist >= MIN_BRIDGE_LENGTH && dist <= MAX_BRIDGE_LENGTH) {
        this.grappleSystem.createStrand(this.draglineAnchor, feetPos);
        this.silkWovenCount += 1;
        if (this.onSilkWeave) this.onSilkWeave();
      }
      this.isTethered = false;
      this.draglineAnchorMesh = null;
      this._syncSilkButtonLabel();
      return true;
    }
    if (!this.isTethered && this.grounded && this.pullTarget && this.puzzleSystem) {
      this.rig.getSpinneretWorldPos(_vec32);
      this.puzzleSystem.triggerPull(this.pullTarget, _vec32);
      if (this.onSilkWeave) this.onSilkWeave();
      return true;
    }
    if (!this.isTethered && this.grounded) {
      this.draglineAnchor.copy(feetPos);
      this.draglineNormal.copy(this.surfaceNormal).normalize();
      if (groundMesh && groundMesh.userData?.isMovingSurface) {
        this.draglineAnchorMesh = groundMesh;
        this.draglineLocalPos.copy(feetPos);
        groundMesh.worldToLocal(this.draglineLocalPos);
      } else {
        this.draglineAnchorMesh = null;
      }
      this.isTethered = true;
      this._syncSilkButtonLabel();
      if (this.onSilkWeave) this.onSilkWeave();
      return true;
    }
    if (!this.isTethered && !this.grounded && camera) {
      const hit = this.grappleSystem.findBestGrappleTarget(
        this.pos,
        camera,
        null,
        MIN_BRIDGE_LENGTH,
        MAX_DRAGLINE_LENGTH,
      );
      if (hit && hit.pos.y > this.pos.y + 0.4) {
        this.draglineAnchor.copy(hit.pos);
        this.draglineNormal.copy(hit.normal || _vec18).normalize();
        if (hit.mesh && hit.mesh.userData?.isMovingSurface) {
          this.draglineAnchorMesh = hit.mesh;
          this.draglineLocalPos.copy(hit.pos);
          hit.mesh.worldToLocal(this.draglineLocalPos);
        } else {
          this.draglineAnchorMesh = null;
        }
        this.isTethered = true;
        this._enterRappelFromDragline();
        return true;
      }
    }
    return false;
  }
  beginAnchorAim() {
    if (!this.grounded || this.isTethered || this.isRappelling || this.goalReached || this.respawnPhase !== 'none') {
      return false;
    }
    this.isAnchorAiming = true;
    return true;
  }
  releaseAnchorAim() {
    if (!this.isAnchorAiming) return false;
    this.isAnchorAiming = false;
    const valid = this.grappleSystem._anchorPreviewValid;
    const endPos = this.grappleSystem._anchorPreviewEnd;
    const endNormal = this.grappleSystem._anchorPreviewNormal;
    const endMesh = this.grappleSystem._anchorPreviewMesh;
    this.grappleSystem.hideAnchorPreview();
    if (valid && endPos && this.pos.distanceTo(endPos) <= MAX_DRAGLINE_LENGTH) {
      this.draglineAnchor.copy(endPos);
      this.draglineNormal.copy(endNormal || _vec18).normalize();
      if (endMesh && endMesh.userData?.isMovingSurface) {
        this.draglineAnchorMesh = endMesh;
        this.draglineLocalPos.copy(endPos);
        endMesh.worldToLocal(this.draglineLocalPos);
      } else {
        this.draglineAnchorMesh = null;
      }
      this.isTethered = true;
      this._syncSilkButtonLabel();
      if (this.onSilkWeave) this.onSilkWeave();
      return true;
    }
    return false;
  }
  cancelAnchorAim() {
    if (!this.isAnchorAiming) return;
    this.isAnchorAiming = false;
    this.grappleSystem.hideAnchorPreview();
  }
  cutDragline() {
    this.isTethered = false;
    if (this.isRappelling) {
      this._exitRappelToFall();
    } else {
      this.grappleSystem.detach();
      this._syncSilkButtonLabel();
    }
  }
  _computeDraglineSwingViable(followCam = null) {
    if (this.grounded || (!this.isTethered && !this.isRappelling)) {
      return null;
    }
    const anchor = this.isRappelling ? this._rappelAnchor : this.draglineAnchor;
    const dist = this.pos.distanceTo(anchor);
    if (dist < 0.4 || dist > MAX_DRAGLINE_LENGTH) {
      return null;
    }
    if (!this.isRappelling) {
      _vec34.set(0, -1, 0);
      const downHit = this.collisionWorld.raycastSurface(this.pos, _vec34, 2.0, 0);
      const clearDrop = !downHit || downHit.distance >= 1.1;
      const floorY = downHit ? downHit.point.y : this.pos.y - 4.0;
      if (anchor.y < this.pos.y - 1.5 || (!clearDrop && anchor.y <= floorY + 1.5)) {
        return null;
      }
    }
    return anchor;
  }
  beginSwing() {
    if (this.goalReached || this.respawnPhase !== 'none' || this.swingReleaseCooldown > 0) {
      return false;
    }
    if (this.grappleSystem.isSwinging) {
      return true;
    }
    const wasRappelling = this.isRappelling;
    const viableAnchor = this._computeDraglineSwingViable();
    let promotedDragline = false;
    let anchor = null;

    if (viableAnchor) {
      if (wasRappelling) {
        this.vel.copy(this._rappelSwayVel);
      }
      const promotedMesh = this.draglineAnchorMesh;
      this.isRappelling = false;
      this.isTethered = false;
      this.draglineAnchorMesh = null;
      this._syncSilkButtonLabel();
      anchor = this.grappleSystem.attachDirectSwing(
        this.pos,
        viableAnchor,
        this.draglineNormal,
        true,
        promotedMesh,
      );
      promotedDragline = !!anchor;
    } else {
      if (this.isRappelling || this.isTethered) {
        if (wasRappelling) this.vel.copy(this._rappelSwayVel);
        this.isRappelling = false;
        this.isTethered = false;
        this.grappleSystem.detach();
        this._syncSilkButtonLabel();
      }
      anchor = this.grappleSystem.attachSwing(this.pos);
    }

    if (!anchor) {
      if (!this.grounded) {
        this.swingInputBuffer = SWING_INPUT_BUFFER;
      }
      return false;
    }
    this.swingInputBuffer = 0;
    this.focusPounce.cancel();
    if (this.pounceState === 'aim') {
      this.cancelTargetedPounce();
    } else if (this.pounceState === 'flight') {
      this.pounceState = 'none';
      this._hidePounceVisuals();
      this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
    }
    const wasGrounded = this.grounded;
    const launchNormal = _vec26.copy(this.surfaceNormal);
    this.grounded = false;
    this.impactRollTimer = 0;
    this.impactRollVel.set(0, 0, 0);
    this.coyoteTimer = 0;
    this.airborneTime = 0;
    this.postGrappleAirDampTimer = 0;
    this.hangtimeSlowTimer = 0;
    this.hangtimeTimeScale = 1;
    this.currentSupport = null;
    this.ridingGear = null;
    this.surfaceNormal.copy(_vec18);
    this._orthogonalizeForward();

    if (promotedDragline) {
      const horiz = Math.hypot(this.vel.x, this.vel.z);
      if (wasRappelling || horiz < 4.5) {
        const hasStick = _vec25.lengthSq() > 0.02;
        const dirX = hasStick ? _vec25.x : this.forward.x;
        const dirZ = hasStick ? _vec25.z : this.forward.z;
        const kick = Math.max(4.5, horiz);
        this.vel.x = dirX * kick;
        this.vel.z = dirZ * kick;
      }
    } else if (wasGrounded) {
      const toX = anchor.x - this.pos.x;
      const toZ = anchor.z - this.pos.z;
      const toH = Math.hypot(toX, toZ);
      const dirX = toH > 0.4 ? toX / toH : this.forward.x;
      const dirZ = toH > 0.4 ? toZ / toH : this.forward.z;
      this.pos.addScaledVector(launchNormal, 0.25);
      if (launchNormal.y < -0.25) {
        this.vel.set(
          dirX * 6.8 + launchNormal.x * 1.8,
          Math.min(this.vel.y, -1.2),
          dirZ * 6.8 + launchNormal.z * 1.8,
        );
      } else {
        this.pos.y += 0.35;
        this.vel.set(
          dirX * 7.2 + launchNormal.x * 1.8,
          Math.max(this.vel.y, 3.8),
          dirZ * 7.2 + launchNormal.z * 1.8,
        );
      }
      this.grappleSystem.ropeLength = Math.max(2.2, Math.min(22, this.pos.distanceTo(anchor)));
    } else {
      // Mid-air chain: convert downward dive speed smoothly into forward swing speed (zero stall)
      const horiz = Math.hypot(this.vel.x, this.vel.z);
      const diveBonus = this.vel.y < -1.5 ? Math.min(6.5, -this.vel.y * 0.55) : 0;
      const toX = anchor.x - this.pos.x;
      const toZ = anchor.z - this.pos.z;
      const toH = Math.hypot(toX, toZ);
      const dirX = horiz > 1.2 ? this.vel.x / horiz : toH > 0.4 ? toX / toH : this.forward.x;
      const dirZ = horiz > 1.2 ? this.vel.z / horiz : toH > 0.4 ? toZ / toH : this.forward.z;
      const targetHoriz = Math.min(18.5, Math.max(horiz + diveBonus, 7.5));
      this.vel.x = dirX * targetHoriz;
      this.vel.z = dirZ * targetHoriz;
      if (this.vel.y < -4.0) {
        this.vel.y *= 0.45;
      }
    }
    // Guarantee the swing arc clears the floor below by tightening the reel target when needed
    const belowNow = this.collisionWorld.sampleSurfaceBelow(
      this.pos.x,
      this.pos.y + 0.5,
      this.pos.z,
      CONST_5,
    );
    if (belowNow) {
      const safeArcMaxLen = Math.max(2.2, anchor.y - (belowNow.y + SWING_GROUND_CLEARANCE + 0.15));
      if (anchor.y > belowNow.y + SWING_GROUND_CLEARANCE + 0.25 && this.grappleSystem.ropeLength > safeArcMaxLen) {
        this.grappleSystem.reelStartLen = this.grappleSystem.ropeLength;
        this.grappleSystem.reelTargetLen = Math.min(
          this.grappleSystem.reelTargetLen || safeArcMaxLen,
          safeArcMaxLen,
        );
        this.grappleSystem.reelDuration = 0.22;
        this.grappleSystem.reelElapsed = 0;
      }
    }
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
    if (this.onSwingLaunch) {
      this.onSwingLaunch();
    }
    return true;
  }
  endSwing() {
    this.swingInputBuffer = 0;
    if (this.grappleSystem.isSwinging) {
      this._releaseGrapple(false);
      return true;
    }
    return false;
  }
  triggerWebZip() {
    // Grounded-only Web-Zip so mid-air swing chaining never accidentally zips into a wall
    if (!this.grounded || this.goalReached || this.respawnPhase !== 'none') {
      return false;
    }
    const anchor = this.grappleSystem.attachZip(this.pos);
    if (!anchor) {
      return false;
    }
    this.focusPounce.cancel();
    if (this.grounded) {
      this.pos.addScaledVector(this.surfaceNormal, 0.16);
    }
    this.grounded = false;
    this.impactRollTimer = 0;
    this.impactRollVel.set(0, 0, 0);
    this.coyoteTimer = 0;
    this.airborneTime = 0;
    this.postGrappleAirDampTimer = 0;
    this.currentSupport = null;
    this.ridingGear = null;
    this.surfaceNormal.copy(_vec18);
    this._orthogonalizeForward();
    if (this.onSwingLaunch) {
      this.onSwingLaunch();
    }
    return true;
  }
  triggerSwing() {
    if (this.grappleSystem.isSwinging) {
      this._releaseGrapple(true);
      return true;
    }
    return this.beginSwing();
  }
  _releaseGrapple(boost = false) {
    this.grappleSystem.detach();
    this.swingReleaseCooldown = SWING_RELEASE_COOLDOWN;
    this.hangtimeSlowTimer = 0.6;
    this.hangtimeTimeScale = 0.55;
    const horiz = Math.hypot(this.vel.x, this.vel.z);
    const dirX = horiz > 0.5 ? this.vel.x / horiz : this.forward.x;
    const dirZ = horiz > 0.5 ? this.vel.z / horiz : this.forward.z;
    if (boost) {
      const targetSpeed = Math.min(16.5, Math.max(8.5, horiz * 1.18 + 2.5));
      this.vel.x = dirX * targetSpeed;
      this.vel.z = dirZ * targetSpeed;
      this.vel.y = Math.max(this.vel.y + 4.8, 7.6);
    } else {
      // Forgiving Spider-Man release arc: always launches smoothly forward & upward for rhythmic chaining
      const targetSpeed = Math.min(16.5, Math.max(horiz * 1.06, 8.8));
      this.vel.x = dirX * targetSpeed;
      this.vel.z = dirZ * targetSpeed;
      this.vel.y = Math.max(this.vel.y + SWING_RELEASE_LIFT, 6.2);
    }
    this.airborneTime = 0.08;
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
  }
  update(t, e, n, i) {
    if (this.respawnPhase !== 'none') {
      this._stepRespawnTransition(t);
      return;
    }
    if (this.edgeWrapCooldown > 0) {
      this.edgeWrapCooldown = Math.max(0, this.edgeWrapCooldown - t);
    }
    if (this.grounded && this.ridingGear) {
      const o = this.ridingGear;
      const c = o.angularVelocity * e;
      const l = this.pos.x - o.cx;
      const h = this.pos.z - o.cz;
      const u = Math.cos(c);
      const d = Math.sin(c);
      this.pos.x = o.cx + l * u + h * d;
      this.pos.z = o.cz - l * d + h * u;
      const f = this.forward.x;
      const g = this.forward.z;
      this.forward.x = f * u + g * d;
      this.forward.z = -f * d + g * u;
      this.forward.normalize();
    }
    this.focusPounce.update(
      t,
      this,
      n.moveX,
      n.moveZ,
      i,
      this.grounded && !this.grappleSystem.isSwinging && !this.goalReached,
    );
    const r = Math.min(1, Math.hypot(n.moveX, n.moveZ));
    if (r > 0.08 && !this.goalReached) {
      i.getBasisVectors(_vec20, _vec21, _vec22);
      const o = this.grounded ? this.surfaceNormal : _vec18;
      const c = Math.max(-1, Math.min(1, _vec21.dot(o)));
      if (c > 0.9995) {
        _vec23.copy(_vec22);
        _vec24.copy(_vec20);
      } else if (c < -0.35) {
        _vec23.copy(_vec22).addScaledVector(o, -_vec22.dot(o));
        if (_vec23.lengthSq() < 1e-4) {
          _vec23.copy(this.forward).addScaledVector(o, -this.forward.dot(o));
        }
        if (_vec23.lengthSq() < 1e-4) {
          _vec23.set(0, 0, -1).addScaledVector(o, o.z);
        }
        _vec23.normalize();
        _vec24.copy(_vec20).addScaledVector(o, -_vec20.dot(o));
        if (_vec24.lengthSq() < 1e-4) {
          _vec24.crossVectors(o, _vec23);
        }
        _vec24.normalize();
      } else {
        _quat1.setFromUnitVectors(_vec21, o);
        _vec23.copy(_vec22).applyQuaternion(_quat1).normalize();
        _vec24.copy(_vec20).applyQuaternion(_quat1).normalize();
      }
      _vec25.copy(_vec24).multiplyScalar(n.moveX).addScaledVector(_vec23, -n.moveZ);
      if (_vec25.lengthSq() > 1e-5) {
        _vec25.normalize();
      } else {
        _vec25.set(0, 0, 0);
      }
    } else {
      _vec25.set(0, 0, 0);
    }
    if (this.swingReleaseCooldown > 0) {
      this.swingReleaseCooldown = Math.max(0, this.swingReleaseCooldown - t);
    }
    if (this.swingInputBuffer > 0) {
      this.swingInputBuffer = Math.max(0, this.swingInputBuffer - t);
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
      this.hangtimeSlowTimer = Math.max(0, this.hangtimeSlowTimer - Math.min(t, MAX_PHYSICS_DT));
      if (this.hangtimeSlowTimer > 0.15) {
        this.hangtimeTimeScale = 0.55;
      } else if (this.hangtimeSlowTimer > 0) {
        this.hangtimeTimeScale = 0.55 + 0.45 * (1 - this.hangtimeSlowTimer / 0.15);
      } else {
        this.hangtimeTimeScale = 1;
      }
    }
    const wantsSprint =
      !!(n && n.sprint) &&
      (this.grounded || this._sprintBlend > 0.15) &&
      !(this.grappleSystem.isSwinging || this.grappleSystem.isZipping) &&
      r > 0.08 &&
      !this.focusPounce.isActive &&
      this.impactRollTimer <= 0;
    const sprintTarget = wantsSprint ? 1 : 0;
    const sprintRate = 1 / 0.15;
    this._sprintBlend +=
      Math.sign(sprintTarget - this._sprintBlend) *
      Math.min(Math.abs(sprintTarget - this._sprintBlend), sprintRate * t);
    this.isSprinting = wantsSprint && this._sprintBlend > 0.15;
    if (this.grounded) {
      this.coyoteTimer = 0.14;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - t);
    }
    if (this.pounceCooldown > 0) {
      this.pounceCooldown = Math.max(0, this.pounceCooldown - t);
    }
    // Zero-slip 360-degree moving-surface carry-along (prevMatrixWorld -> matrixWorld)
    const groundMesh = this.grounded ? this.currentSupport?.ref?.mesh : null;
    if (groundMesh && groundMesh.userData?.isMovingSurface && groundMesh.userData.prevMatrixWorld) {
      _msInv.copy(groundMesh.userData.prevMatrixWorld).invert();
      _msDelta.multiplyMatrices(groundMesh.matrixWorld, _msInv);
      _msOldPos.copy(this.pos);
      this.pos.applyMatrix4(_msDelta);
      const invDt = 1 / Math.max(e, 0.001);
      this._movingSurfaceVel.subVectors(this.pos, _msOldPos).multiplyScalar(invDt);
      const msSpd = this._movingSurfaceVel.length();
      if (!Number.isFinite(msSpd)) {
        this._movingSurfaceVel.set(0, 0, 0);
      } else if (msSpd > MOVING_SURFACE_MAX_INHERIT_SPEED) {
        this._movingSurfaceVel.multiplyScalar(MOVING_SURFACE_MAX_INHERIT_SPEED / msSpd);
      }
      _msDelta.decompose(_msPos, _msQuat, _msScale);
      this.surfaceNormal.applyQuaternion(_msQuat).normalize();
      this.forward.applyQuaternion(_msQuat);
      this._orthogonalizeForward();
    } else if (this.grounded) {
      this._movingSurfaceVel.set(0, 0, 0);
    }
    // Track live draglineAnchor / rappel anchor on moving surfaces
    if ((this.isTethered || this.isRappelling) && this.draglineAnchorMesh?.userData?.isMovingSurface) {
      this.draglineAnchor.copy(this.draglineLocalPos).applyMatrix4(this.draglineAnchorMesh.matrixWorld);
      if (this.isRappelling) {
        this._rappelAnchor.copy(this.draglineAnchor);
      }
    }
    if (this.isRappelling) {
      this._stepRappel(e, n, i);
    } else if (this.grappleSystem.isZipping && this.grappleSystem.activeAnchor) {
      this._stepWebZip(e);
    } else if (this.grappleSystem.isSwinging && this.grappleSystem.activeAnchor) {
      this._stepGrappleSwing(e, r);
    } else if (this.pounceState === 'flight') {
      this._stepTargetedPounceFlight(e);
    } else if (this.pounceState === 'aim' && this.grounded) {
      this._stepTargetedPounceAim(t, i.camera);
    } else if (this.impactRollTimer > 0 && this.grounded) {
      this._stepImpactRoll(e, r);
    } else if (this.focusPounce.isActive && this.grounded) {
      this._stepFocusAim(t);
    } else if (this.grounded) {
      this._stepGrounded(e, r);
    } else {
      this._stepAirborne(e, r);
    }
    if (this.isAnchorAiming) {
      const feetPos = _vec26.copy(this.pos).addScaledVector(this.surfaceNormal, -CONST_5);
      this.grappleSystem.updateAnchorPreview(feetPos, i.camera, this.surfaceNormal);
    }
    const strandBounce =
      !this.grounded && !this.isSwinging && !this.isRappelling && this.pounceState !== 'flight'
        ? this.grappleSystem.checkBounceStrands(this.pos, this.vel, CONST_5, e)
        : this.grappleSystem.checkBounceStrands(this.pos, null, CONST_5, e);
    if (strandBounce) {
      this.grounded = false;
      this.impactRollTimer = 0;
      this.impactRollVel.set(0, 0, 0);
      this.coyoteTimer = 0;
      this.airborneTime = 0.08;
      this.currentSupport = null;
      this.ridingGear = null;
      this.surfaceNormal.copy(_vec18);
      this.pos.addScaledVector(strandBounce.normal, 0.18);
      this.vel.copy(strandBounce.launchVel);
      this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
      const bh = Math.hypot(this.vel.x, this.vel.z);
      if (bh > 0.35) {
        this.forward.set(this.vel.x / bh, 0, this.vel.z / bh);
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
        _vec34.set(0, -1, 0);
        const airCheck = this.collisionWorld.raycastSurface(this.pos, _vec34, 1.25, 0);
        if (!airCheck || airCheck.distance >= 1.1) {
          this._enterRappelFromDragline();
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
      this.pullTarget = this.puzzleSystem.findPullTarget(this.pos, i.camera);
    } else {
      this.pullTarget = null;
    }
    this._syncSilkButtonLabel();
    this._checkDiegeticCheckpoints();
    if (!this.goalReached) {
      _vec36.copy(this.pos).addScaledVector(this.surfaceNormal, 0.14);
      const o = this.collisionWorld.checkPendulumHit(_vec36, 0.24);
      if (o) {
        this._triggerPendulumImpact(o.knockDir);
        return;
      }
    }
    if (this.pos.y < this.collisionWorld.shaftBounds.abyssY) {
      this._triggerFallRespawn();
      return;
    }
    if (!this.isRappelling && !this.isAnchorAiming) {
      this.grappleSystem.updateAvailability(
        t,
        this.pos,
        i.camera,
        this.swingReleaseCooldown > 0,
        this.surfaceNormal,
        this.grounded,
      );
    }
    if (!this.grounded && (this.isRappelling || this.isTethered) && this._computeDraglineSwingViable(i)) {
      this.grappleSystem.isReady = true;
    } else if (this.isRappelling) {
      this.grappleSystem.isReady = false;
    }
    this._syncRigTransform(1 - Math.exp(-15 * t));
    if (this.rig.bodyGroup) {
      if (this.isRappelling) {
        // Align spider along vertical strand: head-down when descending/idle, head-up when climbing
        const targetPitch = this._rappelReelDir < -0.1 ? Math.PI * 0.5 : -Math.PI * 0.5;
        this.rig.bodyGroup.rotation.x += (targetPitch - this.rig.bodyGroup.rotation.x) * (1 - Math.exp(-12 * t));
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
        const k = 1 - Math.exp(-10 * t);
        this.rig.bodyGroup.rotation.x += (targetPitch - this.rig.bodyGroup.rotation.x) * k;
        this.rig.bodyGroup.rotation.z += (targetBank - this.rig.bodyGroup.rotation.z) * k;
        this.rig.bodyGroup.rotation.y = 0;
      } else {
        this.rig.bodyGroup.rotation.set(0, 0, 0);
      }
    }
    this.rig.update(t, {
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
      this.rig.getSpinneretWorldPos(_vec32);
      this.grappleSystem.updateRappelVisual(_vec32, this._rappelAnchor, this.draglineAnchor);
    } else if (this.isTethered) {
      this.rig.getSpinneretWorldPos(_vec32);
      this.grappleSystem.updateRappelVisual(_vec32, this.draglineAnchor);
    } else if (this.grappleSystem.isSwinging || this.grappleSystem.isZipping) {
      this.rig.getSpinneretWorldPos(_vec32);
      this.grappleSystem.updateTetherVisual(_vec32);
    } else {
      this.grappleSystem.updateTetherVisual(this.pos);
    }
    const a = this.grounded
      ? null
      : this.collisionWorld.sampleSurfaceBelow(this.pos.x, this.pos.y + 0.08, this.pos.z, CONST_5);
    this.rig.updateShadow(this.pos, a, this.grounded, this.surfaceNormal);
  }
  _syncSilkButtonLabel() {
    const mode = this.isRappelling
      ? 'CUT'
      : this.isTethered
        ? 'TIE'
        : this.grounded && this.pullTarget
          ? 'PULL'
          : 'ANCHOR';
    if (mode === this._lastSilkBtnMode) return;
    this._lastSilkBtnMode = mode;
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
  _enterRappelFromDragline() {
    this._rappelAnchor.copy(this.draglineAnchor);
    this._rappelStartPos.copy(this.draglineAnchor).addScaledVector(this.draglineNormal, CONST_5);
    this._rappelStartNormal.copy(this.draglineNormal).normalize();

    // Automatic ledge-lip wrap if anchor is set back on a roof/ledge (> 0.35m horizontally) & obstructed
    const horizDist = Math.hypot(
      this.pos.x - this.draglineAnchor.x,
      this.pos.z - this.draglineAnchor.z,
    );
    if (this.draglineNormal.y > 0.5 && horizDist > 0.35) {
      _vec33.subVectors(this.draglineAnchor, this.pos);
      const len = _vec33.length();
      if (len > 0.1) {
        _vec33.divideScalar(len);
        const losHit = this.collisionWorld.raycastSurface(this.pos, _vec33, len - 0.1, 0);
        if (losHit && losHit.distance < len - 0.15) {
          _vec34.set(
            this.draglineAnchor.x - this.pos.x,
            0,
            this.draglineAnchor.z - this.pos.z,
          );
          if (_vec34.lengthSq() > 1e-4) {
            _vec34.normalize();
            _vec35.set(this.pos.x, this.draglineAnchor.y - 0.08, this.pos.z);
            const edgeHit = this.collisionWorld.raycastSurface(_vec35, _vec34, horizDist + 0.5, 0);
            if (edgeHit) {
              const outN = edgeHit.normal || _vec34.clone().negate();
              this._rappelAnchor.set(
                edgeHit.point.x + outN.x * 0.22,
                this.draglineAnchor.y + 0.02,
                edgeHit.point.z + outN.z * 0.22,
              );
              this._rappelStartPos.copy(this._rappelAnchor).addScaledVector(_vec18, CONST_5);
            }
          }
        }
      }
    }

    if (this.grounded && this.draglineNormal.y < -0.35) {
      this.pos.y -= 0.25;
    }
    this._rappelLength = Math.max(
      MIN_RAPPEL_LENGTH,
      Math.min(MAX_RAPPEL_LENGTH, this.pos.distanceTo(this._rappelAnchor)),
    );
    this._rappelSwayVel.set(this.vel.x * 0.4, 0, this.vel.z * 0.4);
    this._rappelReelDir = 0;
    this.isRappelling = true;
    this.grounded = false;
    this.currentSupport = null;
    this.ridingGear = null;
    this.vel.set(0, 0, 0);
    this.surfaceNormal.copy(_vec18);
    this._syncSilkButtonLabel();
    return true;
  }
  _exitRappelToFall() {
    this.isRappelling = false;
    this.isTethered = false;
    this.vel.copy(this._rappelSwayVel);
    this.grappleSystem.detach();
    this._syncSilkButtonLabel();
  }
  _kickOffRappel() {
    this.isRappelling = false;
    this.isTethered = false;
    this.grappleSystem.detach();
    const hasStick = _vec25.lengthSq() > 0.02;
    const dirX = hasStick ? _vec25.x : this.forward.x;
    const dirZ = hasStick ? _vec25.z : this.forward.z;
    this.vel.set(dirX * 6.5 + this._rappelSwayVel.x * 0.6, 7.2, dirZ * 6.5 + this._rappelSwayVel.z * 0.6);
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
    this._syncSilkButtonLabel();
    if (this.onPounceLaunch) this.onPounceLaunch();
  }
  _stepRappel(dt, rawInput, followCam) {
    dt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
    const stickX = rawInput ? rawInput.moveX || 0 : 0;
    const stickY = rawInput ? rawInput.moveZ || 0 : 0;
    this._rappelReelDir = Math.abs(stickY) > 0.1 ? stickY : 0;

    // Check floor proximity before lowering
    _vec36.set(this.pos.x, this.pos.y + 0.35, this.pos.z);
    _vec34.set(0, -1, 0);
    const downHit = this.collisionWorld.raycastSurface(_vec36, _vec34, 0.35 + CONST_5 + 0.18, 0);
    const floorNear = !!(downHit && downHit.distance <= 0.35 + CONST_5 + 0.12);

    // Reel up (stickY < 0 / W) or down (stickY > 0 / S, blocked if floor is right below)
    if (Math.abs(stickY) > 0.1 && !(stickY > 0 && floorNear)) {
      this._rappelLength = Math.max(
        MIN_RAPPEL_LENGTH,
        Math.min(MAX_RAPPEL_LENGTH, this._rappelLength + stickY * RAPPEL_REEL_SPEED * dt),
      );
    }

    // Climb back to top exit
    if (this._rappelLength <= MIN_RAPPEL_LENGTH + 0.02 && stickY < -0.1) {
      this.isRappelling = false;
      this.isTethered = false;
      this.grappleSystem.detach();
      this.pos.copy(this._rappelStartPos);
      this.surfaceNormal.copy(this._rappelStartNormal);
      this._orthogonalizeForward();
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.airborneTime = 0;
      this._syncSilkButtonLabel();
      return;
    }

    _vec37.copy(this.pos);

    // Gentle damped horizontal pendulum sway
    if (followCam && Math.abs(stickX) > 0.08) {
      followCam.getBasisVectors(_vec33, _vec34, _vec35);
      _vec33.y = 0;
      if (_vec33.lengthSq() > 1e-4) {
        _vec33.normalize();
        this._rappelSwayVel.x += _vec33.x * stickX * RAPPEL_SWAY_ACCEL * dt;
        this._rappelSwayVel.z += _vec33.z * stickX * RAPPEL_SWAY_ACCEL * dt;
      }
    }
    this._rappelSwayVel.x += (this._rappelAnchor.x - this.pos.x) * 4.5 * dt;
    this._rappelSwayVel.z += (this._rappelAnchor.z - this.pos.z) * 4.5 * dt;
    const damp = Math.exp(-RAPPEL_SWAY_DAMPING * dt);
    this._rappelSwayVel.multiplyScalar(damp);

    this.pos.x += this._rappelSwayVel.x * dt;
    this.pos.z += this._rappelSwayVel.z * dt;
    const dx = this.pos.x - this._rappelAnchor.x;
    const dz = this.pos.z - this._rappelAnchor.z;
    const maxHoriz = Math.min(this._rappelLength * 0.65, 3.2);
    const hDist = Math.hypot(dx, dz);
    if (hDist > maxHoriz && hDist > 1e-4) {
      this.pos.x = this._rappelAnchor.x + (dx / hDist) * maxHoriz;
      this.pos.z = this._rappelAnchor.z + (dz / hDist) * maxHoriz;
    }
    const clampedH = Math.min(hDist, maxHoriz);
    const vertDrop = Math.sqrt(Math.max(0.04, this._rappelLength * this._rappelLength - clampedH * clampedH));
    this.pos.y = this._rappelAnchor.y - vertDrop;

    // Per-frame displacement & NaN safety guard (maxStep = 0.85m)
    if (!Number.isFinite(this.pos.x) || !Number.isFinite(this.pos.y) || !Number.isFinite(this.pos.z)) {
      this.pos.copy(_vec37);
      this._rappelSwayVel.set(0, 0, 0);
    } else {
      _vec33.subVectors(this.pos, _vec37);
      const stepLen = _vec33.length();
      if (stepLen > 0.85) {
        this.pos.copy(_vec37).addScaledVector(_vec33, 0.85 / stepLen);
      }
    }

    // Horizontal wall sweep + 4 cardinal short probes (CONST_5 + 0.12m) so spider never clips walls
    this.collisionWorld.resolveHorizontalCollisions(this.pos, 0.18, 0.26);
    const probeLen = CONST_5 + 0.12;
    for (let k = 0; k < 4; k++) {
      const px = k === 0 ? 1 : k === 1 ? -1 : 0;
      const pz = k === 2 ? 1 : k === 3 ? -1 : 0;
      _vec34.set(px, 0, pz);
      const wHit = this.collisionWorld.raycastSurface(this.pos, _vec34, probeLen, 0);
      if (wHit && wHit.distance < probeLen && wHit.normal && Math.abs(wHit.normal.y) < 0.7) {
        const push = probeLen - wHit.distance;
        this.pos.x += wHit.normal.x * push;
        this.pos.z += wHit.normal.z * push;
        this._rappelSwayVel.x *= 0.5;
        this._rappelSwayVel.z *= 0.5;
      }
    }

    // Hard floor sweep & clamp from prevPos (_vec37.y + 0.35) down to this.pos.y so floors are never tunneled
    const sweepTopY = Math.max(_vec37.y, this.pos.y) + 0.35;
    const sweepDist = Math.max(0.35 + CONST_5 + 0.12, sweepTopY - this.pos.y + CONST_5 + 0.1);
    _vec36.set(this.pos.x, sweepTopY, this.pos.z);
    _vec34.set(0, -1, 0);
    const postDown = this.collisionWorld.raycastSurface(_vec36, _vec34, sweepDist, 0);
    if (postDown && this.pos.y <= postDown.point.y + CONST_5 + 0.08) {
      this.isRappelling = false;
      if (this.pos.distanceTo(this.draglineAnchor) > MAX_DRAGLINE_LENGTH) {
        this.isTethered = false;
      }
      this.grappleSystem.detach();
      this.pos.y = postDown.point.y + CONST_5;
      this.surfaceNormal.copy(postDown.normal || _vec18).normalize();
      this._orthogonalizeForward();
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.airborneTime = 0;
      this.currentSupport = {
        type: postDown.type || 'box',
        y: this.pos.y,
        ref: postDown.ref || null,
        normal: this.surfaceNormal.clone(),
        surfaceMaterial: postDown.surfaceMaterial || 'stone',
      };
      this._syncSilkButtonLabel();
      this.rig.triggerLandPulse(0.6);
    }
  }
  _stepTargetedPounceAim(dt, camera) {
    this.groundSpeed = 0;
    if (this.rig.bodyGroup) {
      const k = 1 - Math.exp(-14 * dt);
      this.rig.bodyGroup.position.y += (-0.06 - this.rig.bodyGroup.position.y) * k;
      this.rig.bodyGroup.scale.x += (1.08 - this.rig.bodyGroup.scale.x) * k;
      this.rig.bodyGroup.scale.y += (0.76 - this.rig.bodyGroup.scale.y) * k;
      this.rig.bodyGroup.scale.z += (1.08 - this.rig.bodyGroup.scale.z) * k;
    }
    const cand = this.grappleSystem.findBestGrappleTarget(
      this.pos,
      camera,
      this.surfaceNormal,
      MIN_POUNCE_RANGE,
      MAX_POUNCE_RANGE,
    );
    let endPos = _vec33;
    let valid = false;
    let arcHeight = 1.2;
    let duration = POUNCE_MIN_DURATION;
    if (cand) {
      endPos.copy(cand.pos).addScaledVector(cand.normal, CONST_5);
      const dist = this.pos.distanceTo(endPos);
      const tNorm = Math.max(0, Math.min(1, (dist - MIN_POUNCE_RANGE) / (MAX_POUNCE_RANGE - MIN_POUNCE_RANGE)));
      arcHeight = Math.max(0.55, Math.min(2.6, dist * 0.22));
      duration = POUNCE_MIN_DURATION + (POUNCE_MAX_DURATION - POUNCE_MIN_DURATION) * tNorm;
      // Lightweight 3-point mid-arc obstruction check (u = 0.25, 0.5, 0.75)
      valid = true;
      _vec34.copy(this.pos);
      for (let s = 1; s <= 3; s++) {
        const u = s * 0.25;
        _vec35.lerpVectors(this.pos, endPos, u);
        _vec35.y += 4 * arcHeight * u * (1 - u);
        _vec37.subVectors(_vec35, _vec34);
        const segLen = _vec37.length();
        if (segLen > 0.05) {
          _vec37.divideScalar(segLen);
          const hit = this.collisionWorld.raycastSurface(_vec34, _vec37, segLen - 0.08, 0);
          if (hit && hit.distance < segLen - 0.12) {
            valid = false;
            break;
          }
        }
        _vec34.copy(_vec35);
      }
      this.pounceTarget = {
        pos: cand.pos.clone(),
        endPos: endPos.clone(),
        normal: cand.normal.clone(),
        valid,
        arcHeight,
        duration,
      };
    } else {
      camera.getWorldDirection(_vec37).normalize();
      endPos.copy(this.pos).addScaledVector(_vec37, 5.5);
      this.pounceTarget = null;
    }
    if (this._pounceLine) {
      const posAttr = this._pounceLine.geometry.getAttribute('position');
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        _vec35.lerpVectors(this.pos, endPos, u);
        _vec35.y += 4 * arcHeight * u * (1 - u);
        posAttr.setXYZ(i, _vec35.x, _vec35.y, _vec35.z);
      }
      posAttr.needsUpdate = true;
      this._pounceLineMat.color.setHex(valid ? 0x2ee59d : 0xc84b4b);
      this._pounceLineMat.opacity = valid ? 0.92 : 0.45;
      this._pounceLine.visible = true;
    }
    if (this._pounceRing) {
      if (valid && cand) {
        this._pounceRing.position.copy(cand.pos).addScaledVector(cand.normal, 0.02);
        if (cand.normal.z < -0.999) {
          this._pounceRing.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
        } else {
          this._pounceRing.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), cand.normal);
        }
        this._pounceRing.visible = true;
      } else {
        this._pounceRing.visible = false;
      }
    }
  }
  _stepTargetedPounceFlight(dt) {
    dt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
    this._pounceElapsed += dt;
    const u = Math.min(1, this._pounceElapsed / this._pounceDuration);
    const invDur = 1 / Math.max(0.05, this._pounceDuration);
    // Analytical parabolic position & tangential velocity (for seamless mid-pounce SWING handoff)
    _vec33.lerpVectors(this._pounceStart, this._pounceEnd, u);
    _vec33.y += 4 * this._pounceArcHeight * u * (1 - u);
    this.vel
      .subVectors(this._pounceEnd, this._pounceStart)
      .multiplyScalar(invDur);
    this.vel.y += 4 * this._pounceArcHeight * (1 - 2 * u) * invDur;
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);

    const horiz = Math.hypot(this.vel.x, this.vel.z);
    if (horiz > 0.3) {
      this.forward.set(this.vel.x / horiz, 0, this.vel.z / horiz);
    }

    if (u >= 1) {
      this.pos.copy(this._pounceEnd);
      this.surfaceNormal.copy(this._pounceEndNormal).normalize();
      this._orthogonalizeForward();
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.airborneTime = 0;
      this.pounceState = 'none';
      this.pounceTarget = null;
      this.pounceCooldown = POUNCE_COOLDOWN;
      this.currentSupport = {
        type: 'box',
        y: this.pos.y,
        ref: null,
        normal: this.surfaceNormal.clone(),
        surfaceMaterial: 'stone',
      };
      this.rig.triggerLandPulse(0.75);
      return;
    }
    this.pos.copy(_vec33);
  }
  _stepFocusAim(t) {
    this.groundSpeed = 0;
    _vec23
      .copy(this.focusPounce.launchVel)
      .addScaledVector(this.surfaceNormal, -this.focusPounce.launchVel.dot(this.surfaceNormal));
    if (_vec23.lengthSq() > 0.04) {
      _vec23.normalize();
      this.forward.lerp(_vec23, Math.min(1, t * 16)).normalize();
      this._orthogonalizeForward();
    }
    if (this.surfaceNormal.y > 0.7 && (this.ridingGear || this.currentSupport?.type === 'silk')) {
      const e = this.collisionWorld.findSupport(
        this.pos.x,
        this.pos.y,
        this.pos.z,
        CONST_5,
        0.3,
        0.35,
      );
      if (e) {
        this.pos.y = e.y;
        this.currentSupport = e;
        this.ridingGear = e.type === 'gear' ? e.ref : null;
      } else {
        this.grounded = false;
        this.ridingGear = null;
        this.focusPounce.cancel();
      }
    }
  }
  _findSupportStrictBox(x, y, z, pad, up, down) {
    const strict = this.collisionWorld.findSupport(x, y, z, Math.min(pad, 0.04), up, down);
    if (strict) {
      return strict;
    }
    if (pad > 0.04) {
      const wide = this.collisionWorld.findSupport(x, y, z, pad, up, down);
      if (wide && wide.type !== 'box') {
        return wide;
      }
    }
    return null;
  }
  _stepGrounded(t, e) {
    t = Math.min(MAX_PHYSICS_DT, Math.max(0.001, t));
    const n = this.currentSupport && this.currentSupport.type === 'silk';
    const sprintScale = 1 + (SPRINT_MULTIPLIER - 1) * this._sprintBlend;
    const r = e * (n ? CONST_3 : CONST_2) * sprintScale;
    this.groundSpeed = r;
    if (e <= 0.08) {
      if (this.surfaceNormal.y > 0.7) {
        const d = this._findSupportStrictBox(
          this.pos.x,
          this.pos.y,
          this.pos.z,
          CONST_5,
          0.35,
          0.32,
        );
        if (d) {
          this.pos.y = d.y;
          const f = d.type === 'box' ? d.ref : null;
          if (!(
            n &&
            f &&
            (this.pos.x < f.minX ||
              this.pos.x > f.maxX ||
              this.pos.z < f.minZ ||
              this.pos.z > f.maxZ)
          )) {
            this.currentSupport = d;
          }
          this.ridingGear = d.type === 'gear' ? d.ref : null;
          this._handleSupportEvents(d);
        } else {
          this._detachToFall(0, 0);
        }
      }
      return;
    }
    this.forward.lerp(_vec25, Math.min(1, t * 15));
    this._orthogonalizeForward();
    const a = r * t;
    this._stepDistAccum += a;
    if (this._stepDistAccum >= 0.46 && ((this._stepDistAccum = 0), this.onScuttleStep)) {
      const d = this.currentSupport?.surfaceMaterial || (this.ridingGear ? 'brass' : 'timber');
      this.onScuttleStep(d);
    }
    if (this.edgeWrapCooldown <= 0) {
      _vec26.copy(this.pos).addScaledVector(this.surfaceNormal, 0.16);
      const d = this.collisionWorld.raycastBoxes(
        _vec26,
        _vec25,
        a + 0.24 + 0.08 * this._sprintBlend,
        0,
      );
      if (d && !(d.ref?.isRampStep && d.normal.y < 0.5)) {
        if (d.climbable === false) {
          this._deflectFromNonStick(d.point, d.normal, true);
          return;
        }
        if (d.normal.dot(this.surfaceNormal) < 0.65) {
          this._transitionToSurface(d.point, d.normal, d.ref, d.surfaceMaterial);
          return;
        }
      }
    }
    _vec28.copy(this.pos).addScaledVector(_vec25, a);
    const o = this.collisionWorld.shaftBounds;
    _vec28.x = Math.max(o.minX, Math.min(o.maxX, _vec28.x));
    _vec28.z = Math.max(o.minZ, Math.min(o.maxZ, _vec28.z));
    if (
      this.surfaceNormal.y > 0.7 &&
      this.collisionWorld.isBlockedByBelfryParapet(_vec28.x, this.pos.y)
    ) {
      _vec28.z = Math.max(this.collisionWorld.belfryNorthParapet.minZ, _vec28.z);
    }
    let c = null;
    if (
      this.surfaceNormal.y > 0.7 &&
      ((c = this.collisionWorld.findSupport(_vec28.x, _vec28.y, _vec28.z, CONST_5, 0.42, 0.32)),
      c && (c.type === 'gear' || c.type === 'silk'))
    ) {
      this.pos.set(_vec28.x, c.y, _vec28.z);
      this.vel.set(0, 0, 0);
      this.surfaceNormal.copy(_vec18);
      this.currentSupport = c;
      this.ridingGear = c.type === 'gear' ? c.ref : null;
      if (c.type === 'silk') {
        const d = Math.min(1, t * 8.5);
        this.pos.x += (c.snapX - this.pos.x) * d;
        this.pos.z += (c.snapZ - this.pos.z) * d;
      }
      this._handleSupportEvents(c);
      return;
    }
    _vec26.copy(_vec28).addScaledVector(this.surfaceNormal, 0.26);
    _vec27.copy(this.surfaceNormal).negate();
    const l = this.collisionWorld.raycastBoxes(_vec26, _vec27, 0.64, 0);
    if (l) {
      if (l.climbable === false) {
        this._deflectFromNonStick(l.point, l.normal, true);
        return;
      }
      if (l.normal.dot(this.surfaceNormal) > 0.7) {
        this.pos.copy(l.point);
        this.vel.set(0, 0, 0);
        this.surfaceNormal.copy(l.normal);
        this.currentSupport = {
          type: 'box',
          y: l.point.y,
          ref: l.ref,
          normal: l.normal,
          surfaceMaterial: l.surfaceMaterial || 'timber',
        };
        this.ridingGear = null;
        this._handleSupportEvents(this.currentSupport);
        return;
      }
    }
    let h = false;
    if (n && !c && this.surfaceNormal.y > 0.7) {
      const d = this.collisionWorld.findSupport(_vec28.x, _vec28.y, _vec28.z, 0.38, 0.32, 0.32);
      if (d && d.type === 'box') {
        c = d;
        h = true;
      }
    }
    if (n && c && c.type === 'box') {
      const d = c.ref;
      const f = Math.max(d.minX + 0.01, Math.min(d.maxX - 0.01, _vec28.x));
      const g = Math.max(d.minZ + 0.01, Math.min(d.maxZ - 0.01, _vec28.z));
      const v = _vec25.x * (f - _vec28.x) + _vec25.z * (g - _vec28.z);
      this.vel.set(0, 0, 0);
      this.surfaceNormal.copy(_vec18);
      this.ridingGear = null;
      if (h || v >= -1e-4) {
        this.pos.set(f, c.y, g);
        this.currentSupport = c;
      } else {
        this.pos.set(_vec28.x, c.y, _vec28.z);
      }
      this._handleSupportEvents(c);
      return;
    }
    if (
      !this.ridingGear &&
      (!this.currentSupport || (this.currentSupport.type === 'box' && !this.currentSupport.ref?.noEdgeWrap)) &&
      this.edgeWrapCooldown <= 0
    ) {
      _vec29.copy(_vec28).addScaledVector(_vec25, 0.16).addScaledVector(this.surfaceNormal, -0.18);
      _vec30.copy(_vec25).negate();
      let d = this.collisionWorld.raycastBoxes(_vec29, _vec30, 0.82, 0.02);
      if (!d) {
        _vec29.copy(_vec28).addScaledVector(this.surfaceNormal, -0.24);
        _vec30.copy(this.pos).addScaledVector(this.surfaceNormal, -0.24).sub(_vec29);
        const f = _vec30.length();
        if (f > 1e-4) {
          _vec30.divideScalar(f);
          d = this.collisionWorld.raycastBoxes(_vec29, _vec30, f + 0.55, 0.03);
        }
      }
      if (d && !(d.ref?.noEdgeWrap && d.normal.y < 0.7)) {
        if (d.climbable === false) {
          this._deflectFromNonStick(d.point, d.normal, true);
          return;
        }
        if (d.normal.dot(this.surfaceNormal) < 0.5) {
          this._transitionToSurface(d.point, d.normal, d.ref, d.surfaceMaterial);
          return;
        }
      }
    }
    this._detachToFall(_vec25.x * r * 0.72, _vec25.z * r * 0.72);
  }
  _deflectFromNonStick(t, e, n) {
    const i = Math.abs(e.x) > 0.25 ? e.x : this.surfaceNormal.x;
    const r = Math.abs(e.z) > 0.25 ? e.z : this.surfaceNormal.z;
    if (n) {
      this.pos.x += i * 0.22;
      this.pos.y = Math.min(this.pos.y, t.y - (e.y < -0.5 ? 0.16 : 0.04));
      this.pos.z += r * 0.22;
      this.grounded = false;
      this.airborneTime = 0;
      this.currentSupport = null;
      this.ridingGear = null;
      this.surfaceNormal.copy(_vec18);
      this._orthogonalizeForward();
      this.vel.set(i * 2, -2.4, r * 2);
    } else {
      this.pos.copy(t).addScaledVector(e, 0.22);
      this.grounded = false;
      this.vel.x = i * 2.4;
      this.vel.z = r * 2.4;
      this.vel.y = Math.min(this.vel.y * 0.2, -1.9);
    }
    this.nonStickSlipCount += 1;
    if (this.onNonStickSlip) {
      this.onNonStickSlip();
    }
  }
  _transitionToSurface(t, e, n, i = 'timber') {
    if (Math.max(-1, Math.min(1, this.surfaceNormal.dot(e))) > -0.999) {
      _quat1.setFromUnitVectors(this.surfaceNormal, e);
      this.forward.applyQuaternion(_quat1);
    }
    this.surfaceNormal.copy(e).normalize();
    this._orthogonalizeForward();
    this.pos.copy(t);
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.ridingGear = null;
    this.edgeWrapCooldown = 0.035;
    this.currentSupport = {
      type: 'box',
      y: t.y,
      ref: n,
      normal: this.surfaceNormal.clone(),
      surfaceMaterial: i,
    };
    this._handleSupportEvents(this.currentSupport);
  }
  _detachToFall(t, e) {
    this.grounded = false;
    this.impactRollTimer = 0;
    this.impactRollVel.set(0, 0, 0);
    this.airborneTime = 0;
    this.currentSupport = null;
    this.ridingGear = null;
    this.surfaceNormal.copy(_vec18);
    this._orthogonalizeForward();
    this.vel.set(t, -0.5, e);
  }
  _clampSafeVelocity(maxSpeed = MAX_SWING_AIR_SPEED) {
    if (
      !Number.isFinite(this.vel.x) ||
      !Number.isFinite(this.vel.y) ||
      !Number.isFinite(this.vel.z)
    ) {
      this.vel.set(0, 0, 0);
      return;
    }
    const spdSq = this.vel.lengthSq();
    if (spdSq > maxSpeed * maxSpeed) {
      this.vel.multiplyScalar(maxSpeed / Math.sqrt(spdSq));
    }
  }
  _stepAirborne(t, e) {
    t = Math.min(MAX_PHYSICS_DT, Math.max(0.001, t));
    this.groundSpeed = 0;
    this.airborneTime += t;
    if (this.postGrappleAirDampTimer > 0) {
      this.postGrappleAirDampTimer = Math.max(0, this.postGrappleAirDampTimer - t);
    }
    if (e > 0.08) {
      const a = this.postGrappleAirDampTimer > 0 && _vec25.z < 0 ? 0.2 : 1;
      this.vel.x += _vec25.x * CONST_4 * e * t;
      this.vel.z += _vec25.z * CONST_4 * a * e * t;
      if (this.postGrappleAirDampTimer > 0) {
        this.vel.z = Math.max(this.vel.z, -6.2);
      }
      const o = Math.hypot(this.vel.x, this.vel.z);
      if (o > 10.5) {
        this.vel.x = (this.vel.x / o) * 10.5;
        this.vel.z = (this.vel.z / o) * 10.5;
      }
      this.forward.lerp(_vec25, Math.min(1, t * 8));
      this.forward.y = 0;
      if (this.forward.lengthSq() > 1e-4) {
        this.forward.normalize();
      }
    }
    _vec33.copy(this.pos);
    const n = this.vel.y;
    this.vel.y = Math.max(this.vel.y + GRAVITY * t, -26);
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
    const i = 0.5 * (n + this.vel.y);
    this.pos.x += this.vel.x * t;
    this.pos.y += i * t;
    this.pos.z += this.vel.z * t;
    const r = this.collisionWorld.shaftBounds;
    this.pos.x = Math.max(r.minX, Math.min(r.maxX, this.pos.x));
    this.pos.z = Math.max(r.minZ, Math.min(r.maxZ, this.pos.z));
    if (this.airborneTime >= 0.08) {
      _vec34.subVectors(this.pos, _vec33);
      const a = _vec34.length();
      if (a > 1e-4) {
        _vec35.copy(_vec34).divideScalar(a);
        const o = this.collisionWorld.raycastSurface(_vec33, _vec35, a + 0.16, 0.14);
        if (
          o &&
          _vec35.dot(o.normal) < 0.15 &&
          !(o.ref?.noEdgeWrap && o.normal.y < 0.7) &&
          (o.type !== 'gear' || o.distance <= a + 0.01)
        ) {
          if (o.climbable === false) {
            this._deflectFromNonStick(o.point, o.normal, false);
            return;
          }
          const c = Math.min(1, this.vel.length() / 14);
          const l =
            o.surfaceMaterial ||
            (o.type === 'gear' ? 'brass' : o.type === 'silk' ? 'silk' : 'timber');
          this.pos.copy(o.point);
          this.surfaceNormal.copy(o.normal).normalize();
          _vec23
            .copy(this.vel)
            .addScaledVector(this.surfaceNormal, -this.vel.dot(this.surfaceNormal));
          if (_vec23.lengthSq() > 0.09) {
            this.forward.copy(_vec23).normalize();
          }
          this._orthogonalizeForward();
          this.vel.set(0, 0, 0);
          this.grounded = true;
          this.airborneTime = 0;
          this.postGrappleAirDampTimer = 0;
          this.currentSupport = {
            type: o.type,
            y: o.point.y,
            ref: o.ref,
            normal: this.surfaceNormal.clone(),
            snapX: o.snapX,
            snapZ: o.snapZ,
            surfaceMaterial: l,
          };
          this.ridingGear = o.type === 'gear' ? o.ref : null;
          this.rig.triggerLandPulse(c);
          if (this.onLand) {
            this.onLand(l, c);
          }
          this._handleSupportEvents(this.currentSupport);
          return;
        }
      }
    }
    if (this.vel.y <= 2) {
      const a = this._findSupportStrictBox(
        this.pos.x,
        this.pos.y,
        this.pos.z,
        CONST_5 + 0.03,
        0.44,
        0.38,
      );
      const o =
        a &&
        a.type === 'gear' &&
        this.vel.y <= 0.15 &&
        _vec33.y >= a.y - 0.02 &&
        this.pos.y <= a.y + 0.015 &&
        (this.airborneTime < 0.08 ? this.pos.y >= a.y - 0.25 : this.pos.y >= a.y - 0.02) &&
        this.collisionWorld.isPointOnGear(a.ref, this.pos.x, this.pos.z, 0.14);
      const c =
        a &&
        a.type !== 'gear' &&
        (a.type !== 'box' || this.airborneTime >= 0.08 || _vec33.y > a.y + 0.01) &&
        _vec33.y >= a.y - 0.44 &&
        this.pos.y <= a.y + 0.34;
      if (o || c) {
        const l = Math.min(1, Math.abs(this.vel.y) / 14);
        const h =
          a.surfaceMaterial ||
          (a.type === 'gear' ? 'brass' : a.type === 'silk' ? 'silk' : 'timber');
        this.pos.y = a.y;
        this.vel.set(0, 0, 0);
        this.surfaceNormal.copy(_vec18);
        this._orthogonalizeForward();
        this.grounded = true;
        this.airborneTime = 0;
        this.postGrappleAirDampTimer = 0;
        this.currentSupport = a;
        this.ridingGear = a.type === 'gear' ? a.ref : null;
        this.rig.triggerLandPulse(l);
        if (this.onLand) {
          this.onLand(h, l);
        }
        this._handleSupportEvents(a);
      }
    }
    if (!this.grounded) {
      const a = this.pos.z;
      this.collisionWorld.resolveHorizontalCollisions(this.pos, 0.18, 0.26);
      const o = this.collisionWorld.belfryNorthParapet;
      if (
        o &&
        a < o.minZ &&
        this.pos.z >= o.minZ &&
        this.collisionWorld.isBlockedByBelfryParapet(this.pos.x, this.pos.y)
      ) {
        this.vel.z = Math.max(0, this.vel.z);
      }
    }
  }
  _beginSwingImpactRoll(hitPoint, hitNormal, hitInfo) {
    this.pos.copy(hitPoint);
    this.surfaceNormal.copy(hitNormal).normalize();
    // Remove inward velocity component into the hit surface normal
    const vn = this.vel.dot(this.surfaceNormal);
    if (vn < 0) {
      this.vel.addScaledVector(this.surfaceNormal, -vn);
    }
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);
    // Preserve dampened tangential slice for brief impact/roll recovery
    this.impactRollVel.copy(this.vel).multiplyScalar(0.5);
    const tangSpd = this.impactRollVel.length();
    if (tangSpd > 7.5) {
      this.impactRollVel.multiplyScalar(7.5 / tangSpd);
    }
    if (tangSpd > 0.35) {
      this.forward.copy(this.impactRollVel).normalize();
    }
    this._orthogonalizeForward();
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.airborneTime = 0;
    this.impactRollTimer = IMPACT_ROLL_DURATION;
    this.groundSpeed = this.impactRollVel.length();
    this.currentSupport = {
      type: hitInfo?.type || 'box',
      y: this.pos.y,
      ref: hitInfo?.ref || null,
      normal: this.surfaceNormal.clone(),
      surfaceMaterial: hitInfo?.surfaceMaterial || 'stone',
    };
    this.ridingGear = hitInfo?.type === 'gear' ? hitInfo.ref : null;
    this.rig.triggerLandPulse(0.85);
    if (this.onLand) {
      this.onLand(this.currentSupport.surfaceMaterial, 0.85);
    }
  }
  _stepImpactRoll(dt, moveMag) {
    dt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
    this.impactRollTimer = Math.max(0, this.impactRollTimer - dt);
    const decel = Math.exp(-8.5 * dt);
    this.impactRollVel.multiplyScalar(decel);
    // Blend player input back in during the second half of recovery
    if (moveMag > 0.08 && this.impactRollTimer < IMPACT_ROLL_DURATION * 0.55) {
      _vec23.copy(_vec25).addScaledVector(this.surfaceNormal, -_vec25.dot(this.surfaceNormal));
      if (_vec23.lengthSq() > 1e-4) {
        _vec23.normalize().multiplyScalar(CONST_2 * moveMag);
        this.impactRollVel.lerp(_vec23, Math.min(1, dt * 8));
      }
    }
    // Keep roll velocity strictly tangent to the hit surface plane
    this.impactRollVel.addScaledVector(
      this.surfaceNormal,
      -this.impactRollVel.dot(this.surfaceNormal),
    );
    const rollSpd = this.impactRollVel.length();
    const stepDist = rollSpd * dt;
    if (stepDist > 1e-4) {
      _vec27.copy(this.impactRollVel).divideScalar(rollSpd);
      _vec26
        .copy(this.pos)
        .addScaledVector(this.surfaceNormal, 0.16)
        .addScaledVector(_vec27, -0.05);
      const fwdHit = this.collisionWorld.raycastBoxes(_vec26, _vec27, stepDist + 0.29, 0);
      if (fwdHit && !(fwdHit.ref?.noEdgeWrap && fwdHit.normal.y < 0.7)) {
        if (fwdHit.climbable === false) {
          this.impactRollTimer = 0;
          this.impactRollVel.set(0, 0, 0);
          this._deflectFromNonStick(fwdHit.point, fwdHit.normal, true);
          return;
        }
        if (fwdHit.normal.dot(this.surfaceNormal) < 0.65) {
          this.impactRollTimer = 0;
          this.impactRollVel.set(0, 0, 0);
          this._transitionToSurface(
            fwdHit.point,
            fwdHit.normal,
            fwdHit.ref,
            fwdHit.surfaceMaterial,
          );
          return;
        }
      }
    }
    _vec28.copy(this.pos).addScaledVector(this.impactRollVel, dt);
    const bounds = this.collisionWorld.shaftBounds;
    _vec28.x = Math.max(bounds.minX, Math.min(bounds.maxX, _vec28.x));
    _vec28.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, _vec28.z));
    let supported = false;
    if (this.surfaceNormal.y > 0.7) {
      const sup = this.collisionWorld.findSupport(
        _vec28.x,
        _vec28.y,
        _vec28.z,
        CONST_5,
        0.42,
        0.32,
      );
      if (sup && (sup.type === 'gear' || sup.type === 'silk')) {
        this.pos.set(_vec28.x, sup.y, _vec28.z);
        this.surfaceNormal.copy(_vec18);
        this.currentSupport = sup;
        this.ridingGear = sup.type === 'gear' ? sup.ref : null;
        supported = true;
      }
    }
    if (!supported) {
      _vec26.copy(_vec28).addScaledVector(this.surfaceNormal, 0.26);
      _vec27.copy(this.surfaceNormal).negate();
      const supBox = this.collisionWorld.raycastBoxes(_vec26, _vec27, 0.64, 0);
      if (supBox && supBox.normal.dot(this.surfaceNormal) > 0.7) {
        if (supBox.climbable === false) {
          this.impactRollTimer = 0;
          this.impactRollVel.set(0, 0, 0);
          this._deflectFromNonStick(supBox.point, supBox.normal, true);
          return;
        }
        this.pos.copy(supBox.point);
        this.surfaceNormal.copy(supBox.normal);
        this.currentSupport = {
          type: 'box',
          y: supBox.point.y,
          ref: supBox.ref,
          normal: supBox.normal,
          surfaceMaterial: supBox.surfaceMaterial || 'timber',
        };
        this.ridingGear = null;
        supported = true;
      }
    }
    if (!supported) {
      this._detachToFall(this.impactRollVel.x, this.impactRollVel.z);
      return;
    }
    this.groundSpeed = this.impactRollVel.length();
    if (this.groundSpeed > 0.25) {
      _vec23.copy(this.impactRollVel).divideScalar(this.groundSpeed);
      this.forward.lerp(_vec23, Math.min(1, dt * 12)).normalize();
      this._orthogonalizeForward();
    }
    if (this.impactRollTimer <= 0) {
      this.impactRollVel.set(0, 0, 0);
    }
  }
  _stepGrappleSwing(dt, moveMag) {
    dt = Math.min(MAX_PHYSICS_DT, Math.max(0.001, dt));
    const anchor = this.grappleSystem.activeAnchor;
    this.grappleSystem.swingElapsed += dt;
    this.grappleSystem.stepReel(dt);
    this.groundSpeed = 0;

    // Gravity pulls down; player stick/WASD pumps responsive tangential momentum
    this.vel.y += GRAVITY * 0.88 * dt;
    if (moveMag > 0.08) {
      const pump = 16.5 * moveMag * dt;
      this.vel.x += _vec25.x * pump;
      this.vel.z += _vec25.z * pump;
    }

    // Light air drag so swings stay fast and fluid
    const drag = Math.max(0, 1 - 0.06 * dt);
    this.vel.x *= drag;
    this.vel.z *= drag;
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);

    // Proposed movement for this frame
    _vec33.copy(this.pos).addScaledVector(this.vel, dt);

    // Anti-ground-collision floor cushion: smoothly skim above any ground beneath the swing arc
    // (never accidentally crash or detach on floors while swinging)
    const below = this.collisionWorld.sampleSurfaceBelow(
      _vec33.x,
      Math.max(this.pos.y, _vec33.y) + 1.2,
      _vec33.z,
      CONST_5,
    );
    if (below) {
      const targetClearance =
        anchor.y > below.y + SWING_GROUND_CLEARANCE + 0.3
          ? SWING_GROUND_CLEARANCE
          : Math.max(0.55, anchor.y - below.y - 0.15);
      const minSwingY = below.y + targetClearance;
      const heightAboveFloor = _vec33.y - below.y;

      // Proactive smooth reel-in as the spider swoops low toward the ground
      if (heightAboveFloor < targetClearance + 1.15 && this.vel.y < 0.5) {
        const proximity = Math.max(
          0,
          Math.min(1, (targetClearance + 1.15 - heightAboveFloor) / 1.15),
        );
        const reelStep = (3.5 + 8.5 * proximity) * dt;
        const minSafeLen = Math.max(2.2, anchor.y - minSwingY);
        if (this.grappleSystem.ropeLength > minSafeLen) {
          this.grappleSystem.ropeLength = Math.max(
            minSafeLen,
            this.grappleSystem.ropeLength - reelStep,
          );
        }
        // Gently curve downward velocity into forward horizontal speed for a buttery low skim
        if (this.vel.y < 0) {
          const redirect = Math.min(-this.vel.y, (12 + 18 * proximity) * dt);
          this.vel.y += redirect;
          const hSpd = Math.hypot(this.vel.x, this.vel.z);
          const fwdX = hSpd > 0.3 ? this.vel.x / hSpd : this.forward.x;
          const fwdZ = hSpd > 0.3 ? this.vel.z / hSpd : this.forward.z;
          this.vel.x += fwdX * redirect * 0.72;
          this.vel.z += fwdZ * redirect * 0.72;
        }
      }

      // Hard floor-clearance floor: keep spider cleanly skimming above ground, preserving forward speed
      if (_vec33.y < minSwingY) {
        const lostDown = Math.max(0, -this.vel.y);
        _vec33.y = minSwingY;
        if (this.vel.y < 0) {
          this.vel.y = Math.min(1.6, lostDown * 0.18);
          const hSpd = Math.hypot(this.vel.x, this.vel.z);
          const fwdX = hSpd > 0.3 ? this.vel.x / hSpd : this.forward.x;
          const fwdZ = hSpd > 0.3 ? this.vel.z / hSpd : this.forward.z;
          this.vel.x += fwdX * lostDown * 0.65;
          this.vel.z += fwdZ * lostDown * 0.65;
        }
      }
    }

    _vec34.subVectors(_vec33, this.pos);
    const moveDist = _vec34.length();

    // 1. Pre-impact sweep along movement vector — only solid walls/pillars/ceilings (normal.y <= 0.7)
    // Floors are handled smoothly by the anti-ground cushion above so swings never crash into the ground.
    let impactHit = null;
    if (moveDist > 1e-4) {
      _vec34.divideScalar(moveDist);
      const hit = this.collisionWorld.raycastSurface(this.pos, _vec34, moveDist + CONST_5, 0);
      if (
        hit &&
        hit.distance <= moveDist + CONST_5 &&
        hit.normal &&
        hit.normal.y <= 0.7 &&
        !(hit.ref?.noEdgeWrap && hit.normal.y < 0.7)
      ) {
        impactHit = hit;
      }
    }

    if (impactHit) {
      // Detach silk FIRST so the rope constraint never fights wall surface push-out
      this.grappleSystem.detach();
      if (impactHit.climbable === false) {
        this._deflectFromNonStick(impactHit.point, impactHit.normal || _vec18, false);
        return;
      }
      this._beginSwingImpactRoll(impactHit.point, impactHit.normal || _vec18, impactHit);
      return;
    }

    this.pos.copy(_vec33);

    // 3D pendulum constraint with energy-preserving tangent redirection
    _vec31.subVectors(this.pos, anchor);
    const dist = _vec31.length();
    if (dist > this.grappleSystem.ropeLength && dist > 0.001) {
      _vec31.divideScalar(dist);
      this.pos.copy(anchor).addScaledVector(_vec31, this.grappleSystem.ropeLength);
      const radialVel = this.vel.dot(_vec31);
      if (radialVel > 0) {
        const speedBefore = this.vel.length();
        this.vel.addScaledVector(_vec31, -radialVel);
        // Preserve most of the swing arc's kinetic speed along the tangent so arcs feel silky & whippy
        const speedAfter = this.vel.length();
        if (speedAfter > 0.5 && speedBefore > speedAfter) {
          const restored = speedAfter + (speedBefore - speedAfter) * 0.55;
          this.vel.multiplyScalar(restored / speedAfter);
        }
      }
    }

    // Re-enforce floor clearance after pendulum pull so rope constraint can never push spider into floor
    if (below) {
      const targetClearance =
        anchor.y > below.y + SWING_GROUND_CLEARANCE + 0.3
          ? SWING_GROUND_CLEARANCE
          : Math.max(0.55, anchor.y - below.y - 0.15);
      const minSwingY = below.y + targetClearance;
      if (this.pos.y < minSwingY) {
        this.pos.y = minSwingY;
        if (this.vel.y < 0) this.vel.y = 0;
        const newDist = this.pos.distanceTo(anchor);
        if (newDist < this.grappleSystem.ropeLength) {
          this.grappleSystem.ropeLength = Math.max(2.2, newDist);
        }
      }
    }

    _vec34.subVectors(this.pos, _vec33);
    const pullDist = _vec34.length();
    if (pullDist > 1e-4) {
      _vec34.divideScalar(pullDist);
      const pullHit = this.collisionWorld.raycastSurface(_vec33, _vec34, pullDist + CONST_5, 0);
      if (
        pullHit &&
        pullHit.distance <= pullDist + CONST_5 &&
        pullHit.normal &&
        pullHit.normal.y <= 0.7 &&
        !(pullHit.ref?.noEdgeWrap && pullHit.normal.y < 0.7)
      ) {
        this.grappleSystem.detach();
        if (pullHit.climbable === false) {
          this._deflectFromNonStick(pullHit.point, pullHit.normal || _vec18, false);
          return;
        }
        this._beginSwingImpactRoll(pullHit.point, pullHit.normal || _vec18, pullHit);
        return;
      }
    }
    this.collisionWorld.resolveHorizontalCollisions(this.pos, 0.18, 0.26);
    this._clampSafeVelocity(MAX_SWING_AIR_SPEED);

    const bounds = this.collisionWorld.shaftBounds;
    this.pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, this.pos.x));
    this.pos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, this.pos.z));

    const horiz = Math.hypot(this.vel.x, this.vel.z);
    if (horiz > 0.4) {
      _vec23.set(this.vel.x / horiz, 0, this.vel.z / horiz);
      this.forward.lerp(_vec23, Math.min(1, dt * 10)).normalize();
    }
  }
  _stepWebZip(dt) {
    const anchor = this.grappleSystem.activeAnchor;
    this.grappleSystem.zipElapsed += dt;
    this.groundSpeed = 0;

    _vec31.subVectors(anchor, this.pos);
    const dist = _vec31.length();
    const zipSpeed = 24;
    const step = zipSpeed * dt;

    if (dist > 0.05) {
      _vec34.copy(_vec31).divideScalar(dist);
      const hit = this.collisionWorld.raycastSurface(this.pos, _vec34, Math.min(dist, step + 0.24), 0.1);
      if (hit && hit.distance <= step + 0.18) {
        this.grappleSystem.detach();
        if (hit.climbable === false) {
          this._deflectFromNonStick(hit.point, hit.normal, false);
          return;
        }
        this.pos.copy(hit.point).addScaledVector(hit.normal, 0.02);
        this.surfaceNormal.copy(hit.normal).normalize();
        this._orthogonalizeForward();
        this.vel.set(0, 0, 0);
        this.grounded = true;
        this.airborneTime = 0;
        this.currentSupport = {
          type: hit.type || 'box',
          y: this.pos.y,
          ref: hit.ref || null,
          normal: this.surfaceNormal.clone(),
          surfaceMaterial: hit.surfaceMaterial || 'stone',
        };
        this.ridingGear = hit.type === 'gear' ? hit.ref : null;
        this.rig.triggerLandPulse(0.75);
        if (this.onLand) {
          this.onLand(this.currentSupport.surfaceMaterial, 0.75);
        }
        return;
      }
    }

    if (dist <= step + 0.35 || this.grappleSystem.zipElapsed > 1.35) {
      const normal = this.grappleSystem.activeNormal;
      this.pos.copy(anchor).addScaledVector(normal, 0.04);
      this.surfaceNormal.copy(normal).normalize();
      this._orthogonalizeForward();
      this.vel.set(0, 0, 0);
      this.grounded = true;
      this.airborneTime = 0;
      this.currentSupport = {
        type: 'box',
        y: this.pos.y,
        ref: null,
        normal: this.surfaceNormal.clone(),
        surfaceMaterial: 'stone',
      };
      this.ridingGear = null;
      this.grappleSystem.detach();
      this.rig.triggerLandPulse(0.75);
      if (this.onLand) {
        this.onLand('stone', 0.75);
      }
      return;
    }

    _vec31.divideScalar(dist);
    this.vel.copy(_vec31).multiplyScalar(zipSpeed);
    this.pos.addScaledVector(_vec31, step);
    const horiz = Math.hypot(_vec31.x, _vec31.z);
    if (horiz > 0.15) {
      _vec23.set(_vec31.x / horiz, 0, _vec31.z / horiz);
      this.forward.lerp(_vec23, Math.min(1, dt * 14)).normalize();
    }
  }
  _checkDiegeticCheckpoints() {
    const t = this.collisionWorld.checkpoints;
    for (let e = 0; e < t.length; e++) {
      const n = t[e];
      if (this.pos.distanceTo(n.pos) <= n.radius && Math.abs(this.pos.y - n.pos.y) <= 2.4) {
        const i = n.activate();
        this.lastCheckpoint.copy(n.spawnPos);
        this.lastCheckpointForward.copy(n.spawnForward);
        this.activeCheckpointId = n.id;
        if (i && this.onCheckpointActivated) {
          this.onCheckpointActivated(n.id);
        }
      }
    }
  }
  _handleSupportEvents(t) {
    if (
      t.type === 'box' &&
      t.ref &&
      t.ref.isGoal &&
      this.surfaceNormal.y > 0.7 &&
      !this.towerCompleted &&
      Math.hypot(this.pos.x - CLOCK_FACE_POSITION.x, this.pos.z - CLOCK_FACE_POSITION.z) <=
        CLOCK_FACE_RADIUS
    ) {
      this.towerCompleted = true;
      this.collisionWorld.setTowerUnlocked(true);
      this.lastCheckpoint.copy(CLOCK_FACE_POSITION).setY(16.5);
      this.lastCheckpointForward.set(0, 0, -1);
      if (this.onTowerCompleted) {
        this.onTowerCompleted();
      }
    }
  }
  _triggerPendulumImpact(t) {
    this.fallCount += 1;
    this.respawnPhase = 'impact';
    this.respawnTimer = 0.36;
    this.grounded = false;
    this.ridingGear = null;
    this.currentSupport = null;
    this.focusPounce.cancel();
    this.grappleSystem.detach();
    this.vel.copy(t).multiplyScalar(9.2);
    this.vel.y = Math.max(this.vel.y, 4);
    if (this.onRespawnVisual) {
      this.onRespawnVisual('impact');
    }
    if (this.onPendulumImpact) {
      this.onPendulumImpact();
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
  _stepRespawnTransition(t) {
    this.respawnTimer -= t;
    if (this.respawnPhase === 'impact') {
      this.vel.y += GRAVITY * t;
      this.pos.addScaledVector(this.vel, t);
      this._syncRigTransform(Math.min(1, t * 12));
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
    this.surfaceNormal.copy(_vec18);
    this.forward.copy(this.lastCheckpointForward).normalize();
    this.grounded = true;
    this.impactRollTimer = 0;
    this.impactRollVel.set(0, 0, 0);
    this.airborneTime = 0;
    this.edgeWrapCooldown = 0;
    this.postGrappleAirDampTimer = 0;
    this.currentSupport = null;
    this.ridingGear = null;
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
  _computeTargetQuat(t, e, n) {
    _vec38.copy(e).negate();
    if (_vec38.lengthSq() < 1e-6) {
      _vec38.set(0, 0, 1);
    } else {
      _vec38.normalize();
    }
    _vec37.crossVectors(t, _vec38);
    if (_vec37.lengthSq() < 1e-6) {
      _vec38.set(Math.abs(t.x) < 0.9 ? 1 : 0, 0, Math.abs(t.x) < 0.9 ? 0 : 1);
      _vec37.crossVectors(t, _vec38);
    }
    _vec37.normalize();
    _vec38.crossVectors(_vec37, t).normalize();
    _mat1.makeBasis(_vec37, t, _vec38);
    n.setFromRotationMatrix(_mat1).normalize();
  }
  _syncRigTransform(t) {
    this._computeTargetQuat(this.surfaceNormal, this.forward, _quat2);
    if (t >= 0.999) {
      this.visualQuat.copy(_quat2);
    } else {
      this.visualQuat.slerp(_quat2, t).normalize();
    }
    this.rig.root.position.copy(this.pos);
    this.rig.root.quaternion.copy(this.visualQuat);
  }
}
