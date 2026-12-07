import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';

export function buildMechanicsGym(scene, collisionWorld) {
  const root = new Group();
  root.name = 'MechanicsGym';
  scene.add(root);

  scene.background = new Color(0xdce6f2);
  scene.fog = null;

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

  function addBlock(x, y, z, w, h, d, color = 0x8f9aa8, register = true) {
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
      });
      collisionWorld.cameraOccluders.push(mesh);
    }
    return mesh;
  }

  // Flat gym floor & center spawn pad marker at (0, 0, 16)
  addBlock(0, -0.5, 16, 120, 1, 120, 0xd4dae2, true);
  addBlock(0, 0.01, 16, 4, 0.02, 4, 0x6b8cae, false);

  // Station A (North): climbable cube, 45-deg ramp, vertical pillar, overhead ceiling arch
  addBlock(-6, 1.5, 4, 3, 3, 3, 0x7c8ea6);
  // 45-degree ramp (visual wedge + stepped climbable AABBs for smooth 360 walk)
  const rampVisual = new Mesh(new BoxGeometry(3, 0.3, 4.24), getMat(0x8899aa));
  rampVisual.position.set(0, 1.5, 4);
  rampVisual.rotation.x = Math.PI / 4;
  root.add(rampVisual);
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10;
    addBlock(0, t * 3 - 0.15, 5.5 - t * 3, 3, 0.32, 0.36, 0x8899aa, true).visible = false;
  }
  addBlock(6, 4.0, 4, 1.6, 8, 1.6, 0x6f8196);
  // Overhead ceiling arch / overhang
  addBlock(-3.5, 2.2, -4, 1.2, 4.4, 2.4, 0x66778a);
  addBlock(3.5, 2.2, -4, 1.2, 4.4, 2.4, 0x66778a);
  addBlock(0, 4.6, -4, 8.2, 0.8, 3.0, 0x5c6d80);

  // Station B (East): 4 spaced vertical pillars + 1 high overhead beam (within 28m silk range)
  for (let i = 0; i < 4; i++) {
    const px = 16 + i * 6;
    const pz = i % 2 === 0 ? 12 : 20;
    addBlock(px, 5.0, pz, 1.4, 10, 1.4, 0x7b8c9e);
  }
  addBlock(25, 10.5, 16, 22, 1.0, 1.6, 0x5b7088);

  // Station C (South): tall vertical wall/platform with mid-height recessed ledge for rappelling
  addBlock(0, 7.0, 34, 10, 14, 2.0, 0x748496);
  addBlock(0, 6.2, 32.1, 6, 0.6, 1.8, 0x9aa8b8);

  // Station D (West): raised flat platform + 2 colored placeholder cubes + floor target pad
  addBlock(-18, 1.5, 16, 6, 3, 6, 0x7d8d9e);
  addBlock(-19.2, 3.5, 15, 1, 1, 1, 0xe68a2e, false);
  addBlock(-16.8, 3.5, 17, 1, 1, 1, 0x9b59b6, false);
  addBlock(-11.5, 0.03, 16, 3.2, 0.06, 3.2, 0x2ecc71, false);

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
