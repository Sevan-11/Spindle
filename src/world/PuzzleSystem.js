import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  Raycaster,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  BLOCK_FRICTION,
  BLOCK_GRAVITY,
  BLOCK_PULL_IMPULSE,
  BLOCK_PULL_UP_LIFT,
  BLOCK_PUSH_SPEED,
  BRIDGE_COLLIDER_WIDTH,
  COLLECTIBLE_BOB_AMP,
  COLLECTIBLE_BOB_SPEED,
  COLLECTIBLE_RADIUS,
  COLLECTIBLE_SPIN_SPEED,
  PUZZLE_PULL_RANGE,
} from '../config/constants.js';
import { getStorybookMaterials } from '../render/watercolorToolkit.js';

const _v1 = new Vector3();
const _v2 = new Vector3();
const _v3 = new Vector3();
const _up = new Vector3(0, 1, 0);
const _quat = new Quaternion();
const _ndc = new Vector2();
const _raycaster = new Raycaster();
const _gateBox = new Box3();
const _PULL_NDC_OFFSETS = [
  [0, 0],
  [0.035, 0],
  [-0.035, 0],
  [0, 0.035],
  [0, -0.035],
];

export class PuzzleSystem {
  constructor(scene, collisionWorld) {
    this.scene = scene;
    this.collisionWorld = collisionWorld;
    this.root = new Group();
    this.root.name = 'PuzzleSystem';
    this.scene.add(this.root);

    this.blocks = [];
    this.plates = [];
    this.levers = [];
    this.gates = [];
    this.collectibles = [];
    this.collectedCount = 0;
    this.onCollect = null;
    this._time = 0;
    this._pullMeshes = [];
    this._baseInteractables = [];
    this._interactables = [];
    this._links = [];

    // Diegetic toolkit-driven shared materials (zero flat neon/laser shaders outside Focus Mode)
    const sb = getStorybookMaterials();
    this._sb = sb;
    this._blockMat = sb.agedBrass;
    this._plateRimMat = sb.darkIron;
    this._leverBaseMat = sb.darkIron;
    this._gateMat = sb.oakWood;
    this._collectibleOrbGeo = new SphereGeometry(0.22, 12, 10);
    this._collectibleHaloGeo = new TorusGeometry(0.32, 0.025, 6, 18);
    this._pipGeo = new OctahedronGeometry(0.11, 0);
    this._pipDimMat = sb.darkIron;
    this._pipLitMat = sb.agedBrass;

    // Temporary pull silk flash thread (~0.22s, delicate warm ivory spider silk)
    const flashGeo = new CylinderGeometry(0.011, 0.011, 1, 6, 1, true);
    this._flashMat = new MeshBasicMaterial({
      color: 0xf6eedb,
      transparent: true,
      opacity: 0.9,
    });
    this._flashMesh = new Mesh(flashGeo, this._flashMat);
    this._flashMesh.visible = false;
    this._flashMesh.frustumCulled = false;
    this.root.add(this._flashMesh);
    this._flashTimer = 0;
    this._flashFrom = new Vector3();
    this._flashTo = new Vector3();
  }

  addPhysicsBlock({
    x,
    y,
    z,
    size = 0.55,
    material = null,
    visualChild = null,
    held = false,
    releasePos = null,
    releaseVel = null,
    releasedRespawnPos = null,
  }) {
    const proxyMat = visualChild
      ? new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      : material || this._blockMat;
    const mesh = new Mesh(new BoxGeometry(size, size, size), proxyMat);
    mesh.position.set(x, y, z);
    if (visualChild) {
      visualChild.position.y = -size * 0.5;
      visualChild.traverse((child) => {
        child.userData = child.userData || {};
        child.userData.noCameraOcclude = true;
      });
      mesh.add(visualChild);
    }
    this.root.add(mesh);

    const isHeld = Boolean(held);
    const block = {
      type: 'block',
      mesh,
      visualChild,
      size,
      radius: size * 0.5,
      spawnPos: new Vector3(x, y, z),
      respawnPos: new Vector3(x, y, z),
      releasedRespawnPos: releasedRespawnPos ? releasedRespawnPos.clone() : null,
      releasePos: releasePos ? releasePos.clone() : null,
      releaseVel: releaseVel ? releaseVel.clone() : null,
      initiallyHeld: isHeld,
      held: isHeld,
      pos: new Vector3(x, y, z),
      vel: new Vector3(),
      grounded: false,
      interactable: { mesh, type: 'block', isActive: false },
      release(override = null) {
        if (!this.held) return false;
        this.held = false;
        const nextPos = override?.pos || this.releasePos;
        const nextVel = override?.vel || this.releaseVel;
        if (nextPos) {
          this.pos.copy(nextPos);
          this.mesh.position.copy(nextPos);
        }
        if (nextVel) {
          this.vel.copy(nextVel);
        } else {
          this.vel.set(0, 0, 0);
        }
        if (this.releasedRespawnPos) {
          this.respawnPos.copy(this.releasedRespawnPos);
        } else if (nextPos) {
          this.respawnPos.copy(nextPos);
        }
        this.grounded = false;
        return true;
      },
    };
    mesh.userData.puzzleType = 'block';
    mesh.userData.puzzleRef = block;
    this.blocks.push(block);
    this._pullMeshes.push(mesh);
    this._baseInteractables.push(block.interactable);
    return block;
  }

