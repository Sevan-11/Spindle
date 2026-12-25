import {
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { createSpindleFurTextures } from './spindleFurTextures.js';

const _up = new Vector3(0, 1, 0);
const _tmpQuat = new Quaternion();

function _makeShadowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
    g.addColorStop(0, 'rgba(24, 15, 10, 0.68)');
    g.addColorStop(0.45, 'rgba(34, 22, 14, 0.34)');
    g.addColorStop(0.8, 'rgba(42, 28, 18, 0.10)');
    g.addColorStop(1, 'rgba(42, 28, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(c);
}

/** Builds a smooth organically tapered limb segment along +Y from 0..length. */
function _createTaperedLimbGeo(length, rStart, rMid, rEnd, radialSegs = 8) {
  const pts = [
    new Vector2(Math.max(0.002, rStart * 0.65), 0),
    new Vector2(rStart, length * 0.08),
    new Vector2(rMid, length * 0.44),
    new Vector2((rMid + rEnd) * 0.54, length * 0.78),
    new Vector2(rEnd, length * 0.96),
    new Vector2(Math.max(0.002, rEnd * 0.55), length),
  ];
  return new LatheGeometry(pts, radialSegs);
}

/** Builds a plump pear-shaped abdomen profile along Z (+Z rear spinnerets, -Z petiole). */
function _createEyeCatchlightGeo(radius) {
  return new SphereGeometry(radius * 1.03, 12, 10, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.12, Math.PI * 0.72);
}

export class HeroSpindle {
  constructor() {
    this.root = new Group();
    this.root.name = 'HeroSpindle';
    this.bodyGroup = new Group();
    this.root.add(this.bodyGroup);

    const tex = createSpindleFurTextures();
    this._textures = tex;

    // Velvety dark espresso coat with warm taupe sheen matching the reference turnaround sheet
    const headMat = new MeshPhysicalMaterial({
      color: tex ? 0xffffff : 0x463022,
      map: tex ? tex.headMap : null,
      bumpMap: tex ? tex.abdomenBump : null,
      bumpScale: 0.0032,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.62,
      sheenColor: new Color(0xc49f78),
      envMapIntensity: 0.42,
    });
    const abdomenMat = new MeshPhysicalMaterial({
      color: tex ? 0xffffff : 0x2f1e14,
      map: tex ? tex.abdomenMap : null,
      bumpMap: tex ? tex.abdomenBump : null,
      bumpScale: 0.004,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.48,
      sheenRoughness: 0.65,
      sheenColor: new Color(0xcba882),
      envMapIntensity: 0.38,
    });
    const legMat = new MeshPhysicalMaterial({
      color: tex ? 0xffffff : 0x312016,
      map: tex ? tex.legMap : null,
      bumpMap: tex ? tex.abdomenBump : null,
      bumpScale: 0.0025,
      roughness: 0.9,
      metalness: 0.01,
      sheen: 0.85,
      sheenRoughness: 0.62,
      sheenColor: new Color(0xb9916d),
      envMapIntensity: 0.45,
    });
    const kneeMat = new MeshPhysicalMaterial({
      color: 0x3c291d,
      roughness: 0.88,
      metalness: 0.01,
      sheen: 0.82,
      sheenRoughness: 0.6,
      sheenColor: new Color(0xc4a07a),
      envMapIntensity: 0.42,
    });
    const clawMat = new MeshStandardMaterial({ color: 0x1a110b, roughness: 0.48, metalness: 0.1 });
    const palpMat = new MeshPhysicalMaterial({
      color: tex ? 0xffffff : 0xeed9ae,
      map: tex ? tex.palpMap : null,
      roughness: 0.96,
      metalness: 0.0,
      sheen: 1.0,
      sheenRoughness: 0.5,
      sheenColor: new Color(0xfff1d6),
      envMapIntensity: 0.42,
    });
    const cheliceraMat = new MeshPhysicalMaterial({
      color: 0x1b110c,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.45,
    });
    const eyeSocketMat = new MeshStandardMaterial({ color: 0x150d09, roughness: 0.88, metalness: 0.0 });
    const eyeMat = new MeshPhysicalMaterial({
      color: 0x020203,
      roughness: 0.02,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 0.52,
    });
    const eyeGlintMat = new MeshBasicMaterial({
      color: 0xfffdf5,
      map: tex ? tex.eyeGlintMap : null,
      transparent: true,
      opacity: tex ? 0.92 : 0.82,
      depthWrite: false,
    });
    const hairMat = new MeshStandardMaterial({
      color: 0x4d3626,
      roughness: 0.96,
      metalness: 0.0,
    });

    // Soft translucent feathered fur-shell halo (eliminates jagged alphaTest silhouette stippling!)
    const abdShellMats = tex
      ? tex.shellAlphas.map(
          (alphaMap, i) =>
            new MeshStandardMaterial({
              color: new Color(0xffffff).lerp(new Color(0xd8b892), 0.16 + i * 0.14),
              map: tex.abdomenMap,
              alphaMap,
              transparent: true,
              opacity: 0.26 - i * 0.065,
              depthWrite: false,
              roughness: 0.97,
              metalness: 0.0,
            }),
        )
      : [];
    const headShellMats = tex
      ? tex.shellAlphas.map(
          (alphaMap, i) =>
            new MeshStandardMaterial({
              color: new Color(0xffffff).lerp(new Color(0xdec09c), 0.16 + i * 0.14),
              map: tex.headMap,
              alphaMap,
              transparent: true,
              opacity: 0.26 - i * 0.065,
              depthWrite: false,
              roughness: 0.97,
              metalness: 0.0,
            }),
        )
      : [];
    const palpShellMats = tex
      ? tex.shellAlphas.slice(0, 2).map(
          (alphaMap, i) =>
            new MeshStandardMaterial({
              color: i === 0 ? 0xf2dfc0 : 0xfff2dc,
              map: tex.palpMap,
              alphaMap,
              transparent: true,
              opacity: 0.34 - i * 0.12,
              depthWrite: false,
              roughness: 0.98,
              metalness: 0.0,
            }),
        )
      : [];

    // Register every unique material with its baseline transparency state for safe camera fade
    this._materialStates = [];
    const trackMat = (mat) => {
      if (!mat) return mat;
      if (!this._materialStates.some((s) => s.mat === mat)) {
        this._materialStates.push({
          mat,
          origTransparent: Boolean(mat.transparent),
          origOpacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
          origDepthWrite: Boolean(mat.depthWrite),
        });
      }
      return mat;
    };
    [
      headMat,
      abdomenMat,
      legMat,
      kneeMat,
      clawMat,
      palpMat,
      cheliceraMat,
      eyeSocketMat,
      eyeMat,
      eyeGlintMat,
      hairMat,
      ...abdShellMats,
      ...headShellMats,
      ...palpShellMats,
    ].forEach(trackMat);

    // -----------------------------------------------------------------------
    // 1. Compact Rounded Cephalothorax (Head, local -Z = forward)
    // -----------------------------------------------------------------------
    const headGroup = new Group();
    headGroup.name = 'SpindleCephalothorax';
    headGroup.position.set(0, 0.155, -0.072);
    this.bodyGroup.add(headGroup);

    const headGeo = new SphereGeometry(0.118, 22, 18);
    const headMesh = new Mesh(headGeo, headMat);
    headMesh.scale.set(1.1, 0.88, 1.06);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);

    for (let i = 0; i < headShellMats.length; i++) {
      const shell = new Mesh(headGeo, headShellMats[i]);
      const sc = 1.022 + i * 0.022;
      shell.scale.set(1.1 * sc, 0.88 * sc, 1.06 * sc);
      headGroup.add(shell);
    }

    // Soft tiny pedicel bridge joining head to plump abdomen
    const pedicel = new Mesh(new CylinderGeometry(0.056, 0.068, 0.075, 10), abdomenMat);
    pedicel.rotation.x = Math.PI * 0.5;
    pedicel.position.set(0, 0.132, 0.02);
    this.bodyGroup.add(pedicel);

    // -----------------------------------------------------------------------
    // 2. Plump Pear-Shaped Abdomen (+Z rear) with Seamless Cream Markings + Fur Shells
    // -----------------------------------------------------------------------
    this.abdomenGroup = new Group();
    this.abdomenGroup.name = 'SpindleAbdomen';
    this.abdomenGroup.position.set(0, 0.178, 0.132);
    this.bodyGroup.add(this.abdomenGroup);

    const abdGeo = new SphereGeometry(0.146, 28, 22);
    const abdMesh = new Mesh(abdGeo, abdomenMat);
    abdMesh.scale.set(1.06, 0.94, 1.24);
    abdMesh.castShadow = true;
    abdMesh.receiveShadow = true;
    this.abdomenGroup.add(abdMesh);

    for (let i = 0; i < abdShellMats.length; i++) {
      const shell = new Mesh(abdGeo, abdShellMats[i]);
      const sc = 1.02 + i * 0.02;
      shell.scale.set(1.06 * sc, 0.94 * sc, 1.24 * sc);
      this.abdomenGroup.add(shell);
    }

    // Subtle dark rear spinneret tufts framing silk anchor node
    for (const side of [-1, 1]) {
      const spin = new Mesh(new ConeGeometry(0.015, 0.042, 7), hairMat);
      spin.rotation.x = Math.PI * 0.55;
      spin.rotation.z = side * -0.18;
      spin.position.set(side * 0.018, -0.028, 0.176);
      this.abdomenGroup.add(spin);
    }
    this.spinneretNode = new Group();
    this.spinneretNode.position.set(0, -0.025, 0.185);
    this.abdomenGroup.add(this.spinneretNode);

    // -----------------------------------------------------------------------
    // 3. Signature Jumping-Spider Eye Cluster (6 glossy obsidian eyes + window catchlights)
    // -----------------------------------------------------------------------
    const ameGeo = new SphereGeometry(0.045, 20, 16);
    const aleGeo = new SphereGeometry(0.024, 16, 12);
    const pleGeo = new SphereGeometry(0.0125, 12, 10);
    const socketGeo = new TorusGeometry(0.046, 0.0055, 8, 20);
    const ameGlintGeo = _createEyeCatchlightGeo(0.045);
    const aleGlintGeo = _createEyeCatchlightGeo(0.024);

    for (const side of [-1, 1]) {
      // Large Principal Anterior Median Eye (AME)
      const ame = new Mesh(ameGeo, eyeMat);
      ame.position.set(side * 0.044, 0.168, -0.168);
      const ameSocket = new Mesh(socketGeo, eyeSocketMat);
      ameSocket.position.set(side * 0.044, 0.168, -0.163);
      ameSocket.rotation.y = side * -0.22;
      const ameGlint = new Mesh(ameGlintGeo, eyeGlintMat);
      ameGlint.position.copy(ame.position);
      ameGlint.rotation.y = Math.PI + side * -0.18;

      // Medium Anterior Lateral Eye (ALE)
      const ale = new Mesh(aleGeo, eyeMat);
      ale.position.set(side * 0.098, 0.176, -0.136);
      const aleGlint = new Mesh(aleGlintGeo, eyeGlintMat);
      aleGlint.position.copy(ale.position);
      aleGlint.rotation.y = Math.PI + side * -0.45;

      // Small Posterior Lateral Eye (PLE) along upper-side brow ridge
      const ple = new Mesh(pleGeo, eyeMat);
      ple.position.set(side * 0.114, 0.205, -0.072);

      // Tiny glossy chelicera tucked under principal eyes
      const chelicera = new Mesh(new SphereGeometry(0.026, 12, 10), cheliceraMat);
      chelicera.scale.set(0.88, 1.18, 0.85);
      chelicera.position.set(side * 0.022, 0.106, -0.176);

      this.bodyGroup.add(ame, ameSocket, ameGlint, ale, aleGlint, ple, chelicera);
    }

    // Fine fuzzy brow-tuft hairs framing the top silhouette of the head
    const browHairGeo = new ConeGeometry(0.0055, 0.032, 4);
    for (let i = -4; i <= 4; i++) {
      const ang = i * 0.24;
      const tuft = new Mesh(browHairGeo, hairMat);
      tuft.position.set(Math.sin(ang) * 0.098, 0.228 - Math.abs(i) * 0.006, -0.118 + Math.abs(i) * 0.012);
      tuft.rotation.z = -ang * 0.85;
      tuft.rotation.x = 0.22;
      this.bodyGroup.add(tuft);
    }

    // -----------------------------------------------------------------------
    // 4. Iconic Fluffy Buttercream Pedipalps (tucked cleanly below the eyes, zero open caps!)
    // -----------------------------------------------------------------------
    this.palps = [];
    const palpStemGeo = new SphereGeometry(0.019, 10, 8);
    const palpClubGeo = new SphereGeometry(0.026, 14, 12);
    const palpHairGeo = new ConeGeometry(0.005, 0.02, 4);
    for (const side of [-1, 1]) {
      const palpPivot = new Group();
      palpPivot.position.set(side * 0.048, 0.098, -0.172);

      const baseSeg = new Mesh(palpStemGeo, cheliceraMat);
      baseSeg.scale.set(0.85, 0.85, 1.35);
      baseSeg.position.set(0, 0.002, 0.008);
      palpPivot.add(baseSeg);

      const paw = new Mesh(palpClubGeo, palpMat);
      paw.scale.set(0.95, 1.04, 1.2);
      paw.position.set(side * -0.014, -0.014, -0.026);
      paw.castShadow = true;
      palpPivot.add(paw);

      // Fluffy cream outer fur shells on pedipalp paw
      for (let i = 0; i < palpShellMats.length; i++) {
        const ps = new Mesh(palpClubGeo, palpShellMats[i]);
        const sc = 1.08 + i * 0.11;
        ps.scale.set(0.96 * sc, 1.02 * sc, 1.18 * sc);
        ps.position.copy(paw.position);
        palpPivot.add(ps);
      }

      // Soft radiating bristle puffs around tip for fluffy reference silhouette
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const puff = new Mesh(palpHairGeo, palpMat);
        puff.position.set(
          paw.position.x + Math.cos(a) * 0.019,
          paw.position.y + Math.sin(a) * 0.019,
          paw.position.z - 0.014,
        );
        puff.rotation.x = -Math.PI * 0.45 + Math.sin(a) * 0.35;
        puff.rotation.z = -Math.cos(a) * 0.45;
        palpPivot.add(puff);
      }

      this.bodyGroup.add(palpPivot);
      this.palps.push({ pivot: palpPivot, side });
    }

    // -----------------------------------------------------------------------
    // 5. 8 Articulated Sculpted Fuzzy Legs (analytically grounded onto y = 0)
    // -----------------------------------------------------------------------
    this.legs = [];
    const coxaGeo = new SphereGeometry(0.022, 8, 7);
    const kneeGeo = new SphereGeometry(0.015, 10, 8);
    const bristleGeo = new ConeGeometry(0.0038, 0.02, 4);

    // Front pair reaches slightly forward & wide, rear pair stretches gracefully behind
    const legSpecs = [
      { z: -0.102, yaw: 0.68, hipY: 0.126, femurLen: 0.148, femurPitch: 0.56, kneeDropAngle: 1.02, phase: 0, thick: 0.96 },
      { z: -0.056, yaw: 0.24, hipY: 0.126, femurLen: 0.15, femurPitch: 0.52, kneeDropAngle: 1.0, phase: Math.PI, thick: 0.92 },
      { z: -0.008, yaw: -0.22, hipY: 0.126, femurLen: 0.152, femurPitch: 0.5, kneeDropAngle: 0.98, phase: 0, thick: 0.88 },
      { z: 0.04, yaw: -0.68, hipY: 0.126, femurLen: 0.164, femurPitch: 0.54, kneeDropAngle: 1.0, phase: Math.PI, thick: 0.94 },
    ];

    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const spec = legSpecs[i];
        const kneeWorldY = spec.hipY + Math.sin(spec.femurPitch) * spec.femurLen;
        // Exact analytical lower-leg length so tarsus tip sits flush at y = 0.000
        const tibiaLen = Math.max(0.14, kneeWorldY / Math.sin(spec.kneeDropAngle));
        const totalLowerRot = spec.femurPitch + spec.kneeDropAngle;

        const hip = new Group();
        hip.position.set(side * 0.088, spec.hipY, spec.z);
        hip.rotation.y = side * spec.yaw;

        const coxa = new Mesh(coxaGeo, kneeMat);
        hip.add(coxa);

        // Femur segment rotates around Z so +X extends outward & upward
        const femurPivot = new Group();
        femurPivot.rotation.z = side * spec.femurPitch;
        const femurGeo = _createTaperedLimbGeo(
          spec.femurLen,
          0.017 * spec.thick,
          0.023 * spec.thick,
          0.014 * spec.thick,
          9,
        );
        const femur = new Mesh(femurGeo, legMat);
        femur.rotation.z = side * -Math.PI * 0.5;
        femur.castShadow = true;
        femurPivot.add(femur);

        // Fine fuzzy leg bristles along femur
        for (let b = 1; b <= 3; b++) {
          const frac = b / 4;
          for (const dirY of [-1, 1]) {
            const br = new Mesh(bristleGeo, hairMat);
            br.position.set(side * spec.femurLen * frac, dirY * 0.014, (b % 2 === 0 ? 1 : -1) * 0.008);
            br.rotation.z = dirY > 0 ? side * -0.45 : Math.PI + side * 0.45;
            femurPivot.add(br);
          }
        }

        // Sleek rounded knee patella cap
        const knee = new Group();
        knee.position.x = side * spec.femurLen;
        knee.rotation.z = side * -totalLowerRot;
        const kneeBall = new Mesh(kneeGeo, kneeMat);
        kneeBall.scale.setScalar(spec.thick);
        knee.add(kneeBall);

        // Tapered tibia -> slender metatarsus -> tiny curved claw
        const lowerGeo = _createTaperedLimbGeo(
          tibiaLen * 0.94,
          0.015 * spec.thick,
          0.0115 * spec.thick,
          0.0068,
          8,
        );
        const tibia = new Mesh(lowerGeo, legMat);
        tibia.rotation.z = side * -Math.PI * 0.5;
        tibia.castShadow = true;
        knee.add(tibia);

        // Subtle joint ring accent midway down lower leg
        const midBand = new Mesh(new SphereGeometry(0.0105 * spec.thick, 7, 6), kneeMat);
        midBand.position.x = side * tibiaLen * 0.48;
        knee.add(midBand);

        // Lower-leg bristles
        for (let b = 1; b <= 2; b++) {
          const br = new Mesh(bristleGeo, hairMat);
          br.scale.setScalar(0.8);
          br.position.set(side * tibiaLen * (b * 0.3), 0.01, (b === 1 ? 1 : -1) * 0.006);
          br.rotation.z = side * -0.55;
          knee.add(br);
        }

        // Tiny grounded claw foot tip seated flush at y = 0
        const foot = new Mesh(new SphereGeometry(0.0082, 7, 6), clawMat);
        foot.scale.set(1.25, 0.72, 0.95);
        foot.position.x = side * tibiaLen * 0.97;
        knee.add(foot);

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
          baseKnee: side * -totalLowerRot,
          phase: spec.phase + (side < 0 ? Math.PI : 0),
        });
      }
    }

    // Rich warm-umber grounded contact shadow matching sunlit tabletop reference
    const shadowTex = _makeShadowTexture();
    const shadowMat = new MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: DoubleSide,
    });
    this.shadowMesh = new Mesh(new PlaneGeometry(0.76, 0.78), shadowMat);
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.renderOrder = 2;

    this._time = 0;
    this._walkPhase = 0;
    this._landPulse = 0;
    this._airBlend = 0;
    this._crouchBlend = 0;
  }

  /**
   * Adjusts Spindle's visual opacity cleanly while preserving alpha-tested fur shells
   * and transparent eye catchlights when restoring back to 1.0.
   */
  setOpacity(alpha = 1) {
    const clamped = Math.max(0.14, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
    const fading = clamped < 0.995;
    for (let i = 0; i < this._materialStates.length; i++) {
      const s = this._materialStates[i];
      const mat = s.mat;
      const nextTransparent = fading ? true : s.origTransparent;
      const nextDepthWrite = fading ? false : s.origDepthWrite;
      if (mat.transparent !== nextTransparent || mat.depthWrite !== nextDepthWrite) {
        mat.transparent = nextTransparent;
        mat.depthWrite = nextDepthWrite;
        mat.needsUpdate = true;
      }
      mat.opacity = s.origOpacity * clamped;
    }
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
      this.shadowMesh.position.copy(spiderPos).addScaledVector(surfaceNormal, 0.012);
      _tmpQuat.setFromUnitVectors(_up, surfaceNormal);
      this.shadowMesh.quaternion.copy(_tmpQuat);
      this.shadowMesh.rotateX(-Math.PI * 0.5);
      this.shadowMesh.scale.setScalar(1.0);
      this.shadowMesh.material.opacity = 0.62;
      return;
    }
    if (belowHit && Number.isFinite(belowHit.y)) {
      const h = Math.max(0, spiderPos.y - belowHit.y);
      const fade = Math.max(0.12, 1 - h / 14);
      this.shadowMesh.visible = true;
      this.shadowMesh.position.set(spiderPos.x, belowHit.y + 0.015, spiderPos.z);
      this.shadowMesh.rotation.set(-Math.PI * 0.5, 0, 0);
      this.shadowMesh.scale.setScalar(0.55 + 0.55 * fade);
      this.shadowMesh.material.opacity = 0.54 * fade;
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

    const moveBlend = isGrounded ? Math.min(1, speed / 1.4) : 0;
    const cadence = isSprinting ? 4.4 : 3.2;
    this._walkPhase += stepDt * (speed * cadence);

    // Gentle living breath + landing squash + pounce crouch
    const breath = Math.sin(this._time * 2.6) * 0.008 * (1 - moveBlend);
    const squash = this._landPulse * 0.036;
    this.abdomenGroup.position.y = 0.178 + breath - squash - this._crouchBlend * 0.03;
    this.abdomenGroup.rotation.x = Math.sin(this._walkPhase * 2) * 0.038 * moveBlend + this._crouchBlend * 0.2;

    // Adorable periodic pedipalp wiggle when idle, tucked neatly during pounce aim
    const wigglePulse = Math.max(0, Math.sin(this._time * 0.85) - 0.55) * 2.2;
    for (let i = 0; i < this.palps.length; i++) {
      const p = this.palps[i];
      const wiggle = Math.sin(this._time * 10.5 + p.side) * 0.2 * wigglePulse * (1 - this._crouchBlend);
      p.pivot.rotation.x = 0.28 * this._crouchBlend + wiggle + 0.16 * this._airBlend;
      p.pivot.rotation.y = p.side * (-0.08 + 0.22 * this._crouchBlend);
    }

    // 8 articulated legs: alternating jumping-spider gait, coiled crouch, or airborne/swing reach
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i];
      const wave = Math.sin(this._walkPhase + leg.phase);
      const lift = Math.max(0, Math.cos(this._walkPhase + leg.phase));

      const walkYaw = wave * 0.24 * moveBlend;
      const walkLift = lift * 0.28 * moveBlend;

      const crouchFemur = leg.side * 0.2 * this._crouchBlend;
      const crouchKnee = leg.side * -0.2 * this._crouchBlend;

      const isFront = leg.index === 0;
      const airYaw = isFront ? leg.side * 0.36 * this._airBlend : leg.side * -0.18 * this._airBlend;
      const airFemur = isFront ? leg.side * 0.44 * this._airBlend : leg.side * -0.22 * this._airBlend;
      const airKnee = isFront ? leg.side * 0.46 * this._airBlend : leg.side * 0.3 * this._airBlend;

      leg.hip.rotation.y = leg.baseYaw + walkYaw + airYaw;
      leg.femurPivot.rotation.z =
        leg.baseFemur + leg.side * walkLift + crouchFemur + airFemur;
      leg.knee.rotation.z =
        leg.baseKnee + leg.side * (-walkLift * 0.42) + crouchKnee + airKnee;
    }
  }
}
