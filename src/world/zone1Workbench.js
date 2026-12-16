import {
  BackSide,
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { CLOCK_GEAR_SPEED, WINDMILL_SPEED } from '../config/constants.js';
import {
  addInkEdges,
  applyStorybookAtmosphere,
  applyWorldBoxUVs,
  applyWorldCylUVs,
  createFloatingMotes,
  createFloorGlowMaterial,
  createVolumetricBeamMaterial,
  getStorybookMaterials,
  getWatercolorTextures,
  updateWatercolorTime,
} from '../render/watercolorToolkit.js';

const _tmpBox3 = new Box3();

const MAT_TILE_SCALE = {
  oakWood: 5.8,
  cedarWood: 4.4,
  paintedPlaster: 11.5,
  agedBrass: 3.8,
  darkIron: 4.0,
  leather: 4.8,
  velvetFelt: 3.4,
  porcelain: 4.2,
  terracottaBrick: 4.0,
  sageTimber: 4.6,
};

export const ZONE1_MEMORY_LINES = [
  "He always tapped the workbench twice with his knuckle before lifting his tools, just so I wouldn't startle.",
  'Whenever my silk tangled in his brass spectacles, he never brushed it away. He just laughed and squinted right through it.',
  'The great bell missed noon. It has never missed noon.',
];

export function buildZone1Workbench(scene, collisionWorld, puzzleSystem = null, renderer = null) {
  const root = new Group();
  root.name = 'Zone1Workbench';
  scene.add(root);

  // Sunlit morning watercolor atmosphere & floating golden dust motes
  applyStorybookAtmosphere(scene, renderer, 'morning');
  const dustMotes = createFloatingMotes(
    { minX: -28, maxX: 30, minY: 0.6, maxY: 28, minZ: -13, maxZ: 15 },
    165,
  );
  function markNoOcclude(obj) {
    if (obj) obj.userData.noCameraOcclude = true;
    return obj;
  }
  markNoOcclude(dustMotes.points);
  root.add(dustMotes.points);

  // 100% toolkit-driven shared materials & textures (zero ad-hoc PBR materials)
  const sb = getStorybookMaterials();
  const wcTex = getWatercolorTextures();

  const walkables = [];
  const movingParts = [];
  const rotatingPivots = [];
  const ivyCards = [];

  function addBox(x, y, z, w, h, d, matKey = 'oakWood', walkable = true, boxOpts = null, ink = true) {
    const mat = sb[matKey] || sb.oakWood;
    const geo = new BoxGeometry(w, h, d);
    if (matKey !== 'parchmentBlueprint' && matKey !== 'windowGlass') {
      applyWorldBoxUVs(geo, w, h, d, MAT_TILE_SCALE[matKey] || 4.8);
    }
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    const noOcc = Boolean(boxOpts && boxOpts.noCameraOcclude);
    if (noOcc) mesh.userData.noCameraOcclude = true;
    if (ink && walkable && Math.max(w, d) < 40 && !(boxOpts && boxOpts.noEdgeWrap)) {
      const edgeLine = addInkEdges(mesh, 32, 0.34);
      markNoOcclude(edgeLine);
    }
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
        surfaceMaterial: matKey === 'agedBrass' || matKey === 'darkIron' ? 'brass' : 'wood',
        ...(boxOpts || {}),
      });
      if (!noOcc) {
        collisionWorld.cameraOccluders.push(mesh);
      }
      walkables.push(mesh);
    }
    return mesh;
  }

  function addCyl(
    x,
    y,
    z,
    rTop,
    rBot,
    h,
    matKey = 'agedBrass',
    walkable = true,
    segs = 14,
    noCameraOcclude = false,
  ) {
    const mat = sb[matKey] || sb.agedBrass;
    const geo = new CylinderGeometry(rTop, rBot, h, segs);
    if (matKey !== 'windowGlass' && matKey !== 'oilGlass') {
      applyWorldCylUVs(
        geo,
        Math.max(rTop, rBot),
        h,
        MAT_TILE_SCALE[matKey] || 3.8,
        matKey === 'porcelain',
      );
    }
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (noCameraOcclude) mesh.userData.noCameraOcclude = true;
    root.add(mesh);
    if (walkable) {
      const matName = matKey === 'agedBrass' || matKey === 'darkIron' ? 'brass' : 'wood';
      const isTapered = Math.abs(rTop - rBot) > 0.22;
      const tiers = isTapered ? Math.max(3, Math.min(8, Math.round(h * 2))) : 1;
      const tierH = h / tiers;
      const yStart = y - h * 0.5;
      for (let t = 0; t < tiers; t++) {
        const frac = tiers === 1 ? 0.5 : (t + 0.5) / tiers;
        const r = rBot + (rTop - rBot) * frac;
        if (r < 0.12) continue;
        const ty = yStart + (t + 0.5) * tierH;
        const minY = ty - tierH * 0.5;
        const maxY = ty + tierH * 0.5;
        if (r > 0.85) {
          const b1 = r * 0.96;
          const b2 = r * 0.42;
          const b3 = r * 0.71;
          collisionWorld.addBox({ minX: x - b1, maxX: x + b1, minY, maxY, minZ: z - b2, maxZ: z + b2, climbable: true, surfaceMaterial: matName, noCameraOcclude });
          collisionWorld.addBox({ minX: x - b2, maxX: x + b2, minY, maxY, minZ: z - b1, maxZ: z + b1, climbable: true, surfaceMaterial: matName, noCameraOcclude });
          collisionWorld.addBox({ minX: x - b3, maxX: x + b3, minY, maxY, minZ: z - b3, maxZ: z + b3, climbable: true, surfaceMaterial: matName, noCameraOcclude });
        } else {
          collisionWorld.addBox({ minX: x - r, maxX: x + r, minY, maxY, minZ: z - r, maxZ: z + r, climbable: true, surfaceMaterial: matName, noCameraOcclude });
        }
      }
      if (!noCameraOcclude) {
        collisionWorld.cameraOccluders.push(mesh);
      }
      walkables.push(mesh);
    }
    return mesh;
  }

  function addMovingBox(parent, lx, ly, lz, w, h, d, matKey = 'agedBrass') {
    const mesh = new Mesh(new BoxGeometry(w, h, d), sb[matKey] || sb.agedBrass);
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
      surfaceMaterial: matKey === 'agedBrass' ? 'brass' : 'wood',
      mesh,
    });
    collisionWorld.cameraOccluders.push(mesh);
    walkables.push(mesh);
    movingParts.push({ mesh, colBox });
    return mesh;
  }

  // =========================================================================
  // 1. ENCLOSURE, WORKBENCH TABLETOP & LEATHER CATCH-APRON (64u x 30u x 34u)
  // =========================================================================
  // Solid oak tabletop (y: -1.6..0.0, top surface at y = 0)
  addBox(0, -0.8, 0, 64, 1.6, 30, 'oakWood', true, { noEdgeWrap: true }, false);
  // Continuous leather catch-apron safety bed beneath bench & front trough (y = -4.0)
  addBox(0, -4.6, 5.5, 68, 1.2, 45, 'leather', true, { noEdgeWrap: true }, false);

  // Raised watchmaker's wooden gallery curb (~1.4u tall) on West, North, East rims
  addBox(-31.4, 0.7, 0, 1.2, 1.4, 30.0, 'oakWood', true);
  addBox(0, 0.7, -14.4, 61.6, 1.4, 1.2, 'oakWood', true);
  addBox(31.4, 0.7, 0, 1.2, 1.4, 30.0, 'oakWood', true);

  // Workshop enclosing walls (West, North, East with tall Window Bay opening)
  addBox(-32.6, 17.0, 0, 1.2, 34.0, 32.0, 'paintedPlaster', true, null, false);
  addBox(0, 17.0, -15.6, 66.4, 34.0, 1.2, 'paintedPlaster', true, null, false);
  // East wall around casement window bay (opening: z in [-9, +9], y in [10.25, 30.0])
  addBox(31.8, 5.0, 0, 2.4, 10.0, 30.8, 'oakWood', true, null, false);
  addBox(31.8, 22.0, -12.3, 2.4, 24.0, 6.6, 'paintedPlaster', true, null, false);
  addBox(31.8, 22.0, 12.3, 2.4, 24.0, 6.6, 'paintedPlaster', true, null, false);
  addBox(31.8, 32.0, 0, 2.4, 4.0, 18.4, 'paintedPlaster', true, null, false);
  // Visual-only South-East plaster wall & wainscot continuation enclosing wide-screen landscape interior cleanly
  addBox(31.8, 17.0, 36.0, 2.4, 34.0, 41.0, 'paintedPlaster', false, { noCameraOcclude: true }, false);
  addBox(31.8, 5.0, 36.0, 2.5, 10.0, 41.0, 'oakWood', false, { noCameraOcclude: true }, false);
  // Overhead oak rafters for high-altitude swing anchors
  addBox(-18, 33.4, 0, 1.2, 1.2, 30.8, 'oakWood', true);
  addBox(0, 33.4, 0, 1.2, 1.2, 30.8, 'oakWood', true);
  addBox(18, 33.4, 0, 1.2, 1.2, 30.8, 'oakWood', true);
  // Cozy visual-only timber workshop ceiling resting atop rafters (never walkable, never occludes camera)
  addBox(0, 34.4, 14.0, 66.8, 0.8, 62.0, 'oakWood', false, { noCameraOcclude: true }, false);

  // South Watchmaker's Leather Catch-Apron flanking the central half-pulled drawer
  function addApronSlope(cx, width) {
    const slopeGeo = applyWorldBoxUVs(new BoxGeometry(width, 0.24, 7.6), width, 0.24, 7.6, 4.8);
    const slopeMesh = new Mesh(slopeGeo, sb.leather);
    slopeMesh.position.set(cx, -2.05, 18.2);
    slopeMesh.rotation.x = Math.atan2(3.8, 6.4);
    markNoOcclude(addInkEdges(slopeMesh, 30, 0.2));
    root.add(slopeMesh);
    collisionWorld.cameraOccluders.push(slopeMesh);
    for (let i = 0; i < 8; i++) {
      const f = (i + 0.5) / 8;
      addBox(
        cx,
        -0.25 - f * 3.65,
        15.05 + f * 6.3,
        width,
        0.35,
        0.9,
        'leather',
        true,
        { isRampStep: true },
        false,
      ).visible = false;
    }
  }
  addApronSlope(-19.0, 26.2);
  addApronSlope(19.0, 26.2);
  // Outer rolled leather catch lip & side cheeks
  addBox(0, -2.8, 25.8, 65.2, 2.4, 0.85, 'leather', true);
  addBox(-32.2, -1.9, 20.5, 0.8, 4.6, 11.4, 'leather', true);
  addBox(32.2, -1.9, 20.5, 0.8, 4.6, 11.4, 'leather', true);

  // =========================================================================
  // 2. WEST CORNER — SPINDLE'S NEST & FRAME 1 SIGHTLINE (x: -30 to -12)
  // =========================================================================
  // Open cedar watch-box lined with green velvet felt (Spawn Perch at -25.5, 0.34, 2.0)
  addBox(-25.5, 0.11, 2.0, 4.6, 0.24, 3.6, 'cedarWood', true);
  addBox(-25.5, 0.26, 2.0, 4.0, 0.08, 3.0, 'velvetFelt', true, null, false);
  addBox(-27.62, 0.4, 2.0, 0.36, 0.64, 3.6, 'cedarWood', true);
  addBox(-25.5, 0.4, 0.38, 4.6, 0.64, 0.36, 'cedarWood', true);
  addBox(-25.5, 0.4, 3.62, 4.6, 0.64, 0.36, 'cedarWood', true);
  addBox(-23.38, 0.25, 2.0, 0.36, 0.3, 3.6, 'cedarWood', true);
  addBox(-23.16, 0.34, 2.0, 0.14, 0.18, 0.55, 'agedBrass', false);
  // Open hinged watch-box lid propped on the North side (keeps East & West camera sightlines open)
  addBox(-25.5, 1.92, 0.08, 4.6, 2.84, 0.34, 'cedarWood', true);
  addBox(-25.5, 1.92, 0.26, 4.0, 2.3, 0.06, 'velvetFelt', false);

  // Soft Fresnel volumetric morning sunbeams pouring diagonally through the East casement window
  const sunbeamMat = createVolumetricBeamMaterial({
    color: 0xffdf94,
    opacity: 0.24,
    fresnelPower: 1.9,
    bottomFade: 0.34,
    topFade: 0.28,
  });
  const sunbeamA = markNoOcclude(
    new Mesh(new CylinderGeometry(2.2, 6.2, 34, 20, 1, true), sunbeamMat),
  );
  sunbeamA.position.set(13.5, 9.6, 1.2);
  sunbeamA.rotation.z = 1.08;
  const sunbeamB = markNoOcclude(
    new Mesh(new CylinderGeometry(1.8, 5.2, 30, 20, 1, true), sunbeamMat),
  );
  sunbeamB.position.set(3.5, 6.8, 2.2);
  sunbeamB.rotation.z = 1.08;
  const windowSunPool = markNoOcclude(
    new Mesh(new PlaneGeometry(16, 12), createFloorGlowMaterial({ color: 0xffecb8, opacity: 0.22 })),
  );
  windowSunPool.rotation.x = -Math.PI * 0.5;
  windowSunPool.position.set(6.0, 0.025, 1.8);
  root.add(sunbeamA, sunbeamB, windowSunPool);

  // Waist-high brass thimble of water (~0.72u tall) with glossy meniscus catching morning window sky
  addCyl(-22.0, 0.35, 3.8, 0.46, 0.36, 0.74, 'agedBrass', true, 16);
  const thimbleWater = markNoOcclude(
    new Mesh(new CylinderGeometry(0.41, 0.41, 0.04, 16), sb.creekWater),
  );
  thimbleWater.position.set(-22.0, 0.68, 3.8);
  const thimbleMeniscus = markNoOcclude(
    new Mesh(
      new TorusGeometry(0.36, 0.018, 6, 18),
      new MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.78 }),
    ),
  );
  thimbleMeniscus.rotation.x = Math.PI * 0.5;
  thimbleMeniscus.position.set(-22.0, 0.705, 3.8);
  const thimbleRim = markNoOcclude(new Mesh(new TorusGeometry(0.46, 0.04, 8, 16), sb.agedBrass));
  thimbleRim.rotation.x = Math.PI * 0.5;
  thimbleRim.position.set(-22.0, 0.72, 3.8);
  root.add(thimbleWater, thimbleMeniscus, thimbleRim);

  // Terraced stack of 3 leather-bound ledgers (~7u x 5u each)
  addBox(-17.8, 0.54, -5.8, 7.2, 1.12, 5.2, 'leather', true);
  addBox(-17.8, 0.54, -5.8, 6.8, 0.85, 5.28, 'parchment', false);
  addBox(-17.2, 1.64, -6.4, 6.8, 1.12, 5.0, 'leather', true);
  addBox(-17.2, 1.64, -6.4, 6.4, 0.85, 5.08, 'parchment', false);
  addBox(-16.6, 2.74, -7.0, 6.4, 1.12, 4.6, 'leather', true);
  addBox(-16.6, 2.74, -7.0, 6.0, 0.85, 4.68, 'parchment', false);

  // Tilted 30 cm wooden ruler (7.5u long) leaning cleanly as a ramp onto Ledger 2 (y = 2.2)
  const rulerGeo = applyWorldBoxUVs(new BoxGeometry(7.5, 0.16, 1.05), 7.5, 0.16, 1.05, 4.5);
  const rulerVisual = new Mesh(rulerGeo, sb.oakWood);
  rulerVisual.position.set(-23.8, 1.12, -4.4);
  rulerVisual.rotation.z = Math.atan2(2.2, 6.8);
  markNoOcclude(addInkEdges(rulerVisual, 32, 0.24));
  const rulerEdge = new Mesh(new BoxGeometry(7.52, 0.18, 0.14), sb.agedBrass);
  rulerEdge.position.set(0, 0, 0.48);
  rulerVisual.add(rulerEdge);
  root.add(rulerVisual);
  collisionWorld.cameraOccluders.push(rulerVisual);
  for (let i = 0; i < 16; i++) {
    const f = (i + 0.5) / 16;
    addBox(
      -27.2 + f * 6.8,
      f * 2.2 - 0.08,
      -4.4,
      0.52,
      0.2,
      1.05,
      'oakWood',
      true,
      { isRampStep: true },
      false,
    ).visible = false;
  }

  // Pinned hand-painted parchment Clock Tower blueprint on desk
  const blueprint = markNoOcclude(
    addBox(-20.5, 0.03, 7.6, 6.4, 0.06, 4.6, 'parchmentBlueprint', false),
  );
  markNoOcclude(addInkEdges(blueprint, 30, 0.3));
  for (const [tx, tz] of [[-23.4, 5.5], [-17.6, 5.5], [-23.4, 9.7], [-17.6, 9.7]]) {
    const tack = markNoOcclude(new Mesh(new CylinderGeometry(0.14, 0.14, 0.08, 8), sb.agedBrass));
    tack.position.set(tx, 0.08, tz);
    root.add(tack);
  }

  // Towering cold porcelain teacup & saucer (~2.84u tall, zero steam) + smooth curved C-handle
  addCyl(-14.0, 0.19, 8.2, 2.5, 1.65, 0.42, 'porcelain', true, 16);
  addCyl(-14.0, 1.6, 8.2, 1.65, 1.15, 2.48, 'porcelain', true, 16);
  // Keep exact existing walkable handle colliders invisible beneath smooth curved porcelain handle
  addBox(-15.7, 2.3, 8.2, 0.85, 0.28, 0.36, 'porcelain', true, null, false).visible = false;
  addBox(-16.15, 1.65, 8.2, 0.28, 1.55, 0.36, 'porcelain', true, null, false).visible = false;
  addBox(-15.7, 1.0, 8.2, 0.85, 0.28, 0.36, 'porcelain', true, null, false).visible = false;
  const cupHandle = markNoOcclude(
    new Mesh(new TorusGeometry(0.68, 0.14, 12, 26, Math.PI * 1.18), sb.porcelain),
  );
  cupHandle.position.set(-15.44, 1.65, 8.2);
  cupHandle.rotation.z = Math.PI * 0.41;
  const cupHandleTrim = markNoOcclude(
    new Mesh(new TorusGeometry(0.8, 0.022, 6, 22, Math.PI * 1.02), sb.agedBrass),
  );
  cupHandleTrim.position.set(-15.44, 1.65, 8.2);
  cupHandleTrim.rotation.z = Math.PI * 0.49;
  const coldTea = markNoOcclude(new Mesh(new CylinderGeometry(1.42, 1.42, 0.05, 14), sb.leather));
  coldTea.position.set(-14.0, 2.42, 8.2);
  root.add(cupHandle, cupHandleTrim, coldTea);

  // Half-open brass pocket watch on west/center desk (nestles Echo A)
  addCyl(-13.8, 0.21, 1.2, 1.5, 1.45, 0.46, 'agedBrass', true, 16);
  const watchDial = markNoOcclude(
    new Mesh(new CylinderGeometry(1.28, 1.28, 0.04, 16), sb.parchment),
  );
  watchDial.position.set(-13.8, 0.45, 1.2);
  root.add(watchDial);
  addBox(-13.8, 1.44, -0.35, 2.6, 2.24, 0.32, 'agedBrass', true);

  // =========================================================================
  // 3. CENTER DESK — MANTEL CLOCK, MAGNIFIER & SUNKEN DRAWER (x: -12 to +14)
  // =========================================================================
  // Open wooden mantel clock on green felt mat
  addBox(-5.0, 0.06, -4.8, 11.4, 0.12, 6.2, 'velvetFelt', true, null, false);
  addBox(-5.0, 0.56, -6.1, 9.6, 1.0, 3.0, 'cedarWood', true);
  addBox(-9.5, 4.2, -6.1, 0.9, 6.3, 2.8, 'cedarWood', true);
  addBox(-0.5, 4.2, -6.1, 0.9, 6.3, 2.8, 'cedarWood', true);
  addBox(-5.0, 4.2, -7.25, 9.6, 6.3, 0.5, 'cedarWood', true);
  addBox(-5.0, 7.7, -6.1, 10.6, 0.75, 3.4, 'cedarWood', true);

  // 2 interlocking walkable brass gears (strictly inside grid cell x in [-12, 0), z in [-12, 0))
  function addClockGear(gx, gy, gz, radius, teethCount, speed) {
    const axle = new Mesh(new CylinderGeometry(0.28, 0.28, 3.3, 10), sb.agedBrass);
    axle.rotation.x = Math.PI * 0.5;
    axle.position.set(gx, gy, gz - 1.9);
    root.add(axle);

    const gPivot = new Group();
    gPivot.position.set(gx, gy, gz);
    root.add(gPivot);
    const rim = new Mesh(new TorusGeometry(radius, 0.2, 8, 22), sb.agedBrass);
    gPivot.add(rim);
    const spokeA = new Mesh(new BoxGeometry(radius * 1.9, 0.26, 0.26), sb.agedBrass);
    const spokeB = new Mesh(new BoxGeometry(0.26, radius * 1.9, 0.26), sb.agedBrass);
    gPivot.add(spokeA, spokeB);

    for (let i = 0; i < teethCount; i++) {
      const ang = (i / teethCount) * Math.PI * 2;
      const tooth = addMovingBox(
        gPivot,
        Math.cos(ang) * radius,
        Math.sin(ang) * radius,
        0,
        0.72,
        0.46,
        0.74,
        'agedBrass',
      );
      tooth.rotation.z = ang;
    }
    rotatingPivots.push({ pivot: gPivot, axis: 'z', speed });
  }
  addClockGear(-6.8, 3.85, -3.35, 2.2, 8, CLOCK_GEAR_SPEED * 0.65);
  addClockGear(-2.7, 4.95, -3.35, 1.6, 6, -CLOCK_GEAR_SPEED * 0.9);

  // Tilted brass magnifying glass on stand + warm focused light patch on oak
  addCyl(6.2, 0.17, -2.0, 1.15, 1.25, 0.38, 'agedBrass', true, 14);
  addCyl(6.2, 2.0, -2.0, 0.16, 0.18, 3.4, 'agedBrass', true, 10);
  const magRing = new Mesh(new TorusGeometry(1.75, 0.16, 10, 22), sb.agedBrass);
  magRing.position.set(6.2, 4.85, -2.0);
  magRing.rotation.y = Math.PI * 0.5;
  magRing.rotation.x = 0.28;
  const magLens = markNoOcclude(
    new Mesh(new CylinderGeometry(1.62, 1.62, 0.06, 20), sb.windowGlass),
  );
  magLens.position.set(6.2, 4.85, -2.0);
  magLens.rotation.z = Math.PI * 0.5 - 0.28;
  root.add(magRing, magLens);
  // Walkable brass lens crown perch so Spindle can jump/crawl onto the magnifier
  addBox(6.2, 6.55, -2.0, 0.5, 0.35, 1.6, 'agedBrass', true);
  addBox(6.2, 3.25, -2.0, 0.5, 0.35, 1.6, 'agedBrass', true);
  const lightPatch = markNoOcclude(
    new Mesh(new PlaneGeometry(4.2, 4.2), createFloorGlowMaterial({ color: 0xfff0c0, opacity: 0.42 })),
  );
  lightPatch.rotation.x = -Math.PI * 0.5;
  lightPatch.position.set(3.6, 0.03, -1.6);
  root.add(lightPatch);

  // Spilled brass wire spools & watch springs for pounce/silk-bridge play
  addCyl(-4.6, 0.75, 3.6, 0.65, 0.65, 1.38, 'agedBrass', true, 12);
  addCyl(-4.6, 1.48, 3.6, 0.98, 0.98, 0.18, 'oakWood', true, 12);
  addCyl(-4.6, 0.07, 3.6, 0.98, 0.98, 0.18, 'oakWood', true, 12);
  addBox(1.8, 0.64, 5.2, 1.5, 1.32, 1.3, 'agedBrass', true);
  addCyl(-1.0, 0.17, 2.2, 1.0, 1.0, 0.38, 'agedBrass', true, 12);
  addCyl(8.8, 0.17, 2.6, 1.0, 1.0, 0.38, 'agedBrass', true, 12);

  // Half-pulled top tool drawer jutting out along front-center (sealed >=0.7u walls + under-bench back seal)
  addBox(0, -2.55, 17.8, 12.6, 0.75, 6.6, 'oakWood', true);
  addBox(0, -1.46, 14.78, 12.6, 2.92, 0.72, 'oakWood', true);
  addBox(-6.0, -1.25, 17.8, 0.72, 2.7, 6.6, 'oakWood', true);
  addBox(6.0, -1.25, 17.8, 0.72, 2.7, 6.6, 'oakWood', true);
  addBox(0, -1.12, 20.9, 12.8, 2.95, 0.78, 'cedarWood', true);
  addBox(0, -0.95, 21.55, 3.2, 0.45, 0.65, 'agedBrass', true);
  // Climbable tools seated flush on drawer floor (y = -2.175)
  addBox(-3.2, -1.83, 17.4, 2.6, 0.72, 0.72, 'cedarWood', true);
  addBox(-0.2, -1.96, 17.4, 3.6, 0.26, 0.26, 'darkIron', true);
  addBox(2.2, -2.04, 19.1, 3.6, 0.3, 0.48, 'agedBrass', true);
  addBox(-0.2, -1.64, 18.8, 0.32, 1.1, 3.2, 'oakWood', true);

  // =========================================================================
  // 4. NORTH WALL — PEGBOARD, GOOSENECK LAMP & APOTHECARY SHELVES (z: -15..-10)
  // =========================================================================
  addBox(0, 8.8, -14.8, 58.0, 13.5, 0.45, 'oakWood', true);

  // Climbable/swingable calipers, winding keys, hanging loops, and jeweler's loupes (flush-mounted into pegboard)
  addBox(-21.0, 9.6, -14.25, 0.55, 5.2, 0.9, 'darkIron', true);
  addBox(-20.0, 11.4, -14.05, 2.2, 0.45, 1.25, 'darkIron', true);
  addBox(-20.0, 8.0, -14.05, 2.2, 0.45, 1.25, 'darkIron', true);
  // Brass winding keys seated flush to pegboard
  for (const kx of [-13.0, 12.5]) {
    addBox(kx, 10.4, -14.25, 0.48, 3.8, 0.9, 'agedBrass', true);
    addBox(kx, 12.2, -14.1, 2.4, 0.55, 1.1, 'agedBrass', true);
  }
  // Hanging iron tool pegs / swing loops across pegboard (embedded into z = -14.7)
  for (let i = 0; i < 7; i++) {
    const px = -25.0 + i * 8.1;
    const py = 8.4 + (i % 2) * 3.6;
    addBox(px, py, -13.6, 0.9, 0.45, 2.3, 'darkIron', true);
  }
  // Jeweler's loupes on flush-mounted brackets
  addBox(-4.5, 11.5, -14.05, 0.45, 0.45, 1.4, 'darkIron', true);
  addCyl(-4.5, 11.5, -13.4, 0.72, 0.52, 0.9, 'agedBrass', true, 12);
  addBox(18.5, 9.4, -14.05, 0.45, 0.45, 1.4, 'darkIron', true);
  addCyl(18.5, 9.4, -13.4, 0.72, 0.52, 0.9, 'agedBrass', true, 12);

  // Arching brass gooseneck desk lamp (~16u tall) standing mid-bench (continuous elbow join)
  addCyl(1.5, 0.36, -9.2, 2.0, 2.2, 0.8, 'darkIron', true, 14);
  addCyl(1.5, 4.9, -9.2, 0.28, 0.32, 8.5, 'agedBrass', true, 10);
  addCyl(1.5, 11.9, -9.0, 0.26, 0.28, 6.4, 'agedBrass', true, 10);
  addBox(2.2, 15.1, -8.1, 1.8, 0.55, 2.0, 'agedBrass', true);
  addBox(3.1, 15.8, -6.9, 1.8, 0.55, 2.0, 'agedBrass', true);
  // Wide angled brass lamp shade (flat central lookout crown at y = 16.9)
  addCyl(3.8, 16.0, -5.8, 1.75, 3.1, 1.8, 'agedBrass', true, 16);
  const bulbMesh = markNoOcclude(new Mesh(new SphereGeometry(0.62, 12, 10), sb.lampBulb));
  bulbMesh.position.set(3.8, 14.8, -5.8);
  const lampBeamMat = createVolumetricBeamMaterial({
    color: 0xffd580,
    opacity: 0.28,
    fresnelPower: 1.75,
    bottomFade: 0.36,
    topFade: 0.16,
  });
  const lampCone = markNoOcclude(
    new Mesh(new CylinderGeometry(1.4, 5.2, 14.4, 22, 1, true), lampBeamMat),
  );
  lampCone.position.set(3.8, 7.6, -5.8);
  const lampFloorPool = markNoOcclude(
    new Mesh(new PlaneGeometry(10.5, 10.5), createFloorGlowMaterial({ color: 0xffd98a, opacity: 0.36 })),
  );
  lampFloorPool.rotation.x = -Math.PI * 0.5;
  lampFloorPool.position.set(3.8, 0.025, -5.8);
  root.add(bulbMesh, lampCone, lampFloorPool);

  // Staggered High Apothecary Timber Shelves (y = 17u and y = 27u)
  addBox(-13.5, 17.0, -12.8, 26.0, 0.65, 4.2, 'cedarWood', true);
  addBox(18.0, 17.0, -12.8, 18.0, 0.65, 4.2, 'cedarWood', true);
  addBox(0, 27.0, -12.8, 48.0, 0.65, 4.2, 'cedarWood', true);
  // Shelf brackets seated firmly into wall & underside of shelves
  for (const bx of [-24, -13, -3, 11, 24]) {
    addBox(bx, 15.65, -13.85, 0.55, 2.3, 2.5, 'oakWood', true);
  }
  for (const bx of [-20, -7, 7, 20]) {
    addBox(bx, 25.65, -13.85, 0.55, 2.3, 2.5, 'oakWood', true);
  }
  // Corked warm honey-tinted glass oil vials (walkable, non-occluding), parts drawers & boxed pendulum flush on shelves
  for (const [vx, vy] of [[-22, 17.31], [-18.5, 17.31], [14.5, 17.31], [19.0, 17.31], [-16, 27.31], [14, 27.31]]) {
    addCyl(vx, vy + 1.05, -12.6, 0.55, 0.58, 2.1, 'oilGlass', true, 12, true);
    addCyl(vx, vy + 2.25, -12.6, 0.36, 0.42, 0.45, 'cedarWood', true, 10);
    addCyl(vx, vy + 0.25, -12.6, 0.58, 0.58, 0.52, 'agedBrass', true, 10);
  }
  addBox(-11.0, 18.76, -12.8, 4.2, 2.9, 3.0, 'oakWood', true);
  addBox(23.5, 18.76, -12.8, 3.6, 2.9, 3.0, 'oakWood', true);
  // Boxed pendulum on upper shelf
  addBox(0, 28.86, -12.8, 6.2, 3.1, 3.0, 'cedarWood', true);
  addCyl(0, 28.6, -11.15, 0.85, 0.85, 0.3, 'agedBrass', false, 14, true);
  addBox(-8.5, 28.46, -12.8, 4.4, 2.3, 3.2, 'leather', true);
  addBox(9.5, 28.46, -12.8, 4.4, 2.3, 3.2, 'sageTimber', true);

  // =========================================================================
  // 5. EAST BAY — BALANCE SCALE, CASEMENT WINDOW & VALLEY VISTA (x: +14..+32)
  // =========================================================================
  // Deep timber window sill (y = 10.0, top y = 10.25, x: 26.8..34.0) & mullions
  addBox(30.4, 10.0, 0, 7.2, 0.5, 18.4, 'oakWood', true);
  addBox(31.0, 20.1, -9.1, 1.2, 19.8, 0.5, 'oakWood', true);
  addBox(31.0, 20.1, 9.1, 1.2, 19.8, 0.5, 'oakWood', true);
  addBox(30.8, 20.1, -3.4, 0.8, 19.8, 0.5, 'oakWood', true);
  addBox(30.8, 20.1, 3.4, 0.8, 19.8, 0.5, 'oakWood', true);
  // Outer upper transom bar (x = 31.35, clear of inner sliding sash track x = 30.35)
  addBox(31.35, 18.4, 0, 0.45, 0.5, 18.2, 'oakWood', true);
  // Solid fixed glass window panes (walkable so Spindle cannot clip through closed glass, non-occluding for camera)
  for (const pz of [-6.25, 6.25]) {
    addBox(31.1, 20.1, pz, 0.5, 19.6, 5.7, 'windowGlass', true, { noCameraOcclude: true }, false);
  }
  addBox(31.1, 24.2, 0, 0.5, 11.6, 6.8, 'windowGlass', true, { noCameraOcclude: true }, false);

  // Exterior potted ivy: preserve exact walkable pot & sill colliders, dress with smooth clay pot & lush ivy cards
  addCyl(32.5, 10.93, 1.9, 1.0, 0.74, 1.4, 'terracottaPot', true, 16);
  const potRim = markNoOcclude(new Mesh(new TorusGeometry(1.01, 0.09, 8, 18), sb.terracottaPot));
  potRim.rotation.x = Math.PI * 0.5;
  potRim.position.set(32.5, 11.58, 1.9);
  root.add(potRim);
  const potIvyCollider = addBox(32.6, 11.83, 1.9, 2.2, 0.72, 2.2, 'ivyLeaf', true, null, false);
  potIvyCollider.visible = false;
  const sillIvyCollider = addBox(33.1, 10.52, -0.4, 1.5, 0.58, 2.8, 'ivyLeaf', true, null, false);
  sillIvyCollider.visible = false;

  const ivyCardGeo = new PlaneGeometry(1, 1);
  const addIvyCard = (x, y, z, w, h, rx, ry, rz, swayPhase) => {
    const card = markNoOcclude(new Mesh(ivyCardGeo, sb.ivyCard));
    card.position.set(x, y, z);
    card.scale.set(w, h, 1);
    card.rotation.set(rx, ry, rz);
    card.raycast = () => {};
    root.add(card);
    ivyCards.push({ mesh: card, baseRx: rx, baseRz: rz, phase: swayPhase });
    return card;
  };
  // Lush 3-way crossed foliage crown bursting from terracotta pot (full from every viewing angle)
  addIvyCard(32.5, 12.12, 1.9, 2.9, 2.7, 0.14, -Math.PI * 0.5, 0.05, 0.2);
  addIvyCard(32.55, 12.1, 1.95, 2.8, 2.6, 0.16, -Math.PI * 0.22, -0.06, 1.1);
  addIvyCard(32.55, 12.1, 1.85, 2.8, 2.6, 0.16, -Math.PI * 0.78, 0.06, 2.0);
  // Crossed multi-angle trailing vines draping naturally OVER the outer wooden sill lip (zero edge-on strips)
  addIvyCard(33.35, 10.62, 0.35, 2.8, 2.6, 0.62, -Math.PI * 0.36, -0.06, 2.6);
  addIvyCard(33.4, 10.6, 0.25, 2.8, 2.6, 0.62, -Math.PI * 0.64, 0.06, 3.2);
  addIvyCard(33.45, 10.48, -0.95, 2.6, 2.5, 0.66, -Math.PI * 0.34, 0.08, 3.9);
  addIvyCard(33.5, 10.46, -1.05, 2.6, 2.5, 0.66, -Math.PI * 0.66, -0.08, 4.5);
  // Crossed trailing cascades hanging gracefully below the outer sill edge
  addIvyCard(33.92, 8.95, 0.9, 2.8, 3.8, 0.2, -Math.PI * 0.38, 0.05, 0.7);
  addIvyCard(33.92, 8.95, 0.9, 2.8, 3.8, 0.2, -Math.PI * 0.62, -0.05, 1.5);
  addIvyCard(33.92, 8.85, -1.1, 2.7, 3.7, 0.22, -Math.PI * 0.36, -0.05, 2.3);
  addIvyCard(33.92, 8.85, -1.1, 2.7, 3.7, 0.22, -Math.PI * 0.64, 0.05, 3.1);
  // Crossed upper window-frame corner ivy garlands framing the mullions
  addIvyCard(31.45, 17.7, 3.1, 2.4, 2.8, 0.14, -Math.PI * 0.36, 0.12, 4.2);
  addIvyCard(31.45, 17.7, 3.1, 2.4, 2.8, 0.14, -Math.PI * 0.64, -0.08, 4.8);
  addIvyCard(31.45, 17.6, -3.15, 2.3, 2.7, 0.14, -Math.PI * 0.36, -0.1, 5.4);
  addIvyCard(31.45, 17.6, -3.15, 2.3, 2.7, 0.14, -Math.PI * 0.64, 0.08, 6.0);

  // Antique brass balance scale assembly (seated flush into tabletop y = 0 with zero gap)
  addBox(19.5, 0.1, 4.2, 3.4, 0.28, 6.8, 'cedarWood', true);
  addCyl(19.5, 3.65, 4.2, 0.26, 0.34, 7.3, 'agedBrass', true, 10);
  addBox(19.5, 7.2, 4.2, 0.45, 0.45, 5.8, 'agedBrass', true);
  // South weighing pan platform (top 0.38) + low West chamfer lip (top 0.22) for snag-free block pushing/pulling
  addBox(19.5, 0.3, 6.4, 2.3, 0.16, 2.3, 'agedBrass', true);
  addBox(17.9, 0.1, 6.4, 1.2, 0.24, 2.2, 'cedarWood', true, { isRampStep: true });
  // Step pedestal near North end of scale bridging cleanly up toward the lowered counterweight
  addBox(21.0, 1.33, 1.6, 2.4, 2.74, 2.4, 'cedarWood', true);
  // Overhead brass pulley beam for counterweight chains
  addBox(24.4, 21.6, 2.2, 3.2, 0.5, 0.8, 'agedBrass', true);

  let scaleGate = null;
  const scaleChains = [];

  if (puzzleSystem) {
    // Puzzle 1 — Apothecary Balance Scale (Brass Gram Weight -> Pressure Plate -> Lowering Counterweight)
    scaleGate = puzzleSystem.addMovingGate({
      x: 24.4,
      y: 13.6,
      z: 2.2,
      w: 4.0,
      h: 0.65,
      d: 4.0,
      openDirection: -1,
      openOffsetY: 8.1,
      material: sb.agedBrass,
    });
    markNoOcclude(addInkEdges(scaleGate.mesh, 30, 0.28));
    walkables.push(scaleGate.mesh);
    // Decorative brass suspension chains connecting pulley beam down to counterweight tray
    for (const cz of [0.8, 3.6]) {
      const chain = markNoOcclude(new Mesh(new CylinderGeometry(0.06, 0.06, 1, 6), sb.agedBrass));
      chain.position.set(24.4, 17.6, cz);
      root.add(chain);
      scaleChains.push(chain);
    }

    puzzleSystem.addPressurePlate({
      x: 19.5,
      y: 0.38,
      z: 6.4,
      width: 1.5,
      mode: 'momentary',
      targets: [scaleGate],
    });
    const gramWeight = puzzleSystem.addPhysicsBlock({
      x: 15.0,
      y: 0.36,
      z: 6.4,
      size: 0.62,
      material: sb.agedBrass,
    });
    const knob = new Mesh(new CylinderGeometry(0.14, 0.16, 0.22, 8), sb.agedBrass);
    knob.position.y = 0.4;
    gramWeight.mesh.add(knob);
    markNoOcclude(addInkEdges(gramWeight.mesh, 30, 0.28));

    // Puzzle 2 — Brass Casement Latch (PullLever -> Sliding Oak-Framed Glass Sash sealing y: 10.2..18.3, z: -3.4..+3.4)
    const casementGate = puzzleSystem.addMovingGate({
      x: 30.35,
      y: 14.25,
      z: 0,
      w: 0.5,
      h: 8.1,
      d: 6.8,
      openDirection: 1,
      openOffsetY: 8.4,
      material: sb.windowGlass,
    });
    markNoOcclude(casementGate.mesh);
    if (casementGate.collider) casementGate.collider.noCameraOcclude = true;
    // Hide generic neon gate status strip on the hand-crafted oak casement window sash
    if (casementGate.mesh.children[0]) casementGate.mesh.children[0].visible = false;
    walkables.push(casementGate.mesh);
    // Add crisp oak sash frame & muntin crossbars as visual children so valley vista shows through!
    const topRail = new Mesh(new BoxGeometry(0.52, 0.35, 6.82), sb.oakWood);
    topRail.position.y = 3.88;
    const botRail = new Mesh(new BoxGeometry(0.52, 0.35, 6.82), sb.oakWood);
    botRail.position.y = -3.88;
    const midBarH = new Mesh(new BoxGeometry(0.5, 0.22, 6.76), sb.oakWood);
    const midBarV = new Mesh(new BoxGeometry(0.5, 8.0, 0.22), sb.oakWood);
    const leftStile = new Mesh(new BoxGeometry(0.52, 8.1, 0.32), sb.oakWood);
    leftStile.position.z = -3.24;
    const rightStile = new Mesh(new BoxGeometry(0.52, 8.1, 0.32), sb.oakWood);
    rightStile.position.z = 3.24;
    casementGate.mesh.add(topRail, botRail, midBarH, midBarV, leftStile, rightStile);

    const casementLever = puzzleSystem.addPullLever({
      x: 29.8,
      y: 17.0,
      z: -3.4,
      facing: new Vector3(-1, 0, 0),
      targets: [casementGate],
      baseMaterial: sb.darkIron,
      armMaterial: sb.agedBrass,
      workshopStyle: true,
    });
    markNoOcclude(casementLever.group);

    // 3 Grounded Memory Echo Collectibles (surfaceY + 0.7u, scoped IDs z1_echo_0..2)
    puzzleSystem.addCollectible({ x: -13.8, y: 1.14, z: 1.2, id: 'z1_echo_0' }); // A: Pocket Watch
    puzzleSystem.addCollectible({ x: 3.8, y: 17.6, z: -5.8, id: 'z1_echo_1' }); // B: Gooseneck Lamp
    puzzleSystem.addCollectible({ x: 3.2, y: -1.48, z: 17.2, id: 'z1_echo_2' }); // C: Sunken Drawer
  }

  // =========================================================================
  // 6. PAINTED VALLEY VISTA OUTSIDE CASEMENT WINDOW (Visual-Only Scenery)
  // =========================================================================
  const vista = markNoOcclude(new Group());
  vista.name = 'OutsideValleyVista';
  root.add(vista);

  // Sweeping curved hand-painted morning valley panorama with seamless top-sky feathering
  const panoGeo = new CylinderGeometry(195, 195, 148, 32, 1, true, Math.PI * 0.08, Math.PI * 0.84);
  const panoUv = panoGeo.attributes.uv;
  for (let i = 0; i < panoUv.count; i++) {
    panoUv.setX(i, 1 - panoUv.getX(i));
  }
  panoUv.needsUpdate = true;
  const panoMesh = new Mesh(
    panoGeo,
    new ShaderMaterial({
      uniforms: { uMap: { value: wcTex.valleyVista } },
      side: BackSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          float topFade = smoothstep(1.0, 0.82, vUv.y);
          float botFade = smoothstep(0.0, 0.06, vUv.y);
          gl_FragColor = vec4(tex.rgb, topFade * botFade);
        }
      `,
    }),
  );
  panoMesh.position.set(24, 28, 0);
  panoMesh.renderOrder = -6;
  vista.add(panoMesh);

  // Soft cool-blue atmospheric distance haze clones of toolkit materials so far landmarks melt into the misty valley
  const hazeCache = new Map();
  const hazeColor = new Color(0xa8c2d8);
  const getVistaMat = (matKey, hazeStrength = 0.34) => {
    const ck = `${matKey}_${hazeStrength}`;
    if (hazeCache.has(ck)) return hazeCache.get(ck);
    const base = sb[matKey] || sb.weatheredStone;
    const m = base.clone();
    m.color = m.color.clone().lerp(hazeColor, hazeStrength);
    if (m.emissive) {
      m.emissive.setHex(0x56708c);
      m.emissiveIntensity = hazeStrength * 0.28;
    }
    hazeCache.set(ck, m);
    return m;
  };
  const addVistaBox = (x, y, z, w, h, d, matKey, haze = 0.34) => {
    const geo = applyWorldBoxUVs(new BoxGeometry(w, h, d), w, h, d, 5.5);
    const m = new Mesh(geo, getVistaMat(matKey, haze));
    m.position.set(x, y, z);
    vista.add(m);
    return m;
  };
  const addVistaCyl = (x, y, z, rT, rB, h, matKey, segs = 12, haze = 0.34) => {
    const geo = applyWorldCylUVs(new CylinderGeometry(rT, rB, h, segs), Math.max(rT, rB), h, 5.5);
    const m = new Mesh(geo, getVistaMat(matKey, haze));
    m.position.set(x, y, z);
    vista.add(m);
    return m;
  };

  // Distant Frozen Clock Tower naturally scaled in the misty village center sightline (x = 166, z = -3.0)
  const ctBase = addVistaBox(166, 13.5, -3.0, 7.6, 31, 7.6, 'weatheredStone', 0.36);
  const ctCornice = addVistaBox(166, 29.6, -3.0, 8.8, 1.6, 8.8, 'weatheredStone', 0.36);
  const ctBelfry = addVistaBox(166, 33.4, -3.0, 6.6, 6.2, 6.6, 'weatheredStone', 0.36);
  const ctRoof = addVistaCyl(166, 41.2, -3.0, 0.4, 5.0, 10.2, 'terracottaShingle', 4, 0.32);
  markNoOcclude(addInkEdges(ctBase, 30, 0.14));
  markNoOcclude(addInkEdges(ctCornice, 30, 0.14));
  markNoOcclude(addInkEdges(ctBelfry, 30, 0.14));
  markNoOcclude(addInkEdges(ctRoof, 30, 0.14));
  addVistaBox(162.6, 33.4, -3.0, 0.35, 3.8, 2.6, 'darkIron', 0.28);
  const vSpire = new Mesh(new CylinderGeometry(0.11, 0.18, 4.5, 6), getVistaMat('darkIron', 0.32));
  vSpire.position.set(166, 48.2, -3.0);
  const vFace = new Mesh(new CylinderGeometry(2.65, 2.65, 0.32, 20), getVistaMat('parchment', 0.24));
  vFace.rotation.z = Math.PI * 0.5;
  vFace.position.set(162.05, 24.8, -3.0);
  const vRim = new Mesh(new TorusGeometry(2.75, 0.25, 8, 22), getVistaMat('agedBrass', 0.28));
  vRim.rotation.y = Math.PI * 0.5;
  vRim.position.set(161.92, 24.8, -3.0);
  // Stationary frozen hands stuck just shy of noon
  const vHour = new Mesh(new BoxGeometry(0.2, 1.55, 0.26), getVistaMat('darkIron', 0.24));
  vHour.position.set(161.7, 25.5, -2.9);
  const vMin = new Mesh(new BoxGeometry(0.2, 2.15, 0.19), getVistaMat('darkIron', 0.24));
  vMin.position.set(161.66, 25.8, -3.26);
  vMin.rotation.x = 0.22;
  vista.add(vSpire, vFace, vRim, vHour, vMin);

  // Distant Hilltop Windmill scaled to true far-ridge proportions and seated directly onto the upper-right green hilltop ridge
  const wmX = 176;
  const wmZ = 48;
  const wmBaseY = 25.8;
  const wmTower = addVistaCyl(wmX, wmBaseY + 3.9, wmZ, 1.15, 1.9, 8.2, 'paintedPlaster', 14, 0.3);
  addVistaCyl(wmX, wmBaseY + 1.1, wmZ, 1.78, 1.98, 2.4, 'weatheredStone', 14, 0.32);
  const wmCap = addVistaCyl(wmX, wmBaseY + 9.1, wmZ, 0.2, 1.52, 2.6, 'terracottaShingle', 12, 0.18);
  markNoOcclude(addInkEdges(wmTower, 40, 0.1));
  markNoOcclude(addInkEdges(wmCap, 40, 0.12));
  const vistaWindmillPivot = new Group();
  vistaWindmillPivot.position.set(wmX - 1.4, wmBaseY + 7.2, wmZ);
  vista.add(vistaWindmillPivot);
  const wmWoodMat = getVistaMat('oakWood', 0.2);
  const wmSailMat = getVistaMat('parchment', 0.24);
  const vHub = new Mesh(new CylinderGeometry(0.28, 0.32, 0.55, 10), wmWoodMat);
  vHub.rotation.z = Math.PI * 0.5;
  const vBladeA = new Mesh(new BoxGeometry(0.16, 8.8, 0.3), wmWoodMat);
  const vBladeB = new Mesh(new BoxGeometry(0.16, 0.3, 8.8), wmWoodMat);
  const vSailA1 = new Mesh(new BoxGeometry(0.08, 3.4, 0.78), wmSailMat);
  vSailA1.position.set(0.05, 2.35, 0.42);
  const vSailA2 = new Mesh(new BoxGeometry(0.08, 3.4, 0.78), wmSailMat);
  vSailA2.position.set(0.05, -2.35, -0.42);
  const vSailB1 = new Mesh(new BoxGeometry(0.08, 0.78, 3.4), wmSailMat);
  vSailB1.position.set(0.05, 0.42, 2.35);
  const vSailB2 = new Mesh(new BoxGeometry(0.08, 0.78, 3.4), wmSailMat);
  vSailB2.position.set(0.05, -0.42, -2.35);
  vistaWindmillPivot.add(vHub, vBladeA, vBladeB, vSailA1, vSailA2, vSailB1, vSailB2);

  const spawnPoint = new Vector3(-25.5, 0.34, 2.0);
  const spawnNormal = new Vector3(0, 1, 0);
  const spawnForward = new Vector3(1, 0, 0);
  let _breezeTime = 0;

  return {
    root,
    walkables,
    spawnPoint,
    spawnNormal,
    spawnForward,
    zoneId: 'zone1_workbench',
    memoryLines: ZONE1_MEMORY_LINES,
    updateTitleCamera(t, followCam) {
      if (!followCam) return;
      const fov = followCam.isPortrait ? 64 : 54;
      if (Math.abs(followCam.camera.fov - fov) > 0.05) {
        followCam.camera.fov = fov;
        followCam.camera.updateProjectionMatrix();
      }
      const x = -11.5 + Math.sin(t * 0.16) * 4.5;
      const y = 7.8 + Math.sin(t * 0.13 + 0.5) * 0.9;
      const z = 19.5 + Math.cos(t * 0.14) * 1.8;
      followCam.currentPos.set(x, y, z);
      followCam.currentLookAt.set(9.5, 8.2 + Math.cos(t * 0.12) * 0.5, -1.5);
      followCam.currentUp.set(0, 1, 0);
      followCam._applyCameraTransform(
        followCam.currentPos,
        followCam.currentLookAt,
        followCam.currentUp,
      );
    },
    update(dt) {
      const stepDt = Math.min(dt, 0.05);
      _breezeTime += stepDt;
      updateWatercolorTime(stepDt);
      dustMotes.update(stepDt);
      vistaWindmillPivot.rotation.x += WINDMILL_SPEED * 0.75 * stepDt;
      for (let i = 0; i < ivyCards.length; i++) {
        const ic = ivyCards[i];
        ic.mesh.rotation.z = ic.baseRz + Math.sin(_breezeTime * 1.35 + ic.phase) * 0.032;
        ic.mesh.rotation.x = ic.baseRx + Math.cos(_breezeTime * 0.95 + ic.phase) * 0.02;
      }

      for (let i = 0; i < movingParts.length; i++) {
        movingParts[i].mesh.userData.prevMatrixWorld.copy(movingParts[i].mesh.matrixWorld);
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
      if (scaleGate && scaleChains.length > 0) {
        const topY = 21.4;
        const botY = scaleGate.mesh.position.y + 0.32;
        const len = Math.max(0.2, topY - botY);
        const midY = (topY + botY) * 0.5;
        for (let i = 0; i < scaleChains.length; i++) {
          scaleChains[i].position.y = midY;
          scaleChains[i].scale.set(1, len, 1);
        }
      }
      // Safe exterior window boundary: gently catch Spindle onto the exterior sill ivy perch instead of the vista void
      const dbg = typeof window !== 'undefined' ? window.__SPINDLE__ : null;
      const spider = dbg && dbg.spider;
      if (spider && spider.pos) {
        const sp = spider.pos;
        if (sp.x > 34.4 || (sp.x > 33.4 && sp.y < 8.8)) {
          sp.set(32.0, 10.38, -0.4);
          if (spider.vel) spider.vel.set(0, 0, 0);
          if (spider.surfaceNormal) spider.surfaceNormal.set(0, 1, 0);
          spider.grounded = true;
          if (spider.isSwinging && dbg.grappleSystem && typeof dbg.grappleSystem.detach === 'function') {
            dbg.grappleSystem.detach();
          }
        }
      }
    },
    setDustDensity(density) {
      if (dustMotes.points && dustMotes.points.material) {
        dustMotes.points.material.opacity = 0.62 * Math.max(0.2, Math.min(1, density));
      }
    },
  };
}