  addPressurePlate({
    x,
    y,
    z,
    width = 1.0,
    shape = 'box',
    mode = 'momentary',
    targets = [],
    padMaterial = null,
    requiredBlocks = 1,
    allowSpiderWeight = true,
  }) {
    const group = new Group();
    group.position.set(x, y, z);
    const padMat = (padMaterial || this._sb.agedBrass).clone();
    padMat.color.setHex(0xc8a468);
    if (padMat.emissive) {
      padMat.emissive.setHex(0x000000);
      padMat.emissiveIntensity = 0;
    }

    let pad;
    if (shape === 'circle') {
      // Sculpted circular brass pan liner nestled seamlessly inside a round balance dish
      const radius = width * 0.5;
      const rim = new Mesh(
        new CylinderGeometry(radius + 0.04, radius + 0.05, 0.03, 24),
        this._plateRimMat,
      );
      rim.position.y = 0.012;
      pad = new Mesh(new CylinderGeometry(radius, radius * 0.98, 0.045, 24), padMat);
      pad.position.y = 0.032;
      const engravedRing = new Mesh(
        new TorusGeometry(radius * 0.72, 0.018, 8, 24),
        this._sb.agedBrass,
      );
      engravedRing.rotation.x = Math.PI * 0.5;
      engravedRing.position.y = 0.024;
      pad.add(engravedRing);
      group.add(rim, pad);
    } else {
      const rim = new Mesh(
        new BoxGeometry(width + 0.16, 0.04, width + 0.16),
        this._plateRimMat,
      );
      rim.position.y = 0.02;
      pad = new Mesh(new BoxGeometry(width, 0.08, width), padMat);
      pad.position.y = 0.05;
      group.add(rim, pad);
    }
    this.root.add(group);

    const safeRequired = Math.max(1, Math.floor(requiredBlocks || 1));
    const plate = {
      type: 'plate',
      shape,
      group,
      mesh: pad,
      padMat,
      basePadY: shape === 'circle' ? 0.032 : 0.05,
      pos: new Vector3(x, y, z),
      width,
      mode,
      requiredBlocks: safeRequired,
      allowSpiderWeight: Boolean(allowSpiderWeight),
      activeBlockCount: 0,
      progress: 0,
      active: false,
      targets: [],
      interactable: { mesh: pad, type: 'plate', isActive: false },
    };
    this.plates.push(plate);
    this._baseInteractables.push(plate.interactable);
    for (let i = 0; i < targets.length; i++) {
      this.link(plate, targets[i]);
    }
    return plate;
  }

