import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import {
  CLOCK_GEAR_SPEED,
  WATERWHEEL_SPEED,
  WINDMILL_SPEED,
} from '../config/constants.js';

const _tmpBox3 = new Box3();

export function buildMacroWorld(scene, collisionWorld, puzzleSystem = null) {
  const root = new Group();
  root.name = 'MacroWorld';
  scene.add(root);

  // Golden-hour procedural sky gradient (cerulean zenith -> warm golden-amber horizon)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const ctx = skyCanvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#2e6db4');
    grad.addColorStop(0.42, '#6ca4d8');
    grad.addColorStop(0.76, '#e7b887');
    grad.addColorStop(1.0, '#f4c88c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
  }
  const skyTex = new CanvasTexture(skyCanvas);
  skyTex.colorSpace = SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new Fog(0xe8c59e, 65, 190);

  // Warm late-afternoon sun + cool-blue hemisphere fill
  const hemi = new HemisphereLight(0x9ec5f0, 0x5c4a38, 0.78);
  const sun = new DirectionalLight(0xffe1b5, 1.35);
  sun.position.set(42, 54, 34);
  root.add(hemi, sun);

  // Shared material palette
  const mats = {
    stone: new MeshStandardMaterial({ color: 0x8b8e94, roughness: 0.84, metalness: 0.06 }),
    stoneDark: new MeshStandardMaterial({ color: 0x646a73, roughness: 0.88, metalness: 0.08 }),
    timber: new MeshStandardMaterial({ color: 0x6b472d, roughness: 0.82, metalness: 0.05 }),
    plaster: new MeshStandardMaterial({ color: 0xe3d4bc, roughness: 0.86, metalness: 0.02 }),
    terracotta: new MeshStandardMaterial({ color: 0xb8583c, roughness: 0.78, metalness: 0.04 }),
    brass: new MeshStandardMaterial({ color: 0xd4a44a, roughness: 0.36, metalness: 0.72 }),
    iron: new MeshStandardMaterial({ color: 0x333940, roughness: 0.55, metalness: 0.65 }),
    grass: new MeshStandardMaterial({ color: 0x6d8753, roughness: 0.92, metalness: 0.02 }),
    awning: new MeshStandardMaterial({ color: 0xc96f3b, roughness: 0.8, metalness: 0.02 }),
    clockFace: new MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.5, metalness: 0.08 }),
    water: new MeshStandardMaterial({
      color: 0x3b8ca8,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.68,
      side: DoubleSide,
    }),
  };

  const walkables = [];
  const movingParts = [];
  const rotatingPivots = [];

  function addMovingBox(parent, lx, ly, lz, w, h, d, matKey = 'timber') {
    const mesh = new Mesh(new BoxGeometry(w, h, d), mats[matKey] || mats.timber);
    mesh.position.set(lx, ly, lz);
    mesh.userData.isMovingSurface = true;
    mesh.userData.prevMatrixWorld = new Matrix4();
    parent.add(mesh);
    parent.updateMatrixWorld(true);
    mesh.userData.prevMatrixWorld.copy(mesh.matrixWorld);
    _tmpBox3.setFromObject(mesh);
    const colBox = collisionWorld.addBox({
      minX: _tmpBox3.min.x,
      maxX: _tmpBox3.max.x,
      minY: _tmpBox3.min.y,
      maxY: _tmpBox3.max.y,
      minZ: _tmpBox3.min.z,
      maxZ: _tmpBox3.max.z,
      climbable: true,
      surfaceMaterial: matKey === 'brass' ? 'brass' : 'wood',
      mesh,
    });
    collisionWorld.cameraOccluders.push(mesh);
    walkables.push(mesh);
    movingParts.push({ mesh, colBox });
    return mesh;
  }

  function addBox(x, y, z, w, h, d, matKey = 'stone', walkable = true, boxOpts = null) {
    const mesh = new Mesh(new BoxGeometry(w, h, d), mats[matKey] || mats.stone);
    mesh.position.set(x, y, z);
    root.add(mesh);
    if (walkable) {
      collisionWorld.addBox({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        climbable: true,
        surfaceMaterial: matKey === 'timber' ? 'wood' : 'stone',
        ...(boxOpts || {}),
      });
      collisionWorld.cameraOccluders.push(mesh);
      walkables.push(mesh);
    }
    return mesh;
  }

  function addCyl(x, y, z, rTop, rBot, h, matKey = 'stone', walkable = true, segs = 12) {
    const mesh = new Mesh(new CylinderGeometry(rTop, rBot, h, segs), mats[matKey] || mats.stone);
    mesh.position.set(x, y, z);
    root.add(mesh);
    if (walkable) {
      const matName = matKey === 'timber' ? 'wood' : 'stone';
      const isTapered = Math.abs(rTop - rBot) > 0.25;
      const tiers = isTapered ? Math.max(4, Math.min(16, Math.round(h))) : 1;
      const tierH = h / tiers;
      const yStart = y - h * 0.5;
      for (let t = 0; t < tiers; t++) {
        const frac = tiers === 1 ? 0.5 : (t + 0.5) / tiers;
        const r = rBot + (rTop - rBot) * frac;
        if (r < 0.15) continue;
        const ty = yStart + (t + 0.5) * tierH;
        const minY = ty - tierH * 0.5;
        const maxY = ty + tierH * 0.5;
        if (r > 0.8) {
          // 3-box circular/octagonal approximation keeps 360-degree radius within ~4% of true cone
          const b1 = r * 0.96;
          const b2 = r * 0.42;
          const b3 = r * 0.71;
          collisionWorld.addBox({ minX: x - b1, maxX: x + b1, minY, maxY, minZ: z - b2, maxZ: z + b2, climbable: true, surfaceMaterial: matName });
          collisionWorld.addBox({ minX: x - b2, maxX: x + b2, minY, maxY, minZ: z - b1, maxZ: z + b1, climbable: true, surfaceMaterial: matName });
          collisionWorld.addBox({ minX: x - b3, maxX: x + b3, minY, maxY, minZ: z - b3, maxZ: z + b3, climbable: true, surfaceMaterial: matName });
        } else {
          collisionWorld.addBox({ minX: x - r, maxX: x + r, minY, maxY, minZ: z - r, maxZ: z + r, climbable: true, surfaceMaterial: matName });
        }
      }
      collisionWorld.cameraOccluders.push(mesh);
      walkables.push(mesh);
    }
    return mesh;
  }

  function addBeam(x, y, z, w, h, d, matKey = 'timber') {
    return addBox(x, y, z, w, h, d, matKey, true);
  }

  // Pitched gable roof with >= 1.2m overhanging eaves for 360-degree crawling
  function addGableRoof(x, baseY, z, w, d, ridgeH = 2.4, matKey = 'terracotta') {
    const eaveW = w + 2.6;
    const eaveD = d + 2.6;
    // Lower eave slab (solid overhanging soffit)
    addBox(x, baseY + 0.25, z, eaveW, 0.5, eaveD, matKey, true);
    // Stepped gable tiers for clean 360 crawling & visual silhouette
    const steps = 3;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const tw = eaveW * (1 - t * 0.68);
      const th = ridgeH / steps;
      addBox(x, baseY + 0.5 + (i - 0.5) * th, z, tw, th, eaveD - 0.15 * i, matKey, true);
    }
  }

  function addCottage(x, z, w, h, d, roofMat = 'terracotta') {
    addBox(x, h * 0.5, z, w, h, d, 'plaster', true);
    // Timber corner posts & mid-band
    addBox(x, h * 0.5, z, w + 0.12, 0.28, d + 0.12, 'timber', false);
    addGableRoof(x, h, z, w, d, 2.2, roofMat);
  }

  function addLampPost(x, yBase, z, h = 6.8) {
    addCyl(x, yBase + h * 0.5, z, 0.14, 0.22, h, 'iron', true, 8);
    addBeam(x, yBase + h - 0.2, z, 1.5, 0.22, 0.22, 'iron');
    const lamp = new Mesh(
      new BoxGeometry(0.36, 0.42, 0.36),
      new MeshBasicMaterial({ color: 0xffe4a0 }),
    );
    lamp.position.set(x, yBase + h - 0.52, z);
    root.add(lamp);
  }

  // =========================================================================
  // GROUND TERRAIN, CREEK GORGE & PERIMETER VALLEY CLIFFS (120m x 120m)
  // =========================================================================
  // South Village ground slab (z: +14 to +54, top y = 0)
  addBox(0, -1.0, 34, 112, 2.0, 40, 'stone', true, { noEdgeWrap: true });
  // North Clock Tower plaza slab (z: -54 to -6, top y = 2.5)
  addBox(0, 0.25, -30, 112, 4.5, 48, 'stone', true, { noEdgeWrap: true });
  // Continuous 140m x 140m valley safety floor / creek bed (top y = -4.0) + sealed Mill bank (clear of wheel pit)
  addBox(0, -5.0, 0, 140, 2.0, 140, 'stoneDark', true, { noEdgeWrap: true });
  addBox(-28, -2.0, 14.5, 12, 4.0, 11, 'stoneDark', true, { noEdgeWrap: true });
  // Translucent Creek Water sheet (visual-only at y = -3.2)
  const waterMesh = new Mesh(new BoxGeometry(110, 0.12, 19.6), mats.water);
  waterMesh.position.set(0, -3.2, 4);
  root.add(waterMesh);

  // Perimeter valley cliffs
  addBox(-56, 7.0, 0, 4, 24, 116, 'stoneDark', true);
  addBox(56, 7.0, 0, 4, 24, 116, 'stoneDark', true);
  addBox(0, 7.0, 56, 116, 24, 4, 'stoneDark', true);
  addBox(0, 7.0, -56, 116, 24, 4, 'stoneDark', true);

  // =========================================================================
  // SPAWN PERCH: Elevated Village Archway / Balcony at (0, 6.5, 42) facing -Z
  // =========================================================================
  addBox(-3.4, 3.0, 42, 1.4, 6.0, 3.0, 'stoneDark', true);
  addBox(3.4, 3.0, 42, 1.4, 6.0, 3.0, 'stoneDark', true);
  addBox(0, 6.05, 42, 8.4, 0.6, 3.6, 'timber', true);
  // Low side balustrades leaving front -Z sightline wide open
  addBox(-3.9, 6.8, 42, 0.4, 0.9, 3.4, 'timber', true);
  addBox(3.9, 6.8, 42, 0.4, 0.9, 3.4, 'timber', true);
  addBox(0, 6.8, 43.6, 8.2, 0.9, 0.4, 'timber', true);

  // =========================================================================
  // ZONE 1 — VILLAGE SQUARE (z: +16 to +44, x: -24 to +24)
  // =========================================================================
  // 6 multi-height cottages flanking the central avenue
  addCottage(-14, 35, 7.5, 6.0, 6.5, 'terracotta');
  addCottage(14, 36, 8.0, 7.5, 7.0, 'terracotta');
  addCottage(-15, 24, 7.0, 9.5, 7.0, 'stoneDark');
  addCottage(15, 25, 7.5, 5.5, 6.5, 'terracotta');
  addCottage(-22, 18, 6.5, 7.0, 6.0, 'terracotta');
  addCottage(22, 19, 7.0, 10.5, 6.5, 'stoneDark');

  // Overhead timber street cross-beams & market stall awnings
  addBeam(0, 7.4, 30, 21.0, 0.45, 0.45, 'timber');
  addBeam(0, 8.6, 20, 22.0, 0.45, 0.45, 'timber');
  addBox(-7.5, 2.8, 30, 3.2, 0.25, 4.4, 'awning', true);
  addBox(7.5, 2.8, 28, 3.2, 0.25, 4.4, 'awning', true);

  // Street-lamp posts spaced 10m-14m apart for effortless SWING chaining
  addLampPost(-7.5, 0, 38, 6.8);
  addLampPost(7.5, 0, 38, 6.8);
  addLampPost(-8.5, 0, 24, 7.2);
  addLampPost(8.5, 0, 24, 7.2);
  addLampPost(-7.0, 0, 15, 7.4);
  addLampPost(7.0, 0, 15, 7.4);

  // =========================================================================
  // ZONE 2 — STONE BRIDGE (z: -6 to +14, deck y = 2.5m)
  // =========================================================================
  // Bridge deck
  addBox(0, 2.2, 4, 7.2, 0.6, 20.4, 'stone', true);
  // Low stone parapets
  addBox(-3.35, 2.95, 4, 0.5, 0.9, 20.0, 'stoneDark', true);
  addBox(3.35, 2.95, 4, 0.5, 0.9, 20.0, 'stoneDark', true);
  // 3 exposed stone arch piers in the creek gorge + underside vault beams
  addBox(0, -1.0, -3.5, 6.4, 6.0, 2.2, 'stoneDark', true);
  addBox(0, -1.0, 4.0, 6.4, 6.0, 2.2, 'stoneDark', true);
  addBox(0, -1.0, 11.5, 6.4, 6.0, 2.2, 'stoneDark', true);
  addBeam(0, 1.35, 0.25, 6.0, 0.6, 5.4, 'stoneDark');
  addBeam(0, 1.35, 7.75, 6.0, 0.6, 5.4, 'stoneDark');
  // South approach stepped ramp from Village Square (y = 0) up to Bridge deck (y = 2.5)
  for (let i = 0; i < 5; i++) {
    const hStep = (i + 1) * 0.5;
    addBox(0, hStep * 0.5, 16.5 - i * 0.65, 6.6, hStep, 0.7, 'stone', true);
  }
  // Bridge lantern posts (swing anchors over the gorge)
  addLampPost(-3.3, 2.5, 4, 6.4);
  addLampPost(3.3, 2.5, 4, 6.4);

  // =========================================================================
  // ZONE 3 — WATERWHEEL MILL (x: -26, z: +4)
  // =========================================================================
  addBox(-26, 2.0, 4, 9.0, 12.0, 10.0, 'stone', true);
  addBox(-26.5, 9.5, 4, 7.6, 3.6, 8.4, 'plaster', true);
  addGableRoof(-26.5, 11.3, 4, 7.6, 8.4, 2.4, 'terracotta');
  // Rotating Waterwheel (radius ~5.5m) around X axle at (-20.2, 2.2, 4)
  const wheelPivot = new Group();
  wheelPivot.position.set(-20.2, 2.2, 4);
  root.add(wheelPivot);
  addCyl(-20.2, 2.2, 4, 0.9, 0.9, 2.2, 'iron', true, 10);
  const wheelRim = new Mesh(new TorusGeometry(5.2, 0.22, 8, 24), mats.timber);
  wheelRim.rotation.y = Math.PI * 0.5;
  wheelPivot.add(wheelRim);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const py = Math.sin(ang) * 5.2;
    const pz = Math.cos(ang) * 5.2;
    const pad = addMovingBox(wheelPivot, 0, py, pz, 2.2, 0.4, 1.45, 'timber');
    pad.rotation.x = -ang;
  }
  rotatingPivots.push({ pivot: wheelPivot, axis: 'x', speed: WATERWHEEL_SPEED });
  // Elevated wooden flume / trough from western ridge into the mill wheel (cleanly above top paddle)
  addBeam(-32.2, 8.45, 4, 20.6, 0.55, 1.8, 'timber');
  addBox(-39, 4.2, 4, 1.2, 8.0, 1.2, 'timber', true);
  addBox(-32, 4.2, 4, 1.2, 8.0, 1.2, 'timber', true);

  // =========================================================================
  // ZONE 4 — HILLTOP WINDMILL (x: +30, z: -12, bluff y = +8m)
  // =========================================================================
  addBox(30, 3.5, -12, 26, 7.0, 24, 'grass', true);
  addBox(30, 7.5, -12, 18, 1.0, 16, 'grass', true);
  addBox(16, 4.0, -12, 4.5, 3.0, 8.0, 'stone', true);
  addBox(19.5, 5.25, -12, 3.8, 5.5, 7.5, 'stone', true);
  addCyl(30, 16.0, -12, 3.0, 4.6, 16.0, 'stone', true, 20);
  addBox(30, 14.5, -12, 10.2, 0.5, 10.2, 'timber', true);
  addCyl(30, 25.5, -12, 0.4, 3.5, 3.2, 'terracotta', true, 16);
  // Axle shaft connecting tower to sail hub cleanly clear of cone & balcony
  addBox(25.8, 21.5, -12, 2.6, 0.7, 0.7, 'iron', true);
  // Rotating 4-blade Windmill Sail Assembly around X axle at (24.2, 21.5, -12)
  const windmillPivot = new Group();
  windmillPivot.position.set(24.2, 21.5, -12);
  root.add(windmillPivot);
  addMovingBox(windmillPivot, 0, 0, 0, 1.1, 1.1, 1.1, 'iron');
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const arm = new Group();
    arm.rotation.x = ang;
    windmillPivot.add(arm);
    // 4 solid walkable segments per blade (max radius ~6.2m, clear of y=14.75 balcony)
    for (let s = 0; s < 4; s++) {
      const ly = 1.3 + s * 1.42;
      const wZ = s >= 1 ? 1.5 : 0.85;
      addMovingBox(arm, -0.35, ly, 0, 0.42, 1.38, wZ, 'timber');
    }
  }
  rotatingPivots.push({ pivot: windmillPivot, axis: 'x', speed: WINDMILL_SPEED });

  // =========================================================================
  // ZONE 5 — VICTORIAN CLOCK TOWER (x: 0, z: -30, plaza y = 2.5m, crown y = 38m)
  // =========================================================================
  addBox(0, 6.0, -30, 12.4, 7.0, 12.4, 'stoneDark', true);
  addBox(-3.6, 4.5, -23.2, 2.2, 4.0, 2.4, 'stoneDark', true);
  addBox(3.6, 4.5, -23.2, 2.2, 4.0, 2.4, 'stoneDark', true);
  addBox(0, 6.9, -23.2, 9.6, 1.2, 2.6, 'stone', true);

  addBox(0, 23.75, -30, 9.4, 28.5, 9.4, 'stone', true);

  addBox(-5.1, 18.0, -25.0, 1.6, 22.0, 1.6, 'stoneDark', true);
  addBox(5.1, 18.0, -25.0, 1.6, 22.0, 1.6, 'stoneDark', true);
  addBox(-5.1, 18.0, -35.0, 1.6, 22.0, 1.6, 'stoneDark', true);
  addBox(5.1, 18.0, -35.0, 1.6, 22.0, 1.6, 'stoneDark', true);

  addBox(0, 12.0, -30, 11.4, 0.7, 11.4, 'stoneDark', true);
  addBox(0, 22.0, -30, 11.2, 0.7, 11.2, 'stoneDark', true);
  addBox(0, 30.0, -30, 11.0, 0.7, 11.0, 'stoneDark', true);

  addBeam(0, 16.5, -21.8, 13.5, 0.45, 0.45, 'iron');
  addBeam(0, 26.5, -21.8, 13.0, 0.45, 0.45, 'iron');
  addBeam(-7.2, 19.0, -30, 4.8, 0.45, 0.45, 'timber');
  addBeam(7.2, 19.0, -30, 4.8, 0.45, 0.45, 'timber');
  addLampPost(-10.0, 2.5, -16, 7.6);
  addLampPost(10.0, 2.5, -16, 7.6);

  // 3 interlocking walkable brass exterior gears climbing the south facade
  function addExteriorGear(gx, gy, gz, radius, speed) {
    const gPivot = new Group();
    gPivot.position.set(gx, gy, gz);
    root.add(gPivot);
    const rim = new Mesh(new TorusGeometry(radius, 0.24, 8, 22), mats.brass);
    gPivot.add(rim);
    const teeth = 6;
    for (let i = 0; i < teeth; i++) {
      const ang = (i / teeth) * Math.PI * 2;
      const tooth = addMovingBox(
        gPivot,
        Math.cos(ang) * radius,
        Math.sin(ang) * radius,
        0,
        0.95,
        0.55,
        1.1,
        'brass',
      );
      tooth.rotation.z = ang;
    }
    rotatingPivots.push({ pivot: gPivot, axis: 'z', speed });
  }
  addExteriorGear(-2.6, 15.8, -23.45, 2.5, CLOCK_GEAR_SPEED);
  addExteriorGear(2.4, 19.8, -23.45, 2.9, -CLOCK_GEAR_SPEED);
  addExteriorGear(-2.2, 24.8, -23.45, 2.4, CLOCK_GEAR_SPEED);

  // Bold brass-rimmed Clock Face (radius ~3.8m) with slowly sweeping walkable hands
  const clockCenter = new Vector3(0, 33.8, -25.15);
  const faceMesh = new Mesh(new CylinderGeometry(3.8, 3.8, 0.25, 24), mats.clockFace);
  faceMesh.rotation.x = Math.PI * 0.5;
  faceMesh.position.copy(clockCenter);
  const rimMesh = new Mesh(new TorusGeometry(3.85, 0.26, 10, 28), mats.brass);
  rimMesh.position.set(clockCenter.x, clockCenter.y, clockCenter.z + 0.14);
  root.add(faceMesh, rimMesh);

  const hourPivot = new Group();
  hourPivot.position.set(clockCenter.x, clockCenter.y, clockCenter.z + 0.35);
  root.add(hourPivot);
  addMovingBox(hourPivot, 0, 1.05, 0, 0.42, 2.2, 0.55, 'brass');
  rotatingPivots.push({ pivot: hourPivot, axis: 'z', speed: -0.02 });

  const minPivot = new Group();
  minPivot.position.set(clockCenter.x, clockCenter.y, clockCenter.z + 0.72);
  root.add(minPivot);
  addMovingBox(minPivot, 0, 1.55, 0, 0.34, 3.2, 0.55, 'brass');
  rotatingPivots.push({ pivot: minPivot, axis: 'z', speed: -0.12 });

  // Open belfry crown platform at summit (y = 38m) + corner pillars + spire cap
  addBox(0, 38.0, -30, 11.4, 0.7, 11.4, 'stoneDark', true);
  addBox(-4.4, 41.2, -25.6, 1.2, 5.8, 1.2, 'stoneDark', true);
  addBox(4.4, 41.2, -25.6, 1.2, 5.8, 1.2, 'stoneDark', true);
  addBox(-4.4, 41.2, -34.4, 1.2, 5.8, 1.2, 'stoneDark', true);
  addBox(4.4, 41.2, -34.4, 1.2, 5.8, 1.2, 'stoneDark', true);
  addCyl(0, 46.2, -30, 0.35, 6.2, 4.4, 'terracotta', true, 4);

  // =========================================================================
  // PHASE 4.3 — WORLD PUZZLES, 10 COLLECTIBLES & BELFRY PROGRESSION
  // =========================================================================
  let crownItem = null;
  let belfryBeaconMat = null;
  let belfryLanternMat = null;

  if (puzzleSystem) {
    // Zone 1 — Village Square: Collectible 1 (Sightline) + Lever Gate -> Collectible 2
    puzzleSystem.addCollectible({ x: 0, y: 8.32, z: 30 });
    addBox(-9.9, 1.8, 35, 0.5, 3.6, 3.6, 'stoneDark', true);
    addBox(-8.1, 1.8, 33.4, 3.8, 3.6, 0.5, 'stoneDark', true);
    addBox(-8.1, 1.8, 36.6, 3.8, 3.6, 0.5, 'stoneDark', true);
    addBox(-8.1, 3.6, 35, 3.8, 0.5, 3.7, 'timber', true);
    const vGate = puzzleSystem.addMovingGate({ x: -6.4, y: 1.65, z: 35, w: 0.4, h: 3.3, d: 2.8, openDirection: -1 });
    puzzleSystem.addPullLever({
      x: -10.15,
      y: 5.2,
      z: 35,
      facing: new Vector3(1, 0, 0),
      targets: [vGate],
    });
    puzzleSystem.addCollectible({ x: -8.2, y: 0.7, z: 35 });

    // Zone 2 — Creek Gorge & Stone Bridge: Collectibles 3 & 4
    puzzleSystem.addCollectible({ x: 0, y: 0.35, z: 7.75 });
    addBox(3.8, -1.8, 4.0, 1.8, 1.0, 2.2, 'stoneDark', true);
    puzzleSystem.addCollectible({ x: 3.8, y: -0.6, z: 4.0 });

    // Zone 3 — Waterwheel Mill: Block/Plate Puzzle -> Collectible 5 + Flume Collectible 6
    addBox(-26, 0.2, 12.5, 6.0, 0.4, 5.0, 'timber', true);
    addBox(-31.5, 1.25, 12.5, 4.4, 2.5, 4.4, 'stoneDark', true);
    addBox(-26, 1.8, 18.8, 4.2, 3.6, 0.5, 'stoneDark', true);
    addBox(-27.8, 1.8, 17.0, 0.5, 3.6, 3.6, 'stoneDark', true);
    addBox(-24.2, 1.8, 17.0, 0.5, 3.6, 3.6, 'stoneDark', true);
    addBox(-26, 3.6, 17.0, 4.2, 0.5, 3.8, 'timber', true);
    const mGate = puzzleSystem.addMovingGate({ x: -26, y: 1.65, z: 15.3, w: 3.0, h: 3.3, d: 0.4, openDirection: -1 });
    puzzleSystem.addPressurePlate({ x: -31.5, y: 2.5, z: 12.5, width: 1.1, mode: 'latch', targets: [mGate] });
    puzzleSystem.addPhysicsBlock({ x: -24.8, y: 0.7, z: 12.5, size: 0.55 });
    puzzleSystem.addCollectible({ x: -26, y: 0.7, z: 17.2 });
    puzzleSystem.addCollectible({ x: -33.5, y: 9.42, z: 4.0 });

    // Zone 4 — Hilltop Windmill: 2-Lever Multi-Lock Gate -> Collectible 7 + Overlook Collectible 8
    // Alcove placed cleanly on SE bluff (x: 34.5..38.0, z: -9.3..-5.7), clear of tower cone
    addBox(38.0, 9.8, -7.5, 0.5, 3.6, 3.6, 'stoneDark', true);
    addBox(36.2, 9.8, -9.3, 3.6, 3.6, 0.5, 'stoneDark', true);
    addBox(36.2, 9.8, -5.7, 3.6, 3.6, 0.5, 'stoneDark', true);
    addBox(36.2, 11.6, -7.5, 3.8, 0.5, 4.1, 'timber', true);
    const wLever1 = puzzleSystem.addPullLever({ x: 30, y: 9.8, z: -5.2, facing: new Vector3(0, 0, 1) });
    const wLever2 = puzzleSystem.addPullLever({ x: 35.0, y: 15.2, z: -12, facing: new Vector3(1, 0, 0) });
    puzzleSystem.addMovingGate({
      x: 34.5,
      y: 9.65,
      z: -7.5,
      w: 0.4,
      h: 3.3,
      d: 3.1,
      openDirection: -1,
      requiredTriggers: [wLever1, wLever2],
    });
    puzzleSystem.addCollectible({ x: 36.2, y: 8.7, z: -7.5 });
    addBox(36.0, 10.5, -19.5, 1.2, 5.0, 1.2, 'stoneDark', true);
    addBox(36.0, 13.0, -19.5, 2.4, 0.6, 2.4, 'timber', true);
    puzzleSystem.addCollectible({ x: 36.0, y: 14.0, z: -19.5 });

    // Zone 5 — Victorian Clock Tower: Mid-Tower Collectible 9 + Grand Belfry Gate (6) + Crown Collectible 10
    puzzleSystem.addCollectible({ x: 0.0, y: 23.05, z: -24.7 });
    addBox(-4.4, 40.0, -30, 0.6, 3.6, 7.6, 'stoneDark', true);
    addBox(4.4, 40.0, -30, 0.6, 3.6, 7.6, 'stoneDark', true);
    addBox(0, 40.0, -34.4, 7.6, 3.6, 0.6, 'stoneDark', true);
    puzzleSystem.addMovingGate({
      x: 0,
      y: 40.0,
      z: -25.6,
      w: 7.6,
      h: 3.3,
      d: 0.4,
      openDirection: -1,
      requiredCollectibles: 6,
    });
    addBox(0, 38.7, -30, 1.4, 0.7, 1.4, 'stoneDark', true);
    crownItem = puzzleSystem.addCollectible({ x: 0, y: 39.75, z: -30 });

    // Visible summit pedestal lantern orb + additive golden vertical light pillar
    belfryLanternMat = new MeshBasicMaterial({
      color: 0xffe488,
      transparent: true,
      opacity: 0.12,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const lantern = new Mesh(new SphereGeometry(0.65, 16, 12), belfryLanternMat);
    lantern.position.set(0, 40.35, -30);
    belfryBeaconMat = new MeshBasicMaterial({
      color: 0xffd970,
      transparent: true,
      opacity: 0.0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const beacon = new Mesh(new CylinderGeometry(0.45, 1.05, 32, 16, 1, true), belfryBeaconMat);
    beacon.position.set(0, 55.5, -30);
    root.add(lantern, beacon);
  }

  const spawnPoint = new Vector3(0, 6.5, 42);
  const spawnNormal = new Vector3(0, 1, 0);

  return {
    root,
    walkables,
    spawnPoint,
    spawnNormal,
    landmarks: {
      villageSquare: new Vector3(0, 0, 30),
      stoneBridge: new Vector3(0, 2.5, 4),
      waterwheelMill: new Vector3(-26, 2.0, 4),
      hilltopWindmill: new Vector3(30, 8.0, -12),
      clockTower: new Vector3(0, 2.5, -30),
    },
    update(dt) {
      const stepDt = Math.min(dt, 0.05);
      for (let i = 0; i < movingParts.length; i++) {
        const mp = movingParts[i];
        mp.mesh.userData.prevMatrixWorld.copy(mp.mesh.matrixWorld);
      }
      for (let i = 0; i < rotatingPivots.length; i++) {
        const rp = rotatingPivots[i];
        rp.pivot.rotation[rp.axis] += rp.speed * stepDt;
        rp.pivot.updateMatrixWorld(true);
      }
      for (let i = 0; i < movingParts.length; i++) {
        const mp = movingParts[i];
        _tmpBox3.setFromObject(mp.mesh);
        mp.colBox.minX = _tmpBox3.min.x;
        mp.colBox.maxX = _tmpBox3.max.x;
        mp.colBox.minY = _tmpBox3.min.y;
        mp.colBox.maxY = _tmpBox3.max.y;
        mp.colBox.minZ = _tmpBox3.min.z;
        mp.colBox.maxZ = _tmpBox3.max.z;
      }
      if (crownItem && belfryBeaconMat && belfryLanternMat) {
        const targetBeam = crownItem.collected ? 0.42 : 0.06;
        const targetLantern = crownItem.collected ? 0.95 : 0.35;
        belfryBeaconMat.opacity += (targetBeam - belfryBeaconMat.opacity) * Math.min(1, stepDt * 4);
        belfryLanternMat.opacity += (targetLantern - belfryLanternMat.opacity) * Math.min(1, stepDt * 4);
      }
    },
    setDustDensity() {},
  };
}
