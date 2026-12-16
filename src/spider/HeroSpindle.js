import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { applyWatercolorShader } from '../render/watercolorToolkit.js';

const _up = new Vector3(0, 1, 0);
const _tmpQuat = new Quaternion();

function _makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    g.addColorStop(0, 'rgba(38,44,64,0.58)');
    g.addColorStop(0.55, 'rgba(46,56,80,0.24)');
    g.addColorStop(1, 'rgba(46,56,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

export class HeroSpindle {
  constructor() {
    this.root = new Group();
    this.root.name = 'HeroSpindle';
    this.bodyGroup = new Group();
    this.root.add(this.bodyGroup);

    // Velvety charcoal-brown coat + warm golden-amber tabby bands harmonized with watercolor rim lighting
    const coatMat = applyWatercolorShader(
      new MeshStandardMaterial({ color: 0x3e2a21, roughness: 0.88, metalness: 0.03 }),
      { shadowStrength: 0.58, rimStrength: 0.64, paperScale: 1.8, paperStrength: 0.03, litLift: 0.42 },
    );
    const rimMat = applyWatercolorShader(
      new MeshStandardMaterial({ color: 0x8e664b, roughness: 0.84, metalness: 0.04 }),
      { shadowStrength: 0.52, rimStrength: 0.68, paperScale: 1.9, paperStrength: 0.03, litLift: 0.44 },
    );
    const tabbyMat = applyWatercolorShader(
      new MeshStandardMaterial({ color: 0xf2b358, roughness: 0.7, metalness: 0.06 }),
      { shadowStrength: 0.46, rimStrength: 0.62, paperScale: 1.9, paperStrength: 0.025, litLift: 0.48 },
    );
    const legMat = applyWatercolorShader(
      new MeshStandardMaterial({ color: 0x52392d, roughness: 0.82, metalness: 0.04 }),
      { shadowStrength: 0.56, rimStrength: 0.56, paperScale: 1.7, paperStrength: 0.025, litLift: 0.4 },
    );
    const eyeMat = new MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.03, metalness: 0.14 });
    const catchMat = new MeshBasicMaterial({ color: 0xfffdf6 });

    // Compact cephalothorax (local -Z is forward, +Z is back, y=0 is ground/feet plane)
    const head = new Mesh(new SphereGeometry(0.115, 14, 12), coatMat);
    head.scale.set(1.08, 0.86, 1.06);
    head.position.set(0, 0.145, -0.075);
    this.bodyGroup.add(head);

    // Subtle fuzzy dorsal crown highlight
    const crown = new Mesh(new SphereGeometry(0.088, 12, 10), rimMat);
    crown.scale.set(1.0, 0.55, 0.92);
    crown.position.set(0, 0.195, -0.068);
    this.bodyGroup.add(crown);

    // Plump tapered abdomen (+Z rear) with golden-amber dorsal tabby stripes
    this.abdomenGroup = new Group();
    this.abdomenGroup.position.set(0, 0.155, 0.115);
    this.bodyGroup.add(this.abdomenGroup);

    const abd = new Mesh(new SphereGeometry(0.132, 16, 12), coatMat);
    abd.scale.set(1.04, 0.92, 1.24);
    this.abdomenGroup.add(abd);

    for (let i = 0; i < 3; i++) {
      const stripe = new Mesh(new SphereGeometry(0.108 - i * 0.014, 12, 8), tabbyMat);
      stripe.scale.set(1.08, 0.34, 0.34);
      stripe.position.set(0, 0.075 - i * 0.012, -0.045 + i * 0.068);
      this.abdomenGroup.add(stripe);
    }

    // Spinneret node at rear tip of abdomen (+Z)
    this.spinneretNode = new Group();
    this.spinneretNode.position.set(0, -0.015, 0.165);
    this.abdomenGroup.add(this.spinneretNode);

    // Signature jumping-spider eyes facing -Z: 2 large principal eyes + crisp white catchlights + 2 flanking secondary eyes
    const eyeGeo = new SphereGeometry(0.036, 12, 10);
    const catchGeo = new SphereGeometry(0.0095, 8, 6);
    const secEyeGeo = new SphereGeometry(0.019, 10, 8);
    for (const side of [-1, 1]) {
      const mainEye = new Mesh(eyeGeo, eyeMat);
      mainEye.position.set(side * 0.042, 0.162, -0.182);
      const glint = new Mesh(catchGeo, catchMat);
      glint.position.set(side * 0.042 - 0.009, 0.174, -0.214);
      const secEye = new Mesh(secEyeGeo, eyeMat);
      secEye.position.set(side * 0.092, 0.166, -0.154);
      const secGlint = new Mesh(catchGeo, catchMat);
      secGlint.scale.setScalar(0.65);
      secGlint.position.set(side * 0.095, 0.174, -0.171);
      this.bodyGroup.add(mainEye, glint, secEye, secGlint);
    }

    // 2 cute animated front pedipalps (-Z)
    this.palps = [];
    const palpGeo = new CylinderGeometry(0.013, 0.018, 0.075, 7);
    for (const side of [-1, 1]) {
      const palpPivot = new Group();
      palpPivot.position.set(side * 0.046, 0.112, -0.175);
      const palpMesh = new Mesh(palpGeo, rimMat);
      palpMesh.position.set(0, -0.025, -0.028);
      palpMesh.rotation.x = -0.72;
      palpPivot.add(palpMesh);
      this.bodyGroup.add(palpPivot);
      this.palps.push({ pivot: palpPivot, side });
    }

    // 8 articulated 2-segment legs (4 per side: femur arches UP, tibia plants DOWN onto y=0)
    this.legs = [];
    const femurGeo = new CylinderGeometry(0.012, 0.016, 0.145, 6);
    const tibiaGeo = new CylinderGeometry(0.008, 0.012, 0.195, 6);
    const legSpecs = [
      { z: -0.105, yaw: 0.56, femurPitch: 0.52, kneePitch: 1.38, phase: 0 },
      { z: -0.055, yaw: 0.18, femurPitch: 0.46, kneePitch: 1.34, phase: Math.PI },
      { z: -0.005, yaw: -0.22, femurPitch: 0.46, kneePitch: 1.34, phase: 0 },
      { z: 0.045, yaw: -0.62, femurPitch: 0.52, kneePitch: 1.38, phase: Math.PI },
    ];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const spec = legSpecs[i];
        const hip = new Group();
        hip.position.set(side * 0.088, 0.125, spec.z);
        hip.rotation.y = side * spec.yaw;

        // Right-hand rule around +Z: side * +pitch lifts outward leg UP (+Y)
        const femurPivot = new Group();
        femurPivot.rotation.z = side * spec.femurPitch;
        const femur = new Mesh(femurGeo, legMat);
        femur.rotation.z = side * -Math.PI * 0.5;
        femur.position.x = side * 0.072;
        femurPivot.add(femur);

        // side * -kneePitch bends tibia cleanly DOWN (-Y) to the ground
        const knee = new Group();
        knee.position.x = side * 0.142;
        knee.rotation.z = side * -spec.kneePitch;
        const tibia = new Mesh(tibiaGeo, coatMat);
        tibia.rotation.z = side * -Math.PI * 0.5;
        tibia.position.x = side * 0.095;
        knee.add(tibia);

        femurPivot.add(knee);
        hip.add(femurPivot);
        this.bodyGroup.add(hip);

        this.legs.push({
          side,
          index: i,
          hip,
          femurPivot,
          knee,
          baseYaw: side * spec.yaw,
          baseFemur: side * spec.femurPitch,
          baseKnee: side * -spec.kneePitch,
          phase: spec.phase + (side < 0 ? Math.PI : 0),
        });
      }
    }

    // Lightweight blob drop-shadow mesh
    const shadowMat = new MeshBasicMaterial({
      map: _makeShadowTexture(),
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: DoubleSide,
    });
    this.shadowMesh = new Mesh(new PlaneGeometry(0.68, 0.68), shadowMat);
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.renderOrder = 2;

    this._time = 0;
    this._walkPhase = 0;
    this._landPulse = 0;
    this._airBlend = 0;
    this._crouchBlend = 0;
  }

  getSpinneretWorldPos(outVec) {
    this.root.updateMatrixWorld(true);
    return this.spinneretNode.getWorldPosition(outVec);
  }

  triggerLandPulse(intensity = 0.7) {
    this._landPulse = Math.max(this._landPulse, Math.min(1, intensity));
  }

  updateShadow(spiderPos, belowHit, grounded, surfaceNormal) {
    if (!this.shadowMesh) return;
    if (grounded && surfaceNormal) {
      this.shadowMesh.visible = true;
      this.shadowMesh.position.copy(spiderPos).addScaledVector(surfaceNormal, 0.014);
      _tmpQuat.setFromUnitVectors(_up, surfaceNormal);
      this.shadowMesh.quaternion.copy(_tmpQuat);
      this.shadowMesh.rotateX(-Math.PI * 0.5);
      this.shadowMesh.scale.setScalar(1.0);
      this.shadowMesh.material.opacity = 0.55;
      return;
    }
    if (belowHit && Number.isFinite(belowHit.y)) {
      const h = Math.max(0, spiderPos.y - belowHit.y);
      const fade = Math.max(0.12, 1 - h / 14);
      this.shadowMesh.visible = true;
      this.shadowMesh.position.set(spiderPos.x, belowHit.y + 0.015, spiderPos.z);
      this.shadowMesh.rotation.set(-Math.PI * 0.5, 0, 0);
      this.shadowMesh.scale.setScalar(0.55 + 0.55 * fade);
      this.shadowMesh.material.opacity = 0.5 * fade;
    } else {
      this.shadowMesh.visible = false;
    }
  }

  update(dt, state = {}) {
    const stepDt = Math.min(dt, 0.05);
    this._time += stepDt;

    const speed = state.speed || 0;
    const isGrounded = state.isGrounded !== undefined ? !!state.isGrounded : !!state.grounded;
    const isPounceAiming = !!(state.isPounceAiming || state.isFocusing);
    const isSwinging = !!state.isSwinging;
    const isRappelling = !!state.isRappelling;
    const isAirborne = state.isAirborne !== undefined ? !!state.isAirborne : !isGrounded;
    const isSprinting = !!state.isSprinting;

    if (this._landPulse > 0) {
      this._landPulse = Math.max(0, this._landPulse - stepDt * 4.5);
    }

    const airTarget = isAirborne || isSwinging || isRappelling ? 1 : 0;
    this._airBlend += (airTarget - this._airBlend) * Math.min(1, stepDt * 12);

    const crouchTarget = isPounceAiming ? 1 : 0;
    this._crouchBlend += (crouchTarget - this._crouchBlend) * Math.min(1, stepDt * 14);

    // Advance gait phase smoothly proportional to speed
    const moveBlend = isGrounded ? Math.min(1, speed / 1.4) : 0;
    const cadence = isSprinting ? 4.4 : 3.2;
    this._walkPhase += stepDt * (speed * cadence);

    // Subtle idle breathing + land squash + pounce crouch on abdomen
    const breath = Math.sin(this._time * 2.8) * 0.008 * (1 - moveBlend);
    const squash = this._landPulse * 0.04;
    this.abdomenGroup.position.y = 0.155 + breath - squash - this._crouchBlend * 0.032;
    this.abdomenGroup.rotation.x = Math.sin(this._walkPhase * 2) * 0.04 * moveBlend + this._crouchBlend * 0.22;

    // Cute periodic pedipalp wiggle when idle, tucked tight during pounce aim
    const wigglePulse = Math.max(0, Math.sin(this._time * 0.85) - 0.55) * 2.2;
    for (let i = 0; i < this.palps.length; i++) {
      const p = this.palps[i];
      const wiggle = Math.sin(this._time * 11 + p.side) * 0.24 * wigglePulse * (1 - this._crouchBlend);
      p.pivot.rotation.x = 0.35 * this._crouchBlend + wiggle + 0.2 * this._airBlend;
      p.pivot.rotation.y = p.side * (-0.14 + 0.26 * this._crouchBlend);
    }

    // 8 articulated legs: alternating gait, coiled crouch, or airborne/swing reach
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i];
      const wave = Math.sin(this._walkPhase + leg.phase);
      const lift = Math.max(0, Math.cos(this._walkPhase + leg.phase));

      const walkYaw = wave * 0.26 * moveBlend;
      const walkLift = lift * 0.32 * moveBlend;

      // Coiled crouch: widen knees slightly, lower body
      const crouchFemur = leg.side * 0.22 * this._crouchBlend;
      const crouchKnee = leg.side * -0.22 * this._crouchBlend;

      // Airborne / Swinging: front legs reach forward/upward, rear legs splay gracefully
      const isFront = leg.index === 0;
      const airYaw = isFront ? leg.side * 0.38 * this._airBlend : leg.side * -0.18 * this._airBlend;
      const airFemur = isFront ? leg.side * 0.45 * this._airBlend : leg.side * -0.22 * this._airBlend;
      const airKnee = isFront ? leg.side * 0.48 * this._airBlend : leg.side * 0.32 * this._airBlend;

      leg.hip.rotation.y = leg.baseYaw + walkYaw + airYaw;
      leg.femurPivot.rotation.z =
        leg.baseFemur + leg.side * walkLift + crouchFemur + airFemur;
      leg.knee.rotation.z =
        leg.baseKnee + leg.side * (-walkLift * 0.45) + crouchKnee + airKnee;
    }
  }
}