  addPullLever({
    x,
    y,
    z,
    facing = new Vector3(1, 0, 0),
    targets = [],
    baseMaterial = null,
    armMaterial = null,
    workshopStyle = true,
    locked = false,
    unlockSources = [],
    lockBoltMesh = null,
    lockBoltRetractOffset = null,
    lockDuration = 0.8,
    oneShot = false,
    onActivate = null,
  }) {
    const group = new Group();
    group.position.set(x, y, z);
    _v1.copy(facing).normalize();
    if (_v1.lengthSq() > 1e-4) {
      _quat.setFromUnitVectors(_v2.set(0, 0, 1), _v1);
      group.quaternion.copy(_quat);
    }

    const ironMat = baseMaterial || this._leverBaseMat;
    const armMat = (armMaterial || this._sb.agedBrass).clone();
    if (armMat.emissive) {
      armMat.emissive.setHex(0x2d1e08);
      armMat.emissiveIntensity = 0.12;
    }

    // Sculpted Victorian cast-iron escutcheon backplate with brass inlay trim, rivets, and guide slot
    const escutcheon = new Group();
    const backPlate = new Mesh(new BoxGeometry(0.5, 0.72, 0.08), ironMat);
    const brassTrim = new Mesh(new BoxGeometry(0.4, 0.6, 0.045), this._sb.agedBrass);
    brassTrim.position.z = 0.035;
    const slotRecess = new Mesh(new BoxGeometry(0.14, 0.44, 0.05), ironMat);
    slotRecess.position.z = 0.045;
    const topArch = new Mesh(new CylinderGeometry(0.24, 0.24, 0.08, 12), ironMat);
    topArch.rotation.x = Math.PI * 0.5;
    topArch.position.set(0, 0.36, 0);
    const botArch = new Mesh(new CylinderGeometry(0.24, 0.24, 0.08, 12), ironMat);
    botArch.rotation.x = Math.PI * 0.5;
    botArch.position.set(0, -0.36, 0);
    escutcheon.add(backPlate, brassTrim, slotRecess, topArch, botArch);

    // 4 burnished brass corner mounting rivets
    const rivetGeo = new SphereGeometry(0.032, 8, 6);
    for (const [rx, ry] of [[-0.17, 0.27], [0.17, 0.27], [-0.17, -0.27], [0.17, -0.27]]) {
      const rivet = new Mesh(rivetGeo, this._sb.agedBrass);
      rivet.position.set(rx, ry, 0.058);
      escutcheon.add(rivet);
    }

    // Side pivot cheek flanges housing the brass axle
    for (const sx of [-0.095, 0.095]) {
      const cheek = new Mesh(new BoxGeometry(0.045, 0.2, 0.16), ironMat);
      cheek.position.set(sx, 0, 0.08);
      escutcheon.add(cheek);
    }
    const axlePin = new Mesh(new CylinderGeometry(0.038, 0.038, 0.26, 10), armMat);
    axlePin.rotation.z = Math.PI * 0.5;
    axlePin.position.set(0, 0, 0.11);
    escutcheon.add(axlePin);

    const pivot = new Group();
    pivot.position.set(0, 0, 0.11);
    pivot.rotation.x = -0.55;

    // Turned brass hub collar + contoured tapered lever arm + decorative bead + double-bevel pull ring
    const collar = new Mesh(new CylinderGeometry(0.082, 0.095, 0.11, 12), armMat);
    collar.rotation.z = Math.PI * 0.5;
    const arm = new Mesh(new CylinderGeometry(0.036, 0.054, 0.58, 12), armMat);
    arm.position.set(0, 0.27, 0.11);
    arm.rotation.x = 0.38;
    const neckBead = new Mesh(new SphereGeometry(0.068, 10, 8), armMat);
    neckBead.position.set(0, 0.52, 0.21);
    const ring = new Mesh(new TorusGeometry(0.175, 0.042, 10, 20), armMat);
    ring.position.set(0, 0.67, 0.27);
    const ringAccent = new Mesh(new TorusGeometry(0.125, 0.016, 8, 18), ironMat);
    ringAccent.position.set(0, 0.67, 0.27);
    const ringFinial = new Mesh(new SphereGeometry(0.046, 8, 6), armMat);
    ringFinial.position.set(0, 0.86, 0.31);
    pivot.add(collar, arm, neckBead, ring, ringAccent, ringFinial);

    // Forgiving invisible hit sphere for comfortable mobile/ground aiming
    const hitMesh = new Mesh(
      new SphereGeometry(0.64, 8, 6),
      new MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.set(0, 0.22, 0.28);

    group.add(escutcheon, pivot, hitMesh);
    this.root.add(group);

    const isLocked = Boolean(locked);
    const lever = {
      type: 'lever',
      group,
      mesh: ring,
      hitMesh,
      pivot,
      armMat,
      workshopStyle: Boolean(workshopStyle),
      pos: new Vector3(x, y, z),
      active: false,
      oneShot: Boolean(oneShot),
      onActivate: typeof onActivate === 'function' ? onActivate : null,
      locked: isLocked,
      initiallyLocked: isLocked,
      unlockSources: Array.isArray(unlockSources) ? [...unlockSources] : [],
      unlockT: isLocked ? 0 : 1,
      lockDuration: Math.max(0.3, lockDuration || 0.8),
      lockBoltMesh: lockBoltMesh || null,
      lockBoltClosedPos: lockBoltMesh ? lockBoltMesh.position.clone() : null,
      lockBoltRetractOffset: lockBoltRetractOffset
        ? lockBoltRetractOffset.clone()
        : new Vector3(0, 1.1, 0),
      jamTimer: 0,
      animT: 0,
      targets: [],
      interactable: { mesh: ring, type: 'lever', isActive: false },
      setUnlocked(unlocked) {
        this.locked = !unlocked;
      },
    };
    hitMesh.userData.puzzleType = 'lever';
    hitMesh.userData.puzzleRef = lever;
    this.levers.push(lever);
    this._pullMeshes.push(hitMesh);
    this._baseInteractables.push(lever.interactable);
    for (let i = 0; i < targets.length; i++) {
      this.link(lever, targets[i]);
    }
    for (let i = 0; i < lever.unlockSources.length; i++) {
      const src = lever.unlockSources[i];
      if (src && src.mesh) {
        this._links.push({
          trigger: src,
          gate: lever,
          fromMesh: src.mesh,
          toMesh: lever.mesh,
          isActive: !!src.active,
        });
      }
    }
    return lever;
  }

  addMovingGate({
    x,
    y,
    z,
    w,
    h,
    d,
    openMode = 'slide',
    openDuration = 1.0,
    openOffsetY = null,
    openDirection = 1,
    hingeOffset = null,
    hingeAxis = 'y',
    openAngle = Math.PI * 0.54,
    requiredTriggers = null,
    requiredCollectibles = 0,
    material = null,
  }) {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material || this._gateMat);
    let pivot = null;
    if (openMode === 'hinge') {
      const hx = hingeOffset ? hingeOffset[0] : 0;
      const hy = hingeOffset ? hingeOffset[1] : 0;
      const hz = hingeOffset ? hingeOffset[2] : -d * 0.5;
      pivot = new Group();
      pivot.position.set(x + hx, y + hy, z + hz);
      mesh.position.set(-hx, -hy, -hz);
      pivot.add(mesh);
      this.root.add(pivot);
      pivot.updateMatrixWorld(true);
    } else {
      mesh.position.set(x, y, z);
      this.root.add(mesh);
      mesh.updateMatrixWorld(true);
    }

    const boxObj = {
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: y - h * 0.5,
      maxY: y + h * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      climbable: true,
      surfaceMaterial: 'metal',
      mesh,
    };
    const collider = this.collisionWorld.addBox(boxObj) || boxObj;
    this.collisionWorld.cameraOccluders.push(mesh);

    const pips = [];
    const pipCount =
      requiredTriggers && requiredTriggers.length > 1
        ? requiredTriggers.length
        : requiredCollectibles > 0
          ? requiredCollectibles
          : 0;
    if (pipCount > 0) {
      const alongX = w >= d;
      const span = Math.min((alongX ? w : d) * 0.72, pipCount * 0.52);
      const frameY = y + h * 0.5 + 0.18;
      for (let i = 0; i < pipCount; i++) {
        const t = pipCount === 1 ? 0 : i / (pipCount - 1) - 0.5;
        const pip = new Mesh(this._pipGeo, this._pipDimMat);
        pip.position.set(
          x + (alongX ? t * span : 0),
          frameY,
          z + (alongX ? 0 : t * span),
        );
        this.root.add(pip);
        pips.push(pip);
      }
    }

    const gate = {
      type: 'gate',
      openMode,
      openDuration: Math.max(0.4, openDuration),
      pivot,
      hingeAxis,
      openAngle,
      mesh,
      collider,
      closedY: y,
      halfH: h * 0.5,
      openOffsetY: openOffsetY !== null ? openOffsetY : h + 0.25,
      openDirection: openDirection < 0 ? -1 : 1,
      openT: 0,
      sources: [],
      requiredTriggers: requiredTriggers && requiredTriggers.length > 0 ? requiredTriggers : null,
      requiredCollectibles: requiredCollectibles > 0 ? requiredCollectibles : 0,
      pips,
      interactable: { mesh, type: 'gate', isActive: false },
    };
    if (gate.requiredTriggers) {
      for (let i = 0; i < gate.requiredTriggers.length; i++) {
        this.link(gate.requiredTriggers[i], gate);
      }
    }
    this.gates.push(gate);
    this._baseInteractables.push(gate.interactable);
    return gate;
  }

