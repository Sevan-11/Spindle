import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  Fog,
  GridHelper,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  SphereGeometry,
  Vector3,
} from 'three';

export function buildMechanicsGym(scene, collisionWorld, puzzleSystem = null) {
  const root = new Group();
  root.name = 'MechanicsGym';
  scene.add(root);

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const ctx = skyCanvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#7eb4e6');
    grad.addColorStop(0.55, '#c6dff2');
    grad.addColorStop(1, '#f0f4f7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
  }
  const skyTex = new CanvasTexture(skyCanvas);
  skyTex.colorSpace = SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new Fog(0xe8eff5, 90, 230);

  const amb = new AmbientLight(0xffffff, 0.72);
  const sun = new DirectionalLight(0xfffaf0, 1.15);
  sun.position.set(24, 38, 20);
  root.add(amb, sun);

  const grid = new GridHelper(120, 60, 0x7a8899, 0xb8c4d0);
  grid.position.set(0, 0.015, 16);
  root.add(grid);

  const matCache = new Map();
  const getMat = (color) => {
    if (!matCache.has(color)) {
      matCache.set(color, new MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05 }));
    }
    return matCache.get(color);
  };

  function addBlock(x, y, z, w, h, d, color = 0x8f9aa8, register = true, boxOpts = null) {
    const mesh = new Mesh(new BoxGeometry(w, h, d), getMat(color));
    mesh.position.set(x, y, z);
    root.add(mesh);
    if (register) {
      collisionWorld.addBox({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        climbable: true,
        surfaceMaterial: 'stone',
        ...(boxOpts || {}),
      });
      collisionWorld.cameraOccluders.push(mesh);
    }
    return mesh;
  }

  function addWallBands(x, y, z, w, h, d) {
    const startY = Math.ceil((y - h * 0.5) / 2) * 2;
    const endY = Math.floor((y + h * 0.5 - 0.1) / 2) * 2;
    for (let by = startY; by <= endY; by += 2) {
      if (by <= 0.1) continue;
      const isMajor = by % 6 === 0 || by === 10;
      addBlock(x, by, z, w + 0.016, 0.07, d + 0.016, isMajor ? 0x9eb0c4 : 0x55667a, false);
    }
    if (w >= 6) {
      addBlock(x - w * 0.25, y, z, 0.07, h, d + 0.016, 0x5d6e82, false);
      addBlock(x + w * 0.25, y, z, 0.07, h, d + 0.016, 0x5d6e82, false);
    }
  }

  // Flat gym floor & center spawn pad marker at (0, 0, 16)
  addBlock(0, -0.5, 16, 120, 1, 120, 0xd4dae2, true, { noEdgeWrap: true });
  addBlock(0, 0.01, 16, 4, 0.02, 4, 0x6b8cae, false);

  // Station A (North): climbable cube, 45-deg ramp, vertical pillar, overhead ceiling arch
  addBlock(-6, 1.5, 4, 3, 3, 3, 0x7c8ea6);
  addWallBands(-6, 1.5, 4, 3, 3, 3);
  // 45-degree ramp (visual wedge + stepped climbable AABBs for smooth 360 walk)
  const rampVisual = new Mesh(new BoxGeometry(3, 0.3, 4.24), getMat(0x8899aa));
  rampVisual.position.set(0, 1.394, 3.894);
  rampVisual.rotation.x = Math.PI / 4;
  root.add(rampVisual);
  collisionWorld.cameraOccluders.push(rampVisual);
  for (let i = 0; i < 20; i++) {
    const t = (i + 0.5) / 20;
    addBlock(0, t * 3 - 0.11, 5.5 - t * 3, 3, 0.22, 0.2, 0x8899aa, true, {
      isRampStep: true,
    }).visible = false;
  }
  addBlock(6, 4.0, 4, 1.6, 8, 1.6, 0x6f8196);
  addWallBands(6, 4.0, 4, 1.6, 8, 1.6);
  // Overhead ceiling arch / overhang
  addBlock(-3.5, 2.2, -4, 1.2, 4.4, 2.4, 0x66778a);
  addWallBands(-3.5, 2.2, -4, 1.2, 4.4, 2.4);
  addBlock(3.5, 2.2, -4, 1.2, 4.4, 2.4, 0x66778a);
  addWallBands(3.5, 2.2, -4, 1.2, 4.4, 2.4);
  addBlock(0, 4.6, -4, 8.2, 0.8, 3.0, 0x5c6d80);

  // Station B (East): 4 spaced vertical pillars + 1 high overhead beam (within 22m silk range)
  for (let i = 0; i < 4; i++) {
    const px = 16 + i * 6;
    const pz = i % 2 === 0 ? 12 : 20;
    addBlock(px, 5.0, pz, 1.4, 10, 1.4, 0x7b8c9e);
    addWallBands(px, 5.0, pz, 1.4, 10, 1.4);
  }
  addBlock(25, 10.5, 16, 22, 1.0, 1.6, 0x5b7088);

  // Station C (South): tall vertical wall/platform with mid-height recessed ledge for rappelling
  addBlock(0, 7.0, 34, 10, 14, 2.0, 0x748496);
  addWallBands(0, 7.0, 34, 10, 14, 2.0);
  addBlock(0, 6.2, 32.1, 6, 0.6, 1.8, 0x9aa8b8);

  // Station D (West): Puzzle Yard — Test 1 (Block + Pressure Plate -> Gate 1) & Test 2 (Pull Lever -> Gate 2)
  addBlock(-16.5, 1.1, 14, 4.4, 2.2, 4.4, 0x7d8d9e);
  // Test 1 Alcove & Gate 1
  addBlock(-24.2, 1.8, 14, 0.6, 3.6, 3.8, 0x66778a);
  addBlock(-22.2, 1.8, 12.2, 4.2, 3.6, 0.5, 0x66778a);
  addBlock(-22.2, 1.8, 15.8, 4.2, 3.6, 0.5, 0x66778a);
  addBlock(-22.2, 3.6, 14, 4.2, 0.5, 4.1, 0x5c6d80);
  // Test 2 Tall Pillar & Gate 2 Frame
  addBlock(-16.5, 4.0, 22.5, 3.6, 8.0, 1.6, 0x748496);
  addWallBands(-16.5, 4.0, 22.5, 3.6, 8.0, 1.6);
  addBlock(-16.5, 1.8, 17.8, 0.8, 3.6, 0.6, 0x66778a);
  addBlock(-16.5, 1.8, 21.4, 0.8, 3.6, 0.6, 0x66778a);
  addBlock(-16.5, 3.6, 19.6, 0.8, 0.5, 4.2, 0x5c6d80);

  if (puzzleSystem) {
    const gate1 = puzzleSystem.addMovingGate({ x: -20.2, y: 1.65, z: 14, w: 0.4, h: 3.3, d: 3.1 });
    puzzleSystem.addPressurePlate({ x: -16.5, y: 2.2, z: 14, width: 1.0, mode: 'momentary', targets: [gate1] });
    puzzleSystem.addPhysicsBlock({ x: -11.5, y: 0.3, z: 14, size: 0.55 });

    const gate2 = puzzleSystem.addMovingGate({ x: -16.5, y: 1.65, z: 19.6, w: 0.4, h: 3.3, d: 3.0 });
    puzzleSystem.addPullLever({
      x: -14.7,
      y: 5.0,
      z: 22.5,
      facing: new Vector3(1, 0, 0),
      targets: [gate2],
    });

    // Gate 3: Progression Gate (requires 3 collectibles) + victory alcove & pedestal
    addBlock(-13.3, 1.8, 25.2, 0.6, 3.6, 3.4, 0x66778a);
    addBlock(-9.7, 1.8, 25.2, 0.6, 3.6, 3.4, 0x66778a);
    addBlock(-11.5, 1.8, 26.9, 4.2, 3.6, 0.5, 0x66778a);
    addBlock(-11.5, 3.6, 25.2, 4.2, 0.5, 3.8, 0x5c6d80);
    addBlock(-11.5, 0.35, 25.4, 1.2, 0.7, 1.2, 0xf1c40f);
    puzzleSystem.addMovingGate({
      x: -11.5,
      y: 1.65,
      z: 23.6,
      w: 3.0,
      h: 3.3,
      d: 0.4,
      requiredCollectibles: 3,
    });

    // 5 Collectibles across Stations A-D
    puzzleSystem.addCollectible({ x: -22.2, y: 0.85, z: 14.0 }); // 1. Gate 1 alcove
    puzzleSystem.addCollectible({ x: -18.5, y: 0.85, z: 19.6 }); // 2. Gate 2 alcove
    puzzleSystem.addCollectible({ x: 25.0, y: 11.85, z: 16.0 }); // 3. Station B high beam
    puzzleSystem.addCollectible({ x: 0.0, y: 7.35, z: 32.1 });   // 4. Station C recessed ledge
    puzzleSystem.addCollectible({ x: 0.0, y: 3.35, z: -4.0 });   // 5. Station A ceiling overhang
  }

  // Station E (Northwest): 3 untagged placeholder meshes (gold sphere, cyan doorframe, red pad)
  const goldSphere = new Mesh(new SphereGeometry(0.55, 16, 12), getMat(0xf1c40f));
  goldSphere.position.set(-14, 1.1, 2);
  root.add(goldSphere);

  addBlock(-18, 1.6, 2, 0.35, 3.2, 0.4, 0x00bcd4, false);
  addBlock(-16, 1.6, 2, 0.35, 3.2, 0.4, 0x00bcd4, false);
  addBlock(-17, 3.1, 2, 2.35, 0.35, 0.4, 0x00bcd4, false);

  addBlock(-11, 0.03, 2, 2.8, 0.06, 2.8, 0xe74c3c, false);

  return {
    root,
    update() {},
    setDustDensity() {},
  };
}
