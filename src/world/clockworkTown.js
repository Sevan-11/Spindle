import {
  BackSide,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  OctahedronGeometry,
  PlaneGeometry,
  PointLight,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { createGearGeometry } from './gearGeometry.js';

function buildTwilightSkyDome(scene) {
  const skyGeo = new SphereGeometry(320, 32, 20);
  const skyMat = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new Color(0x091124) },
      uMidSky: { value: new Color(0x282746) },
      uHorizon: { value: new Color(0x8e533e) },
      uSunColor: { value: new Color(0xffbe73) },
      uSunDir: { value: new Vector3(-0.18, 0.14, -0.97).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 d = normalize(vDir + vec3(1e-5));
        float elev = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.26, elev));
        col = mix(col, uZenith, pow(max(0.0001, smoothstep(0.18, 0.85, elev)), 0.85));

        // Low golden-hour sunset glow behind the Grand Spire (-Z)
        float sunDot = clamp(dot(d, normalize(uSunDir + vec3(1e-5))), 0.0, 1.0);
        float halo = pow(max(0.0001, sunDot), 6.0) * 0.42 + pow(max(0.0001, sunDot), 36.0) * 0.35;
        float disc = pow(max(0.0001, sunDot), 420.0) * 0.85;
        col += uSunColor * (halo + disc) * smoothstep(-0.05, 0.15, d.y);

        // Crisp anti-aliased twilight stars in upper sky
        if (d.y > 0.18) {
          vec3 grid = d * 145.0;
          vec3 cell = floor(grid);
          vec3 f = fract(grid) - 0.5;
          float h = hash31(cell);
          if (h > 0.992) {
            float dist = length(f);
            float pt = smoothstep(0.22, 0.03, dist);
            float twinkle = 0.55 + 0.45 * fract(h * 97.3);
            float horizonFade = smoothstep(0.18, 0.48, d.y) * (1.0 - smoothstep(0.55, 0.95, sunDot));
            col += vec3(0.96, 0.93, 0.85) * pt * twinkle * horizonFade * 0.85;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.name = 'TwilightSkyDome';
  scene.add(sky);
  return sky;
}

function makeInstanced(geo, mat, matrices, parent, name) {
  if (!matrices.length) return null;
  const mesh = new InstancedMesh(geo, mat, matrices.length);
  mesh.name = name;
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

export function buildClockworkTown(scene, palette, collisionWorld) {
  const root = new Group();
  root.name = 'ClockworkTown';
  scene.add(root);

  // Twilight / golden-hour Victorian atmosphere
  scene.background = new Color(0x161b2c);
  scene.fog = new FogExp2(0x212338, 0.0038);
  buildTwilightSkyDome(scene);

  // Key / Fill / Rim lighting stack
  const hemi = new HemisphereLight(0x9ab4e8, 0x3b2a1e, 1.05);
  scene.add(hemi);

  const goldenKey = new DirectionalLight(0xffcb8a, 1.45);
  goldenKey.position.set(-28, 52, -78);
  scene.add(goldenKey);

  const coolFill = new DirectionalLight(0x7ca2de, 0.65);
  coolFill.position.set(48, 38, 56);
  scene.add(coolFill);

  // Warm plaza & spire accent point lights
  const plazaLight = new PointLight(0xffbe6b, 2.6, 58, 1.35);
  plazaLight.position.set(0, 10, 2);
  root.add(plazaLight);

  const spireLight = new PointLight(0xffcf78, 2.8, 72, 1.3);
  spireLight.position.set(0, 38, -44);
  root.add(spireLight);

  // Shared unit geometries for instanced batching (huge draw-call savings for mobile!)
  const unitBox = new BoxGeometry(1, 1, 1);
  // Crisp 4-sided hipped Victorian roof (unit 1x1x1 base at y=0, peak at y=1)
  const roofPrismGeo = new ConeGeometry(Math.SQRT1_2, 1, 4);
  roofPrismGeo.rotateY(Math.PI / 4);
  roofPrismGeo.translate(0, 0.5, 0);

  // Instanced batch lists
  const batches = {
    timberDark: [],
    timberTrim: [],
    stoneRib: [],
    brassAged: [],
    brassMain: [],
    ironDark: [],
    windowGlow: [],
    lanternGlass: [],
    lanternPool: [],
    skyline: [],
    skylineWindow: [],
    crateWood: [],
    lampCaps: [],
  };

  const _m = new Matrix4();
  const _pos = new Vector3();
  const _quat = new Quaternion();
  const _scale = new Vector3();
  const _euler = new Euler();

  function pushBox(list, cx, cy, cz, sx, sy, sz, rotY = 0, rotX = 0, rotZ = 0) {
    _pos.set(cx, cy, cz);
    _euler.set(rotX, rotY, rotZ);
    _quat.setFromEuler(_euler);
    _scale.set(sx, sy, sz);
    _m.compose(_pos, _quat, _scale);
    list.push(_m.clone());
  }

  function registerCollider(cx, cy, cz, sx, sy, sz, surfaceMaterial = 'stone', climbable = true, isGoal = false) {
    collisionWorld.addBox({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minY: cy - sy * 0.5,
      maxY: cy + sy * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
      climbable,
      surfaceMaterial,
      isGoal,
    });
  }

  function addSolidMesh({
    parent = root,
    cx,
    cy,
    cz,
    sx,
    sy,
    sz,
    mat = palette.stoneWall,
    surfaceMaterial = 'stone',
    climbable = true,
    occluder = true,
    isGoal = false,
  }) {
    const mesh = new Mesh(new BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(cx, cy, cz);
    parent.add(mesh);
    registerCollider(cx, cy, cz, sx, sy, sz, surfaceMaterial, climbable, isGoal);
    if (occluder && sx * sy * sz > 12) {
      collisionWorld.addCameraOccluder(mesh);
    }
    return mesh;
  }

  function addGear({
    parent = root,
    cx,
    cy,
    cz,
    outerRadius,
    innerRimRadius,
    hubRadius,
    toothCount,
    thickness,
    angularVelocity,
    orientation = 'horizontal',
    axleLength = 1.6,
    axleOffset = -0.6,
  }) {
    const mesh = createGearGeometry({
      outerRadius,
      innerRimRadius,
      hubRadius,
      toothCount,
      toothDepth: outerRadius * 0.12,
      thickness,
      spokeCount: 6,
      orientation,
      axleLength,
      axleOffset,
      brassMaterial: palette.brassMain,
      accentMaterial: palette.brassBright,
      ironMaterial: palette.ironDark,
    });
    mesh.position.set(cx, cy, cz);
    parent.add(mesh);
    const gear = {
      cx,
      cy,
      cz,
      topY: cy + thickness * 0.5,
      tipRadius: outerRadius,
      innerRimRadius,
      hubRadius,
      spokeCount: 6,
      angle: 0,
      angularVelocity,
      mesh,
    };
    if (orientation === 'horizontal') {
      collisionWorld.addGear(gear);
    }
    return gear;
  }

  // Authored Victorian Building Factory: plinth + cornice + half-timbering + windows + pitched roof + chimney
  function addVictorianBuilding({
    parent = root,
    cx,
    cz,
    sx,
    sy,
    sz,
    mat = palette.cottageBrick,
    roofAxis = 'z',
    hasChimney = true,
    isPlaster = false,
  }) {
    // 1. Main body collider + mesh
    addSolidMesh({
      parent,
      cx,
      cy: sy * 0.5,
      cz,
      sx,
      sy,
      sz,
      mat,
      surfaceMaterial: 'stone',
    });

    // 2. Ground-floor stone foundation plinth (with solid climbable collider) & mid-story cornice ledge
    pushBox(batches.stoneRib, cx, 1.3, cz, sx + 0.55, 2.6, sz + 0.55);
    registerCollider(cx, 1.3, cz, sx + 0.55, 2.6, sz + 0.55, 'stone', true);
    if (sy >= 13) {
      pushBox(batches.stoneRib, cx, 6.2, cz, sx + 0.5, 0.55, sz + 0.5);
    }
    if (sy >= 18) {
      pushBox(batches.stoneRib, cx, 12.4, cz, sx + 0.45, 0.48, sz + 0.45);
    }
    // Upper eaves cornice
    pushBox(batches.timberDark, cx, sy - 0.25, cz, sx + 0.9, 0.65, sz + 0.9);

    // 3. Corner pilasters & Tudor half-timber framing on plaster walls
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    for (const sxSign of [-1, 1]) {
      for (const szSign of [-1, 1]) {
        pushBox(
          batches.timberDark,
          cx + sxSign * (hx + 0.08),
          sy * 0.5,
          cz + szSign * (hz + 0.08),
          0.55,
          sy,
          0.55,
        );
      }
    }
    if (isPlaster) {
      // Extra vertical timber studs on plaster facades
      const midY = sy * 0.5;
      pushBox(batches.timberDark, cx, midY, cz + hz + 0.06, 0.4, sy, 0.22);
      pushBox(batches.timberDark, cx, midY, cz - hz - 0.06, 0.4, sy, 0.22);
      pushBox(batches.timberDark, cx + hx + 0.06, midY, cz, 0.22, sy, 0.4);
      pushBox(batches.timberDark, cx - hx - 0.06, midY, cz, 0.22, sy, 0.4);
    }

    // 4. Illuminated multi-pane Victorian windows on all 4 facades (instanced!)
    const floorYs = [];
    for (let y = 4.2; y <= sy - 2.6; y += 4.6) {
      floorYs.push(y);
    }
    const winW = 1.85;
    const winH = 2.55;
    // Front (+Z) and Back (-Z) facades
    const colsX = Math.max(2, Math.floor((sx - 3) / 4.2));
    for (const fy of floorYs) {
      for (let ci = 0; ci < colsX; ci++) {
        const frac = colsX === 1 ? 0 : (ci / (colsX - 1) - 0.5) * (sx - 4.6);
        const wx = cx + frac;
        for (const sideZ of [-1, 1]) {
          const wz = cz + sideZ * (hz + 0.12);
          pushBox(batches.windowGlow, wx, fy, wz, winW, winH, 0.16);
          pushBox(batches.timberTrim, wx, fy, wz - sideZ * 0.03, winW + 0.36, winH + 0.36, 0.14);
          pushBox(batches.brassAged, wx, fy - winH * 0.5 - 0.16, wz + sideZ * 0.14, winW + 0.48, 0.22, 0.42);
        }
      }
      // East (+X) and West (-X) facades
      const colsZ = Math.max(2, Math.floor((sz - 3) / 4.2));
      for (let ci = 0; ci < colsZ; ci++) {
        const frac = colsZ === 1 ? 0 : (ci / (colsZ - 1) - 0.5) * (sz - 4.6);
        const wz = cz + frac;
        for (const sideX of [-1, 1]) {
          const wx = cx + sideX * (hx + 0.12);
          pushBox(batches.windowGlow, wx, fy, wz, 0.16, winH, winW);
          pushBox(batches.timberTrim, wx - sideX * 0.03, fy, wz, 0.14, winH + 0.36, winW + 0.36);
          pushBox(batches.brassAged, wx + sideX * 0.14, fy - winH * 0.5 - 0.16, wz, 0.42, 0.22, winW + 0.48);
        }
      }
    }

    // 5. Pitched gabled slate roof (with walkable flat roof cap collider + visual ridge)
    const roofH = Math.min(5.2, Math.max(3.2, Math.min(sx, sz) * 0.32));
    addSolidMesh({
      parent,
      cx,
      cy: sy + 0.45,
      cz,
      sx: sx + 1.1,
      sy: 0.9,
      sz: sz + 1.1,
      mat: palette.slateRoof,
      surfaceMaterial: 'stone',
      occluder: false,
    });
    const hipRoof = new Mesh(roofPrismGeo, palette.slateRoof);
    hipRoof.scale.set(sx + 1.4, roofH, sz + 1.4);
    hipRoof.position.set(cx, sy + 0.88, cz);
    parent.add(hipRoof);
    pushBox(batches.brassAged, cx, sy + 0.88 + roofH + 0.25, cz, 0.55, 0.65, 0.55);

    // 6. Brick chimney stack with stone crown
    if (hasChimney) {
      const chX = cx + sx * 0.26;
      const chZ = cz - sz * 0.22;
      const chBase = sy + 1.2;
      addSolidMesh({
        parent,
        cx: chX,
        cy: chBase + 2.2,
        cz: chZ,
        sx: 1.9,
        sy: 4.4,
        sz: 1.9,
        mat: palette.cottageBrick,
        surfaceMaterial: 'stone',
        occluder: false,
      });
      pushBox(batches.stoneRib, chX, chBase + 4.5, chZ, 2.35, 0.42, 2.35);
      pushBox(batches.ironDark, chX - 0.4, chBase + 5.0, chZ, 0.4, 0.7, 0.4);
      pushBox(batches.ironDark, chX + 0.4, chBase + 5.0, chZ, 0.4, 0.7, 0.4);
    }
  }

  // Authored Striped Canvas Awning with wall-anchored horizontal support brackets
  function addAwning({ parent = root, cx, cy, cz, sx, sz }) {
    addSolidMesh({
      parent,
      cx,
      cy,
      cz,
      sx,
      sy: 0.36,
      sz,
      mat: palette.canvasAwning,
      surfaceMaterial: 'timber',
      occluder: false,
    });
    // Brass valence bar + horizontal support ribs flush beneath the awning (anchored into wall)
    pushBox(batches.brassAged, cx, cy - 0.2, cz, sx + 0.16, 0.14, sz + 0.16);
    const count = Math.max(2, Math.round(Math.max(sx, sz) / 5));
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : (i / (count - 1) - 0.5);
      const bx = sx > sz ? cx + frac * (sx - 1.2) : cx;
      const bz = sz >= sx ? cz + frac * (sz - 1.2) : cz;
      pushBox(batches.timberDark, bx, cy - 0.32, bz, sx > sz ? 0.24 : sx, 0.22, sz >= sx ? 0.24 : sz);
    }
  }

  // Authored Banded Crate
  function addBandedCrate(cx, cy, cz, s) {
    pushBox(batches.crateWood, cx, cy, cz, s, s, s);
    pushBox(batches.ironDark, cx, cy + s * 0.42, cz, s + 0.06, s * 0.12, s + 0.06);
    pushBox(batches.ironDark, cx, cy - s * 0.42, cz, s + 0.06, s * 0.12, s + 0.06);
    registerCollider(cx, cy, cz, s, s, s, 'timber', true);
  }

  // Authored Victorian Street Bench
  function addBench(cx, cz, rotY = 0) {
    const w = 3.2;
    const d = 1.15;
    pushBox(batches.timberDark, cx, 0.72, cz, w, 0.18, d, rotY);
    pushBox(batches.timberDark, cx, 1.35, cz - Math.cos(rotY) * 0.48, w, 0.52, 0.14, rotY);
    pushBox(batches.ironDark, cx - Math.cos(rotY) * 1.2, 0.38, cz + Math.sin(rotY) * 1.2, 0.22, 0.76, d, rotY);
    pushBox(batches.ironDark, cx + Math.cos(rotY) * 1.2, 0.38, cz - Math.sin(rotY) * 1.2, 0.22, 0.76, d, rotY);
    registerCollider(cx, 0.65, cz, rotY ? d : w, 1.3, rotY ? w : d, 'timber', true);
  }

  // =========================================================================
  // 1. CENTRAL TOWN SQUARE (Cobblestones, Curbs, Hero Clockwork Sundial)
  // =========================================================================
  addSolidMesh({
    cx: 0,
    cy: -0.5,
    cz: 0,
    sx: 260,
    sy: 1,
    sz: 260,
    mat: palette.cobblestone,
    surfaceMaterial: 'stone',
    occluder: false,
  });

  // Central Clockwork Sundial Fountain (Hero Landmark)
  addSolidMesh({ cx: 0, cy: 0.42, cz: 0, sx: 11.4, sy: 0.84, sz: 11.4, mat: palette.stoneRib });
  addSolidMesh({ cx: 0, cy: 1.25, cz: 0, sx: 7.4, sy: 0.85, sz: 7.4, mat: palette.stoneWall });
  addSolidMesh({ cx: 0, cy: 2.3, cz: 0, sx: 3.4, sy: 1.4, sz: 3.4, mat: palette.brassAged, surfaceMaterial: 'brass' });
  addSolidMesh({ cx: 0, cy: 3.8, cz: 0, sx: 1.7, sy: 1.8, sz: 1.7, mat: palette.brassMain, surfaceMaterial: 'brass' });
  // Four corner brass bollards on the plaza plinth (with solid collision!)
  for (const sx of [-4.8, 4.8]) {
    for (const sz of [-4.8, 4.8]) {
      pushBox(batches.brassAged, sx, 1.54, sz, 0.65, 1.4, 0.65);
      pushBox(batches.lanternGlass, sx, 2.45, sz, 0.42, 0.42, 0.42);
      registerCollider(sx, 1.75, sz, 0.65, 1.82, 0.65, 'brass', true);
    }
  }
  addGear({
    cx: 0,
    cy: 4.85,
    cz: 0,
    outerRadius: 3.4,
    innerRimRadius: 2.3,
    hubRadius: 0.85,
    toothCount: 16,
    thickness: 0.35,
    angularVelocity: 0.35,
    axleLength: 1.5,
    axleOffset: -0.6,
  });
  // Astrolabe brass rings crowning the sundial (connected via brass spindle pedestal)
  addSolidMesh({ cx: 0, cy: 5.5, cz: 0, sx: 0.48, sy: 1.1, sz: 0.48, mat: palette.brassMain, surfaceMaterial: 'brass', occluder: false });
  const astrolabe = new Group();
  astrolabe.position.set(0, 7.1, 0);
  const astroRingA = new Mesh(new TorusGeometry(1.7, 0.1, 8, 28), palette.brassBright);
  const astroRingB = new Mesh(new TorusGeometry(1.35, 0.08, 8, 24), palette.brassMain);
  astroRingB.rotation.x = Math.PI / 3;
  astroRingB.rotation.y = Math.PI / 4;
  const astroCore = new Mesh(new OctahedronGeometry(0.45, 0), palette.lanternGlass);
  astrolabe.add(astroRingA, astroRingB, astroCore);
  root.add(astrolabe);

  // Raised sidewalk curbs framing the square
  addSolidMesh({ cx: -24, cy: 0.25, cz: 0, sx: 6, sy: 0.5, sz: 58, mat: palette.stoneRib, occluder: false });
  addSolidMesh({ cx: 24, cy: 0.25, cz: 0, sx: 6, sy: 0.5, sz: 58, mat: palette.stoneRib, occluder: false });
  addSolidMesh({ cx: 0, cy: 0.25, cz: 27, sx: 54, sy: 0.5, sz: 6, mat: palette.stoneRib, occluder: false });

  // Banded crates & benches in the square
  const crateSpots = [
    [-8, 0.7, 10, 1.4],
    [-6.6, 0.5, 11.2, 1.0],
    [-7.8, 1.82, 10.1, 0.85],
    [9, 0.75, 12, 1.5],
    [10.8, 0.55, 11.5, 1.1],
    [-11, 0.6, -9, 1.2],
    [12, 0.6, -8, 1.2],
  ];
  for (const [x, y, z, s] of crateSpots) {
    addBandedCrate(x, y, z, s);
  }
  addBench(-12, 16, 0);
  addBench(12, 16, 0);
  addBench(-14, -14, 0);
  addBench(14, -14, 0);

  // =========================================================================
  // 2. MARKET PLAZA (West: x = -30 .. -75)
  // =========================================================================
  const marketGroup = new Group();
  root.add(marketGroup);
  addVictorianBuilding({ parent: marketGroup, cx: -38, cz: -18, sx: 14, sy: 18, sz: 16, mat: palette.cottageBrick, roofAxis: 'z' });
  addVictorianBuilding({ parent: marketGroup, cx: -38, cz: 14, sx: 14, sy: 15, sz: 16, mat: palette.cottagePlaster, roofAxis: 'z', isPlaster: true });
  addVictorianBuilding({ parent: marketGroup, cx: -62, cz: -4, sx: 16, sy: 22, sz: 24, mat: palette.stoneWall, roofAxis: 'z' });
  addVictorianBuilding({ parent: marketGroup, cx: -56, cz: 24, sx: 14, sy: 16, sz: 14, mat: palette.cottageBrick, roofAxis: 'x' });

  // Striped canvas awnings & overhead timber crossing beam anchored wall-to-wall
  addAwning({ parent: marketGroup, cx: -29.5, cy: 5.2, cz: -18, sx: 4.5, sz: 12 });
  addAwning({ parent: marketGroup, cx: -29.5, cy: 5.2, cz: 14, sx: 4.5, sz: 12 });
  addAwning({ parent: marketGroup, cx: -52.5, cy: 7.5, cz: -4, sx: 4.5, sz: 16 });
  addSolidMesh({ parent: marketGroup, cx: -49.5, cy: 11.5, cz: -13, sx: 10.5, sy: 0.65, sz: 2.2, mat: palette.timberMain, surfaceMaterial: 'timber' });

  // =========================================================================
  // 3. CLOCKMAKER'S ALLEY (East: x = +30 .. +75)
  // =========================================================================
  const alleyGroup = new Group();
  root.add(alleyGroup);
  addVictorianBuilding({ parent: alleyGroup, cx: 38, cz: -18, sx: 14, sy: 20, sz: 16, mat: palette.cottagePlaster, roofAxis: 'z', isPlaster: true });
  addVictorianBuilding({ parent: alleyGroup, cx: 38, cz: 14, sx: 14, sy: 17, sz: 16, mat: palette.stoneWall, roofAxis: 'z' });
  addVictorianBuilding({ parent: alleyGroup, cx: 60, cz: -2, sx: 15, sy: 24, sz: 28, mat: palette.cottageBrick, roofAxis: 'z' });

  // Overhead timber beams, brass pipes & solidly mounted alley gear
  addSolidMesh({ parent: alleyGroup, cx: 49, cy: 8.5, cz: -12, sx: 10, sy: 0.7, sz: 1.2, mat: palette.timberMain, surfaceMaterial: 'timber' });
  addSolidMesh({ parent: alleyGroup, cx: 49, cy: 13.5, cz: 4, sx: 10, sy: 0.7, sz: 1.2, mat: palette.timberMain, surfaceMaterial: 'timber' });
  addSolidMesh({ parent: alleyGroup, cx: 49, cy: 17.5, cz: -6, sx: 10, sy: 0.85, sz: 1.4, mat: palette.brassAged, surfaceMaterial: 'brass' });
  // Solid iron support girder under alley gear (eliminates floating shaft)
  addSolidMesh({ parent: alleyGroup, cx: 49, cy: 10.2, cz: -4, sx: 9.2, sy: 0.75, sz: 1.1, mat: palette.ironDark, surfaceMaterial: 'brass' });
  addGear({
    parent: alleyGroup,
    cx: 49,
    cy: 11.2,
    cz: -4,
    outerRadius: 3.6,
    innerRimRadius: 2.5,
    hubRadius: 0.9,
    toothCount: 18,
    thickness: 0.45,
    angularVelocity: -0.28,
    axleLength: 1.6,
    axleOffset: -0.55,
  });

  // =========================================================================
  // 4. LANTERN ROOFTOPS (South: z = +34 .. +72)
  // =========================================================================
  const southGroup = new Group();
  root.add(southGroup);
  addVictorianBuilding({ parent: southGroup, cx: -18, cz: 46, sx: 16, sy: 14, sz: 14, mat: palette.cottageBrick, roofAxis: 'x' });
  addVictorianBuilding({ parent: southGroup, cx: 18, cz: 46, sx: 16, sy: 16, sz: 14, mat: palette.cottagePlaster, roofAxis: 'x', isPlaster: true });
  addVictorianBuilding({ parent: southGroup, cx: 0, cz: 62, sx: 22, sy: 20, sz: 16, mat: palette.stoneWall, roofAxis: 'x' });
  addSolidMesh({ parent: southGroup, cx: 0, cy: 14.5, cz: 46, sx: 22, sy: 0.75, sz: 1.4, mat: palette.timberMain, surfaceMaterial: 'timber' });

  // =========================================================================
  // 5. GRAND SPIRE (North Hero Landmark: z = -52, rising to y = 42m)
  // =========================================================================
  const spireGroup = new Group();
  root.add(spireGroup);
  // Tiered masonry tower
  addSolidMesh({ parent: spireGroup, cx: 0, cy: 9, cz: -52, sx: 18, sy: 18, sz: 18, mat: palette.stoneWall });
  addSolidMesh({ parent: spireGroup, cx: 0, cy: 25, cz: -52, sx: 13.4, sy: 14, sz: 13.4, mat: palette.stoneRib });
  addSolidMesh({ parent: spireGroup, cx: 0, cy: 37, cz: -52, sx: 10.6, sy: 10, sz: 10.6, mat: palette.brassShadow, surfaceMaterial: 'brass', isGoal: true });

  // Corner Gothic stone buttresses & brass trim ledges (with solid climbable collision!)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(batches.stoneRib, sx * 9.2, 9.5, -52 + sz * 9.2, 2.2, 19, 2.2);
      registerCollider(sx * 9.2, 9.5, -52 + sz * 9.2, 2.2, 19, 2.2, 'stone', true);
      pushBox(batches.brassAged, sx * 6.9, 25, -52 + sz * 6.9, 1.1, 14.4, 1.1);
      registerCollider(sx * 6.9, 25, -52 + sz * 6.9, 1.1, 14.4, 1.1, 'brass', true);
      pushBox(batches.brassMain, sx * 5.4, 37, -52 + sz * 5.4, 0.9, 10.4, 0.9);
      registerCollider(sx * 5.4, 37, -52 + sz * 5.4, 0.9, 10.4, 0.9, 'brass', true);
    }
  }
  pushBox(batches.brassAged, 0, 18.2, -52, 19.6, 0.85, 19.6);
  registerCollider(0, 18.2, -52, 19.6, 0.85, 19.6, 'brass', true);
  pushBox(batches.brassAged, 0, 32.1, -52, 14.6, 0.8, 14.6);
  registerCollider(0, 32.1, -52, 14.6, 0.8, 14.6, 'brass', true);
  pushBox(batches.brassMain, 0, 42.1, -52, 12.2, 0.7, 12.2);
  registerCollider(0, 42.1, -52, 12.2, 0.7, 12.2, 'brass', true);

  // Tall glowing Gothic lancet windows on lower & mid Spire
  for (const wy of [6.5, 13.0]) {
    for (const wx of [-4.2, 0, 4.2]) {
      pushBox(batches.windowGlow, wx, wy, -42.85, 1.6, 3.8, 0.2);
      pushBox(batches.brassAged, wx, wy, -42.92, 2.0, 4.2, 0.16);
    }
  }
  for (const wx of [-3.2, 3.2]) {
    pushBox(batches.windowGlow, wx, 25.0, -45.15, 1.7, 5.2, 0.2);
  }

  // Copper cupola spire roof + golden finial
  const spireCone = new Mesh(new ConeGeometry(7.8, 14.5, 8), palette.copperPatina);
  spireCone.position.set(0, 49.4, -52);
  spireGroup.add(spireCone);
  const spireFinial = new Mesh(new CylinderGeometry(0.12, 0.35, 5.5, 8), palette.brassBright);
  spireFinial.position.set(0, 58.6, -52);
  spireGroup.add(spireFinial);
  const finialOrb = new Mesh(new OctahedronGeometry(0.65, 0), palette.lanternGlass);
  finialOrb.position.set(0, 61.5, -52);
  spireGroup.add(finialOrb);

  // Illuminated XII Clock Faces on South, East, and West sides with brass bezels
  const dialGeo = new CylinderGeometry(3.85, 3.85, 0.35, 32);
  const bezelGeo = new TorusGeometry(4.0, 0.24, 8, 32);
  const clockPlacements = [
    { pos: [0, 37, -46.55], rotY: 0 },
    { pos: [5.45, 37, -52], rotY: Math.PI / 2 },
    { pos: [-5.45, 37, -52], rotY: -Math.PI / 2 },
  ];
  for (const cp of clockPlacements) {
    const g = new Group();
    g.position.set(...cp.pos);
    g.rotation.y = cp.rotY;
    const face = new Mesh(dialGeo, palette.clockFaceGlass);
    face.rotation.x = Math.PI / 2;
    const bezel = new Mesh(bezelGeo, palette.brassBright);
    bezel.position.z = 0.16;
    g.add(face, bezel);
    spireGroup.add(g);
  }

  // Exterior climbing balconies & solidly bracketed gears on the Grand Spire (zero shaft gaps!)
  addSolidMesh({ parent: spireGroup, cx: 0, cy: 18.2, cz: -41.4, sx: 14.5, sy: 0.85, sz: 3.4, mat: palette.brassAged, surfaceMaterial: 'brass' });
  addSolidMesh({ parent: spireGroup, cx: 0, cy: 32.2, cz: -44.2, sx: 11.4, sy: 0.75, sz: 2.8, mat: palette.brassAged, surfaceMaterial: 'brass' });

  // Solid cantilevered support bracket anchoring left Spire gear directly into tower wall
  addSolidMesh({ parent: spireGroup, cx: -9.4, cy: 13.0, cz: -44, sx: 2.4, sy: 0.9, sz: 1.5, mat: palette.brassAged, surfaceMaterial: 'brass' });
  addGear({
    parent: spireGroup,
    cx: -9.8,
    cy: 14,
    cz: -44,
    outerRadius: 3.8,
    innerRimRadius: 2.6,
    hubRadius: 1.0,
    toothCount: 18,
    thickness: 0.5,
    angularVelocity: 0.25,
    axleLength: 1.6,
    axleOffset: -0.55,
  });

  // Solid cantilevered support arm anchoring right Spire gear directly into mid-tier tower wall
  addSolidMesh({ parent: spireGroup, cx: 8.5, cy: 23.0, cz: -45.6, sx: 4.4, sy: 0.9, sz: 1.8, mat: palette.brassAged, surfaceMaterial: 'brass' });
  addGear({
    parent: spireGroup,
    cx: 9.8,
    cy: 24,
    cz: -45,
    outerRadius: 3.4,
    innerRimRadius: 2.3,
    hubRadius: 0.9,
    toothCount: 16,
    thickness: 0.5,
    angularVelocity: -0.32,
    axleLength: 1.6,
    axleOffset: -0.55,
  });

  // =========================================================================
  // 6. AUTHORED VICTORIAN STREETLAMPS + WARM GROUND POOLS + FESTOON CABLES
  // =========================================================================
  const lampCoords = [
    [-16, 18], [16, 18], [-16, -16], [16, -16],
    [-28, 0], [28, 0], [0, -28], [0, 30],
    [-46, -10], [-46, 10], [46, -10], [46, 10],
    [-12, 38], [12, 38], [-16, 2], [16, 2],
    [-22, -32], [22, -32],
  ];
  const lampPositions = [];
  for (let i = 0; i < lampCoords.length; i++) {
    const [lx, lz] = lampCoords[i];
    // Flush cast-iron plinth + column + brass collar + lantern glass + tapered brass cap (no dark box on top!)
    pushBox(batches.ironDark, lx, 0.55, lz, 0.82, 1.1, 0.82);
    pushBox(batches.ironDark, lx, 4.05, lz, 0.36, 5.9, 0.36);
    pushBox(batches.brassAged, lx, 7.13, lz, 0.78, 0.26, 0.78);
    pushBox(batches.lanternGlass, lx, 7.84, lz, 0.78, 1.16, 0.78);
    pushBox(batches.brassAged, lx, 8.53, lz, 1.04, 0.22, 1.04);
    pushBox(batches.lampCaps, lx, 8.64, lz, 1.04, 0.52, 1.04);
    // Warm additive pool decal on cobblestones beneath lamp
    pushBox(batches.lanternPool, lx, 0.04, lz, 10.5, 10.5, 1, 0, -Math.PI / 2, 0);

    // Accurate flush colliders: plinth + post + lantern head
    registerCollider(lx, 0.55, lz, 0.82, 1.1, 0.82, 'brass', true);
    registerCollider(lx, 4.05, lz, 0.42, 5.9, 0.42, 'brass', true);
    registerCollider(lx, 7.84, lz, 0.96, 1.66, 0.96, 'brass', true);
    lampPositions.push(new Vector3(lx, 7.84, lz));
  }

  // Overhead catenary festoon cables with glowing lantern bulbs (visual swing corridors!)
  const cableSpans = [
    [new Vector3(-16, 7.8, 18), new Vector3(16, 7.8, 18)],
    [new Vector3(-16, 7.8, -16), new Vector3(16, 7.8, -16)],
    [new Vector3(-31, 14, -12), new Vector3(-54, 14, -12)],
    [new Vector3(31, 15, -12), new Vector3(53, 15, -12)],
    [new Vector3(-16, 12, 39), new Vector3(16, 12, 39)],
  ];
  for (const [pA, pB] of cableSpans) {
    const mid = new Vector3().lerpVectors(pA, pB, 0.5);
    mid.y -= 1.8;
    const curve = new CatmullRomCurve3([pA, mid, pB]);
    const tube = new Mesh(new TubeGeometry(curve, 14, 0.055, 5, false), palette.ironDark);
    root.add(tube);
    for (let k = 1; k <= 5; k++) {
      const pt = curve.getPoint(k / 6);
      pushBox(batches.lanternGlass, pt.x, pt.y - 0.3, pt.z, 0.32, 0.42, 0.32);
    }
  }

  // =========================================================================
  // 7. DISTANT VICTORIAN SKYLINE RING & PERIMETER WALL (With Solid Collision!)
  // =========================================================================
  pushBox(batches.stoneRib, 0, 2.8, -94, 192, 5.6, 2.2);
  registerCollider(0, 2.8, -94, 192, 5.6, 2.2, 'stone', true);
  pushBox(batches.stoneRib, 0, 2.8, 94, 192, 5.6, 2.2);
  registerCollider(0, 2.8, 94, 192, 5.6, 2.2, 'stone', true);
  pushBox(batches.stoneRib, -94, 2.8, 0, 2.2, 5.6, 192);
  registerCollider(-94, 2.8, 0, 2.2, 5.6, 192, 'stone', true);
  pushBox(batches.stoneRib, 94, 2.8, 0, 2.2, 5.6, 192);
  registerCollider(94, 2.8, 0, 2.2, 5.6, 192, 'stone', true);

  // 32 layered Victorian silhouette rowhouses, gables, & factory chimneys around radius 102–122m
  const skylineRoofs = [];
  for (let i = 0; i < 32; i++) {
    const ang = (i / 32) * Math.PI * 2;
    const rad = 104 + (i % 3) * 8;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad;
    const bw = 15 + ((i * 7) % 10);
    const bd = 13 + ((i * 5) % 8);
    const bh = 16 + ((i * 11) % 16);
    pushBox(batches.skyline, bx, bh * 0.5, bz, bw, bh, bd, -ang);
    // Hipped Victorian roof cap on every skyline building
    pushBox(skylineRoofs, bx, bh, bz, bw + 1.0, 5.2, bd + 1.0, -ang);
    // Occasional chimney or narrow belfry spire
    if (i % 2 === 0) {
      pushBox(batches.skyline, bx + Math.sin(ang) * (bw * 0.28), bh + 5.2, bz - Math.cos(ang) * (bw * 0.28), 2.1, 7.5, 2.1, -ang);
    }
    // Pair of warm distant attic windows
    const nx = -Math.cos(ang);
    const nz = -Math.sin(ang);
    const tx = -nz;
    const tz = nx;
    for (const off of [-2.4, 2.4]) {
      pushBox(
        batches.skylineWindow,
        bx + nx * (bd * 0.52) + tx * off,
        bh * 0.66,
        bz + nz * (bd * 0.52) + tz * off,
        1.5,
        2.1,
        0.35,
        -ang + Math.PI / 2,
      );
    }
  }

  // Flush all instanced architectural batches
  makeInstanced(unitBox, palette.timberDark, batches.timberDark, root, 'InstTimberDark');
  makeInstanced(unitBox, palette.timberTrim, batches.timberTrim, root, 'InstTimberTrim');
  makeInstanced(unitBox, palette.stoneRib, batches.stoneRib, root, 'InstStoneRib');
  makeInstanced(unitBox, palette.brassAged, batches.brassAged, root, 'InstBrassAged');
  makeInstanced(unitBox, palette.brassMain, batches.brassMain, root, 'InstBrassMain');
  makeInstanced(unitBox, palette.ironDark, batches.ironDark, root, 'InstIronDark');
  makeInstanced(unitBox, palette.cottageWindowGlow, batches.windowGlow, root, 'InstWindows');
  makeInstanced(unitBox, palette.lanternGlass, batches.lanternGlass, root, 'InstLanternGlass');
  makeInstanced(new PlaneGeometry(1, 1), palette.lanternPool, batches.lanternPool, root, 'InstLanternPools');
  makeInstanced(unitBox, palette.skylineSilhouette, batches.skyline, root, 'InstSkyline');
  makeInstanced(roofPrismGeo, palette.skylineSilhouette, skylineRoofs, root, 'InstSkylineRoofs');
  makeInstanced(roofPrismGeo, palette.brassAged, batches.lampCaps, root, 'InstLampCaps');
  makeInstanced(unitBox, palette.cottageWindowGlow, batches.skylineWindow, root, 'InstSkylineWin');
  makeInstanced(unitBox, palette.crateWood, batches.crateWood, root, 'InstCrates');

  // =========================================================================
  // 8. ATMOSPHERIC GOLDEN DUST MOTES
  // =========================================================================
  const dustCount = 140;
  const dustGeo = new SphereGeometry(0.065, 4, 4);
  const dustMesh = new InstancedMesh(dustGeo, palette.dustMote, dustCount);
  const dustData = [];
  for (let i = 0; i < dustCount; i++) {
    dustData.push({
      x: (Math.random() - 0.5) * 110,
      y: 1 + Math.random() * 32,
      z: (Math.random() - 0.5) * 110,
      speed: 0.2 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    });
  }
  root.add(dustMesh);

  let dustDensity = 1;
  let elapsed = 0;

  return {
    root,
    lampPositions,
    setDustDensity(d) {
      dustDensity = Math.max(0.25, Math.min(1, d));
      dustMesh.count = Math.floor(dustCount * dustDensity);
    },
    update(dt) {
      elapsed += dt;
      astrolabe.rotation.y = elapsed * 0.45;
      astroRingA.rotation.x = Math.sin(elapsed * 0.6) * 0.5;
      const count = Math.floor(dustCount * dustDensity);
      for (let i = 0; i < count; i++) {
        const d = dustData[i];
        const y = d.y + Math.sin(elapsed * d.speed + d.phase) * 0.6;
        const x = d.x + Math.cos(elapsed * d.speed * 0.7 + d.phase) * 0.4;
        _m.makeTranslation(x, y, d.z);
        dustMesh.setMatrixAt(i, _m);
      }
      dustMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