  addCollectible({ x, y, z, id = null, style = 'orb' }) {
    const group = new Group();
    group.position.set(x, y, z);
    const orbMat = new MeshStandardMaterial({
      color: 0xf7c148,
      emissive: 0xa46506,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.35,
      transparent: true,
      opacity: 1,
    });
    let orb;
    if (style === 'spool') {
      // Turned golden silk bobbin: cedar top/bottom flanges + luminous wound golden silk core
      const spoolGroup = new Group();
      const silkCore = new Mesh(new CylinderGeometry(0.145, 0.145, 0.34, 14), orbMat);
      const flangeMat = this._sb.cedarWood || orbMat;
      const topFlange = new Mesh(new CylinderGeometry(0.23, 0.21, 0.055, 14), flangeMat);
      topFlange.position.y = 0.18;
      const botFlange = new Mesh(new CylinderGeometry(0.21, 0.23, 0.055, 14), flangeMat);
      botFlange.position.y = -0.18;
      spoolGroup.add(silkCore, topFlange, botFlange);
      spoolGroup.rotation.z = 0.22;
      orb = spoolGroup;
    } else {
      orb = new Mesh(this._collectibleOrbGeo, orbMat);
    }

    const haloMat = new MeshBasicMaterial({
      color: 0xffe494,
      transparent: true,
      opacity: 0.55,
    });
    const halo = new Mesh(this._collectibleHaloGeo, haloMat);
    halo.rotation.x = Math.PI * 0.35;
    group.add(orb, halo);
    this.root.add(group);

    const item = {
      id: id || `collectible_${this.collectibles.length}`,
      style,
      type: 'collectible',
      group,
      orb,
      halo,
      orbMat,
      haloMat,
      basePos: new Vector3(x, y, z),
      collected: false,
      popTimer: 0,
      phase: this.collectibles.length * 0.9,
      interactable: { mesh: style === 'spool' ? group : orb, type: 'collectible', isActive: false },
    };
    this.collectibles.push(item);
    return item;
  }

  link(trigger, target) {
    if (!trigger || !target) return;
    if (!trigger.targets.includes(target)) trigger.targets.push(target);
    if (target.sources && !target.sources.includes(trigger)) {
      target.sources.push(trigger);
    }
    if (target.type === 'gate' && trigger.mesh && target.mesh) {
      for (let i = 0; i < this._links.length; i++) {
        if (this._links[i].trigger === trigger && this._links[i].gate === target) return;
      }
      this._links.push({
        trigger,
        gate: target,
        fromMesh: trigger.mesh,
        toMesh: target.mesh,
        isActive: !!trigger.active,
      });
    }
  }

  getLinks() {
    for (let i = 0; i < this._links.length; i++) {
      this._links[i].isActive = !!this._links[i].trigger.active;
    }
    return this._links;
  }

  getInteractables() {
    this._interactables.length = 0;
    for (let i = 0; i < this._baseInteractables.length; i++) {
      this._interactables.push(this._baseInteractables[i]);
    }
    for (let i = 0; i < this.collectibles.length; i++) {
      if (!this.collectibles[i].collected) {
        this._interactables.push(this.collectibles[i].interactable);
      }
    }
    return this._interactables;
  }

  findPullTarget(spiderPos, camera) {
    if (!spiderPos || !camera || this._pullMeshes.length === 0) return null;
    for (let k = 0; k < _PULL_NDC_OFFSETS.length; k++) {
      _ndc.set(_PULL_NDC_OFFSETS[k][0], _PULL_NDC_OFFSETS[k][1]);
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(this._pullMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        const ref = hit.object.userData.puzzleRef;
        const type = hit.object.userData.puzzleType;
        if (!ref || !type) continue;
        if (type === 'block' && ref.held) continue;
        if (type === 'lever' && ref.oneShot && ref.active) continue;
        const targetPos = ref.pos;
        const dist = spiderPos.distanceTo(targetPos);
        if (dist > PUZZLE_PULL_RANGE || dist < 0.35) continue;
        // Line-of-sight check from slightly above spider to target
        _v1.set(spiderPos.x, spiderPos.y + 0.25, spiderPos.z);
        _v2.subVectors(targetPos, _v1);
        const losLen = _v2.length();
        if (losLen > 0.5) {
          _v2.divideScalar(losLen);
          const wallHit = this.collisionWorld.raycastSurface(_v1, _v2, losLen - 0.55, 0);
          if (wallHit && wallHit.distance < losLen - 0.65) continue;
        }
        return { type, ref, point: targetPos };
      }
    }
    return null;
  }

  triggerPull(target, spiderPos) {
    if (!target || !target.ref || !spiderPos) return false;
    this._flashFrom.copy(spiderPos);
    this._flashTo.copy(target.point);
    this._flashTimer = 0.22;
    this._updateFlashMesh();

    if (target.type === 'lever') {
      const lev = target.ref;
      if (lev.locked) {
        lev.jamTimer = 0.42;
        return true;
      }
      if (lev.oneShot && lev.active) {
        return false;
      }
      lev.active = lev.oneShot ? true : !lev.active;
      if (lev.active && lev.onActivate) {
        lev.onActivate(lev);
      }
      return true;
    }
    if (target.type === 'block') {
      const blk = target.ref;
      if (blk.held) return false;
      _v1.set(spiderPos.x - blk.pos.x, 0, spiderPos.z - blk.pos.z);
      const len = _v1.length();
      if (len > 0.05) {
        _v1.divideScalar(len);
        blk.vel.x = _v1.x * BLOCK_PULL_IMPULSE;
        blk.vel.z = _v1.z * BLOCK_PULL_IMPULSE;
      }
      blk.vel.y = Math.max(blk.vel.y, BLOCK_PULL_UP_LIFT);
      blk.grounded = false;
      return true;
    }
    return false;
  }

  _updateFlashMesh() {
    if (this._flashTimer <= 0) {
      this._flashMesh.visible = false;
      return;
    }
    _v1.subVectors(this._flashTo, this._flashFrom);
    const len = _v1.length();
    if (len < 0.08) {
      this._flashMesh.visible = false;
      return;
    }
    _v2.addVectors(this._flashFrom, this._flashTo).multiplyScalar(0.5);
    _v1.divideScalar(len);
    _quat.setFromUnitVectors(_up, _v1);
    this._flashMesh.visible = true;
    this._flashMesh.position.copy(_v2);
    this._flashMesh.quaternion.copy(_quat);
    this._flashMesh.scale.set(1, len, 1);
    this._flashMat.opacity = Math.min(0.95, (this._flashTimer / 0.22) * 0.95);
  }

  _separateBlockFromSpider(b, spiderPos, stepDt, mode = 'post') {
    if (!spiderPos) return;
    const h = b.radius;
    const spiderR = 0.3;
    const sx = spiderPos.x;
    const sy = spiderPos.y + 0.14;
    const sz = spiderPos.z;

    const minX = b.pos.x - h;
    const maxX = b.pos.x + h;
    const minY = b.pos.y - h;
    const maxY = b.pos.y + h;
    const minZ = b.pos.z - h;
    const maxZ = b.pos.z + h;

    const cx = Math.max(minX, Math.min(maxX, sx));
    const cy = Math.max(minY, Math.min(maxY, sy));
    const cz = Math.max(minZ, Math.min(maxZ, sz));

    const dx = sx - cx;
    const dy = sy - cy;
    const dz = sz - cz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= spiderR * spiderR) return;

    // If Spindle is clearly above the top face of the block, lift cleanly onto top instead of lateral jitter
    if (sy >= maxY + 0.04 && dy > 0.05 && dx * dx + dz * dz < (spiderR * 0.85) ** 2) {
      const topTargetY = maxY + 0.13;
      if (spiderPos.y < topTargetY) {
        spiderPos.y = topTargetY;
      }
      return;
    }

    // Lateral separation direction from block -> spider
    let nx = 0;
    let nz = 0;
    let pen = 0;
    const hDistSq = dx * dx + dz * dz;
    if (hDistSq > 1e-6) {
      const hDist = Math.sqrt(hDistSq);
      nx = dx / hDist;
      nz = dz / hDist;
      const reqH = Math.sqrt(Math.max(0.01, spiderR * spiderR - dy * dy));
      pen = Math.max(0, reqH - hDist);
    } else {
      // Spider center is directly inside block X/Z footprint — eject out shallowest side toward spider
      const relX = sx - b.pos.x;
      const relZ = sz - b.pos.z;
      const penX = h + spiderR - Math.abs(relX);
      const penZ = h + spiderR - Math.abs(relZ);
      if (penX <= penZ) {
        nx = relX >= 0 ? 1 : -1;
        nz = 0;
        pen = penX;
      } else {
        nx = 0;
        nz = relZ >= 0 ? 1 : -1;
        pen = penZ;
      }
    }
    if (pen <= 1e-5) return;

    // Direction from spider -> block is (-nx, -nz)
    const bx = -nx;
    const bz = -nz;

    if (mode === 'push') {
      b.pos.x += bx * pen;
      b.pos.z += bz * pen;
      const pushDot = b.vel.x * bx + b.vel.z * bz;
      if (pushDot < 0) {
        b.vel.x -= bx * pushDot;
        b.vel.z -= bz * pushDot;
      } else if (pushDot < BLOCK_PUSH_SPEED) {
        b.vel.x += bx * (BLOCK_PUSH_SPEED - pushDot) * Math.min(1, stepDt * 14);
        b.vel.z += bz * (BLOCK_PUSH_SPEED - pushDot) * Math.min(1, stepDt * 14);
      }
    } else if (mode === 'settle') {
      // Prefer nudging Spindle smoothly aside as block settles onto a pressure plate
      spiderPos.x += nx * (pen + 0.015);
      spiderPos.z += nz * (pen + 0.015);
      this.collisionWorld.resolveHorizontalCollisions(spiderPos, 0.24, 0.24);
      // Re-verify residual overlap (e.g. if Spindle is pinned against a wall) and push block back if needed
      const rcx = Math.max(b.pos.x - h, Math.min(b.pos.x + h, spiderPos.x));
      const rcy = Math.max(b.pos.y - h, Math.min(b.pos.y + h, spiderPos.y + 0.14));
      const rcz = Math.max(b.pos.z - h, Math.min(b.pos.z + h, spiderPos.z));
      const rdx = spiderPos.x - rcx;
      const rdy = spiderPos.y + 0.14 - rcy;
      const rdz = spiderPos.z - rcz;
      const rDistSq = rdx * rdx + rdy * rdy + rdz * rdz;
      if (rDistSq < spiderR * spiderR) {
        const rh = Math.hypot(rdx, rdz);
        const rPen = spiderR - Math.sqrt(rDistSq) + 0.01;
        if (rh > 1e-4) {
          b.pos.x -= (rdx / rh) * rPen;
          b.pos.z -= (rdz / rh) * rPen;
        } else {
          b.pos.x += bx * rPen;
          b.pos.z += bz * rPen;
        }
        this.collisionWorld.resolveHorizontalCollisions(b.pos, b.radius, b.radius);
      }
    } else {
      // Post-integration solid stop (prevents PULL impulses or sliding blocks from overlapping Spindle)
      const towardSpider = b.vel.x * nx + b.vel.z * nz;
      if (towardSpider > 0) {
        b.vel.x -= nx * towardSpider;
        b.vel.z -= nz * towardSpider;
      }
      b.pos.x += bx * (pen * 0.72 + 0.01);
      b.pos.z += bz * (pen * 0.72 + 0.01);
      this.collisionWorld.resolveHorizontalCollisions(b.pos, b.radius, b.radius);
      // Resolve any remaining overlap by nudging Spindle cleanly clear
      const rcx = Math.max(b.pos.x - h, Math.min(b.pos.x + h, spiderPos.x));
      const rcy = Math.max(b.pos.y - h, Math.min(b.pos.y + h, spiderPos.y + 0.14));
      const rcz = Math.max(b.pos.z - h, Math.min(b.pos.z + h, spiderPos.z));
      const rdx = spiderPos.x - rcx;
      const rdy = spiderPos.y + 0.14 - rcy;
      const rdz = spiderPos.z - rcz;
      const rDistSq = rdx * rdx + rdy * rdy + rdz * rdz;
      if (rDistSq < spiderR * spiderR) {
        const rh = Math.hypot(rdx, rdz);
        const rPen = spiderR - Math.sqrt(rDistSq) + 0.015;
        if (rh > 1e-4) {
          spiderPos.x += (rdx / rh) * rPen;
          spiderPos.z += (rdz / rh) * rPen;
        } else {
          spiderPos.x += nx * rPen;
          spiderPos.z += nz * rPen;
        }
        this.collisionWorld.resolveHorizontalCollisions(spiderPos, 0.24, 0.24);
      }
    }
  }

  update(dt, spiderPos, grappleSystem = null) {
    const stepDt = Math.min(dt, 0.05);
    if (this._flashTimer > 0) {
      this._flashTimer = Math.max(0, this._flashTimer - stepDt);
      this._updateFlashMesh();
    }

    // 1. Update Dynamic Physics Blocks
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      if (b.held) {
        b.mesh.position.copy(b.pos);
        continue;
      }
      b.vel.y -= BLOCK_GRAVITY * stepDt;

      // Pre-integration Spider lateral push
      if (spiderPos) {
        this._separateBlockFromSpider(b, spiderPos, stepDt, 'push');
      }

      // Stretchy silk strand bounce compatibility (dt=0 so SpiderController ticks strand timers once)
      if (grappleSystem) {
        const bounce = grappleSystem.checkBounceStrands(b.pos, b.vel, b.radius, 0);
        if (bounce) {
          b.vel.copy(bounce.launchVel);
          b.pos.addScaledVector(bounce.normal, 0.12);
          b.grounded = false;
        }
      }

      // Speed clamp + NaN safety
      const spdSq = b.vel.lengthSq();
      if (!Number.isFinite(spdSq)) {
        b.vel.set(0, 0, 0);
      } else if (spdSq > 484) {
        b.vel.multiplyScalar(22 / Math.sqrt(spdSq));
      }
      b.pos.addScaledVector(b.vel, stepDt);

      // Ground & sloped walkable silk strand support
      let supportedY = -Infinity;
      let onSlope = false;
      const below = this.collisionWorld.sampleSurfaceBelow(
        b.pos.x,
        b.pos.y + 0.15,
        b.pos.z,
        b.radius * 0.65,
      );
      if (below) supportedY = below.y;

      const strands = grappleSystem && grappleSystem.strands ? grappleSystem.strands : null;
      if (strands) {
        for (let s = 0; s < strands.length; s++) {
          const c = strands[s].collider;
          if (!c || !c.active) continue;
          _v1.subVectors(c.end, c.start);
          const lenSq = _v1.lengthSq();
          if (lenSq < 1e-4) continue;
          _v2.subVectors(b.pos, c.start);
          const t = Math.max(0, Math.min(1, _v2.dot(_v1) / lenSq));
          _v3.copy(c.start).addScaledVector(_v1, t);
          const latDist = Math.hypot(b.pos.x - _v3.x, b.pos.z - _v3.z);
          if (
            latDist <= BRIDGE_COLLIDER_WIDTH * 0.65 + b.radius * 0.55 &&
            b.pos.y - b.radius <= _v3.y + 0.14 &&
            b.pos.y >= _v3.y - 0.35
          ) {
            if (_v3.y > supportedY) {
              supportedY = _v3.y;
              onSlope = Math.abs(_v1.y) / Math.sqrt(lenSq) > 0.08;
            }
          }
        }
      }

      if (supportedY > -Infinity && b.pos.y - b.radius <= supportedY + 0.05 && b.vel.y <= 0.8) {
        b.pos.y = supportedY + b.radius;
        if (b.vel.y < 0) b.vel.y = 0;
        b.grounded = true;
      } else {
        b.grounded = false;
      }

      this.collisionWorld.resolveHorizontalCollisions(b.pos, b.radius, b.radius);

      // Post-integration solid separation so PULL impulses never clip a block into Spindle
      if (spiderPos) {
        this._separateBlockFromSpider(b, spiderPos, stepDt, 'post');
      }

      if (b.grounded) {
        const damp = Math.exp(-(onSlope ? BLOCK_FRICTION * 0.35 : BLOCK_FRICTION) * stepDt);
        b.vel.x *= damp;
        b.vel.z *= damp;
      }

      if (b.pos.y < -15 || !Number.isFinite(b.pos.y)) {
        b.pos.copy(b.respawnPos || b.spawnPos);
        b.vel.set(0, 0, 0);
        b.grounded = false;
      }
      b.mesh.position.copy(b.pos);
    }

    // 2. Update Weighted Pressure Plates (supports single- or multi-weight apothecary scale pans)
    for (let i = 0; i < this.plates.length; i++) {
      const p = this.plates[i];
      const half = p.width * 0.55;
      const seatedBlocks = [];
      for (let j = 0; j < this.blocks.length; j++) {
        const b = this.blocks[j];
        if (b.held) continue;
        const reach = p.width * 0.5 + b.radius * 0.65;
        const dx = b.pos.x - p.pos.x;
        const dz = b.pos.z - p.pos.z;
        const dy = b.pos.y - b.radius - p.pos.y;
        const withinFootprint =
          p.shape === 'circle'
            ? dx * dx + dz * dz <= reach * reach
            : Math.abs(dx) <= reach && Math.abs(dz) <= reach;
        if (withinFootprint && dy >= -0.32 && dy <= 1.2) {
          seatedBlocks.push(b);
        }
      }

      // Gently settle seated blocks into non-overlapping radial slots inside the pan
      for (let slotIdx = 0; slotIdx < seatedBlocks.length; slotIdx++) {
        const b = seatedBlocks[slotIdx];
        const hSpd = Math.hypot(b.vel.x, b.vel.z);
        if (hSpd < 3.5) {
          let targetX = p.pos.x;
          let targetZ = p.pos.z;
          if (p.requiredBlocks > 1) {
            const angle = (slotIdx / p.requiredBlocks) * Math.PI * 2 - Math.PI * 0.5;
            const slotR = Math.min(p.width * 0.24, 0.42);
            targetX = p.pos.x + Math.cos(angle) * slotR;
            targetZ = p.pos.z + Math.sin(angle) * slotR;
          }
          const settle = Math.min(1, stepDt * 6);
          b.pos.x += (targetX - b.pos.x) * settle;
          b.pos.z += (targetZ - b.pos.z) * settle;
          b.vel.x *= Math.exp(-8 * stepDt);
          b.vel.z *= Math.exp(-8 * stepDt);
          if (spiderPos) {
            this._separateBlockFromSpider(b, spiderPos, stepDt, 'settle');
          }
          b.mesh.position.copy(b.pos);
        }
      }

      const spiderWeighted =
        p.allowSpiderWeight &&
        p.requiredBlocks === 1 &&
        Boolean(
          spiderPos &&
            Math.abs(spiderPos.x - p.pos.x) <= half &&
            Math.abs(spiderPos.z - p.pos.z) <= half &&
            spiderPos.y >= p.pos.y - 0.15 &&
            spiderPos.y <= p.pos.y + 0.7,
        );
      p.activeBlockCount = seatedBlocks.length;
      const effectiveCount = spiderWeighted ? Math.max(1, seatedBlocks.length) : seatedBlocks.length;
      p.progress = Math.max(0, Math.min(1, effectiveCount / p.requiredBlocks));
      const weighted = effectiveCount >= p.requiredBlocks;
      p.active = p.mode === 'latch' ? p.active || weighted : weighted;
      p.interactable.isActive = p.active;
      const basePadY = p.basePadY !== undefined ? p.basePadY : 0.05;
      const targetY = basePadY - p.progress * (p.shape === 'circle' ? 0.018 : 0.035);
      p.mesh.position.y += (targetY - p.mesh.position.y) * Math.min(1, stepDt * 16);
      p.padMat.color.setHex(p.active ? 0xf6e2b4 : p.progress > 0 ? 0xe0c184 : 0xc8a468);
      if (p.padMat.emissive) {
        p.padMat.emissive.setHex(p.active ? 0x3b290c : p.progress > 0 ? 0x241706 : 0x000000);
        p.padMat.emissiveIntensity = p.active ? 0.18 : p.progress * 0.1;
      }
    }

    // 3. Update Silk-Pull Levers (diegetic warm brass motion, mechanical lock bolt, jam rattle)
    for (let i = 0; i < this.levers.length; i++) {
      const l = this.levers[i];
      if (l.unlockSources && l.unlockSources.length > 0 && !l.active) {
        let allActive = true;
        for (let s = 0; s < l.unlockSources.length; s++) {
          if (!l.unlockSources[s].active) {
            allActive = false;
            break;
          }
        }
        l.locked = !allActive;
      }
      const unlockGoal = l.locked ? 0 : 1;
      const unlockStep = Math.min(1, stepDt / l.lockDuration);
      l.unlockT =
        l.unlockT < unlockGoal
          ? Math.min(unlockGoal, l.unlockT + unlockStep)
          : Math.max(unlockGoal, l.unlockT - unlockStep);
      if (l.lockBoltMesh && l.lockBoltClosedPos) {
        const easedUnlock = l.unlockT * l.unlockT * (3 - 2 * l.unlockT);
        l.lockBoltMesh.position
          .copy(l.lockBoltClosedPos)
          .addScaledVector(l.lockBoltRetractOffset, easedUnlock);
      }

      if (l.jamTimer > 0) {
        l.jamTimer = Math.max(0, l.jamTimer - stepDt);
      }
      const jamDecay = l.jamTimer > 0 ? l.jamTimer / 0.42 : 0;
      const jamWiggle = jamDecay > 0 ? Math.sin(l.jamTimer * 48) * 0.16 * jamDecay : 0;

      l.interactable.isActive = l.active;
      const goal = l.active ? 1 : 0;
      l.animT += (goal - l.animT) * Math.min(1, stepDt * 10);
      l.pivot.rotation.x = -0.55 + l.animT * 1.1 + jamWiggle;
      l.pivot.rotation.z = jamWiggle * 0.65;
      if (l.armMat.emissive) {
        l.armMat.emissive.setHex(l.active ? 0x261808 : l.locked ? 0x1c1208 : 0x452d0d);
        l.armMat.emissiveIntensity = l.active
          ? 0.1
          : l.locked
            ? 0.06
            : 0.14 + 0.06 * Math.sin(this._time * 2.1 + i);
      }
    }

    // 4. Update Linked Moving Gates (smooth ease-in-out over ~1.0s, supporting both hinge and rail slide)
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      let shouldOpen = false;
      if (g.requiredCollectibles > 0) {
        shouldOpen = this.collectedCount >= g.requiredCollectibles;
        for (let k = 0; k < g.pips.length; k++) {
          g.pips[k].material = k < this.collectedCount ? this._pipLitMat : this._pipDimMat;
        }
      } else if (g.requiredTriggers) {
        shouldOpen = true;
        for (let k = 0; k < g.requiredTriggers.length; k++) {
          const ok = !!g.requiredTriggers[k].active;
          if (!ok) shouldOpen = false;
          if (g.pips[k]) {
            g.pips[k].material = ok ? this._pipLitMat : this._pipDimMat;
          }
        }
      } else {
        for (let s = 0; s < g.sources.length; s++) {
          if (g.sources[s].active) {
            shouldOpen = true;
            break;
          }
        }
      }
      g.interactable.isActive = shouldOpen;
      const goal = shouldOpen ? 1 : 0;
      const step = Math.min(1, stepDt / g.openDuration);
      const prevOpenT = g.openT;
      g.openT =
        g.openT < goal
          ? Math.min(goal, g.openT + step)
          : Math.max(goal, g.openT - step);
      const eased = g.openT * g.openT * (3 - 2 * g.openT);
      if (g.openMode === 'hinge' && g.pivot) {
        const targetAng = eased * g.openAngle;
        if (Math.abs(g.pivot.rotation[g.hingeAxis] - targetAng) > 1e-5 || Math.abs(g.openT - prevOpenT) > 1e-5) {
          g.pivot.rotation[g.hingeAxis] = targetAng;
          g.pivot.updateMatrixWorld(true);
          _gateBox.setFromObject(g.mesh);
          g.collider.minX = _gateBox.min.x;
          g.collider.maxX = _gateBox.max.x;
          g.collider.minY = _gateBox.min.y;
          g.collider.maxY = _gateBox.max.y;
          g.collider.minZ = _gateBox.min.z;
          g.collider.maxZ = _gateBox.max.z;
        }
      } else {
        const curY = g.closedY + eased * g.openOffsetY * g.openDirection;
        if (Math.abs(g.mesh.position.y - curY) > 1e-5) {
          g.mesh.position.y = curY;
          g.mesh.updateMatrixWorld(true);
        }
        g.collider.minY = curY - g.halfH;
        g.collider.maxY = curY + g.halfH;
      }
    }

    // 5. Update Collectibles
    this._time += stepDt;
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (!c.collected) {
        c.group.position.y =
          c.basePos.y + Math.sin(this._time * COLLECTIBLE_BOB_SPEED + c.phase) * COLLECTIBLE_BOB_AMP;
        c.orb.rotation.y += COLLECTIBLE_SPIN_SPEED * stepDt;
        c.halo.rotation.z += COLLECTIBLE_SPIN_SPEED * 0.8 * stepDt;
        if (spiderPos && spiderPos.distanceTo(c.basePos) <= COLLECTIBLE_RADIUS) {
          c.collected = true;
          c.popTimer = 0.25;
          this.collectedCount += 1;
          if (this.onCollect) {
            this.onCollect(this.collectedCount, this.collectibles.length, c);
          }
        }
      } else if (c.popTimer > 0) {
        c.popTimer = Math.max(0, c.popTimer - stepDt);
        const p = 1 - c.popTimer / 0.25;
        c.group.scale.setScalar(1 + p * 0.9);
        c.orbMat.opacity = 1 - p;
        c.haloMat.opacity = 0.55 * (1 - p);
        if (c.popTimer === 0) {
          c.group.visible = false;
        }
      }
    }
  }

  reset() {
    this._flashTimer = 0;
    this._flashMesh.visible = false;
    this.collectedCount = 0;
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      b.held = b.initiallyHeld;
      b.pos.copy(b.spawnPos);
      b.respawnPos.copy(b.spawnPos);
      b.vel.set(0, 0, 0);
      b.grounded = false;
      b.mesh.position.copy(b.pos);
    }
    for (let i = 0; i < this.plates.length; i++) {
      this.plates[i].active = false;
      this.plates[i].activeBlockCount = 0;
      this.plates[i].progress = 0;
    }
    for (let i = 0; i < this.levers.length; i++) {
      const l = this.levers[i];
      l.active = false;
      l.animT = 0;
      l.jamTimer = 0;
      l.locked = l.initiallyLocked;
      l.unlockT = l.initiallyLocked ? 0 : 1;
      l.pivot.rotation.x = -0.55;
      l.pivot.rotation.z = 0;
      if (l.lockBoltMesh && l.lockBoltClosedPos) {
        l.lockBoltMesh.position.copy(l.lockBoltClosedPos);
      }
    }
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      g.openT = 0;
      if (g.openMode === 'hinge' && g.pivot) {
        g.pivot.rotation[g.hingeAxis] = 0;
        g.pivot.updateMatrixWorld(true);
        _gateBox.setFromObject(g.mesh);
        g.collider.minX = _gateBox.min.x;
        g.collider.maxX = _gateBox.max.x;
        g.collider.minY = _gateBox.min.y;
        g.collider.maxY = _gateBox.max.y;
        g.collider.minZ = _gateBox.min.z;
        g.collider.maxZ = _gateBox.max.z;
      } else {
        g.mesh.position.y = g.closedY;
        g.mesh.updateMatrixWorld(true);
        g.collider.minY = g.closedY - g.halfH;
        g.collider.maxY = g.closedY + g.halfH;
      }
      for (let k = 0; k < g.pips.length; k++) {
        g.pips[k].material = this._pipDimMat;
      }
    }
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      c.collected = false;
      c.popTimer = 0;
      c.group.visible = true;
      c.group.scale.setScalar(1);
      c.group.position.copy(c.basePos);
      c.orbMat.opacity = 1;
      c.haloMat.opacity = 0.55;
    }
    if (this.onCollect) {
      this.onCollect(0, this.collectibles.length);
    }
  }

  /** Removes and disposes every zone-specific puzzle entity while preserving shared reusable resources. */
  clear() {
    this._flashTimer = 0;
    this._flashMesh.visible = false;
    const keep = new Set([this._flashMesh]);
    for (let i = this.root.children.length - 1; i >= 0; i--) {
      const child = this.root.children[i];
      if (keep.has(child)) continue;
      child.traverse((node) => {
        if (node.geometry && node.geometry !== this._collectibleOrbGeo && node.geometry !== this._collectibleHaloGeo && node.geometry !== this._pipGeo) {
          if (typeof node.geometry.dispose === 'function') node.geometry.dispose();
        }
      });
      this.root.remove(child);
    }
    this.blocks.length = 0;
    this.plates.length = 0;
    this.levers.length = 0;
    this.gates.length = 0;
    this.collectibles.length = 0;
    this.collectedCount = 0;
    this._pullMeshes.length = 0;
    this._baseInteractables.length = 0;
    this._interactables.length = 0;
    this._links.length = 0;
    if (this.onCollect) {
      this.onCollect(0, 0);
    }
  }
}
