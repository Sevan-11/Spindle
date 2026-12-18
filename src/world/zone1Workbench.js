import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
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
  createCurvedHorizonVista,
  createFloatingMotes,
  createFloorGlowMaterial,
  createVolumetricBeamMaterial,
  getStorybookMaterials,
  getWatercolorTextures,
  seatOnSurface,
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

  // Strict visual-only decor container (never registered in walkables)
  const decorGroup = new Group();
  decorGroup.name = 'Zone1Decor';
  root.add(decorGroup);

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
  decorGroup.add(dustMotes.points);

  // 100% toolkit-driven shared materials & textures (zero ad-hoc PBR materials)
  const sb = getStorybookMaterials();
  const wcTex = getWatercolorTextures();

  const walkables = [];
  const movingParts = [];
  const rotatingPivots = [];
  const ivyCards = [];
  const seatedProps = [];
  const meshColliders = new Map();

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
    if (boxOpts && boxOpts.isWindowGlass) mesh.userData.isWindowGlass = true;
    if (ink && walkable && Math.max(w, d) < 40 && !(boxOpts && boxOpts.noEdgeWrap)) {
      const edgeLine = addInkEdges(mesh, 32, 0.34);
      markNoOcclude(edgeLine);
    }
    (walkable ? root : decorGroup).add(mesh);
    if (walkable) {
      const col = collisionWorld.addBox({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        climbable: true,
        surfaceMaterial: matKey === 'agedBrass' || matKey === 'darkIron' ? 'brass' : 'wood',
        mesh,
        ...(boxOpts || {}),
      });
      meshColliders.set(mesh, [col]);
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
    (walkable ? root : decorGroup).add(mesh);
    if (walkable) {
      const matName = matKey === 'agedBrass' || matKey === 'darkIron' ? 'brass' : 'wood';
      const isTapered = Math.abs(rTop - rBot) > 0.22;
      const tiers = isTapered ? Math.max(3, Math.min(8, Math.round(h * 2))) : 1;
      const tierH = h / tiers;
      const yStart = y - h * 0.5;
      const cols = [];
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
          cols.push(collisionWorld.addBox({ minX: x - b1, maxX: x + b1, minY, maxY, minZ: z - b2, maxZ: z + b2, climbable: true, surfaceMaterial: matName, noCameraOcclude, mesh }));
          cols.push(collisionWorld.addBox({ minX: x - b2, maxX: x + b2, minY, maxY, minZ: z - b1, maxZ: z + b1, climbable: true, surfaceMaterial: matName, noCameraOcclude, mesh }));
          cols.push(collisionWorld.addBox({ minX: x - b3, maxX: x + b3, minY, maxY, minZ: z - b3, maxZ: z + b3, climbable: true, surfaceMaterial: matName, noCameraOcclude, mesh }));
        } else {
          cols.push(collisionWorld.addBox({ minX: x - r, maxX: x + r, minY, maxY, minZ: z - r, maxZ: z + r, climbable: true, surfaceMaterial: matName, noCameraOcclude, mesh }));
        }
      }
      meshColliders.set(mesh, cols);
      if (!noCameraOcclude) {
        collisionWorld.cameraOccluders.push(mesh);
      }
      walkables.push(mesh);
    }
    return mesh;
  }

  /**
   * Seats a static prop mesh flush onto `surfaceY` via `seatOnSurface`, shifts all
   * paired collision boxes by the exact same `dy`, and records it for grounding audits.
   */
  function seatProp(mesh, surfaceY, name = '', sinkEpsilon = 0.01) {
    if (!mesh) return mesh;
    const { dy } = seatOnSurface(mesh, surfaceY, sinkEpsilon);
    const cols = meshColliders.get(mesh);
    if (cols && Math.abs(dy) > 1e-5) {
      for (let i = 0; i < cols.length; i++) {
        if (!cols[i]) continue;
        cols[i].minY += dy;
        cols[i].maxY += dy;
      }
    }
    if (name) {
      seatedProps.push({ name, mesh, expectedSupportY: surfaceY });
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
  // SHARED EAST CASEMENT WINDOW CONSTANTS (Single-Coordinate Assembly)
  // =========================================================================
  const WINDOW_X = 31.4;
  const WALL_THICK = 2.4;
  const SILL_Y = 10.0;
  const SILL_H = 0.9;
  const SILL_TOP_Y = SILL_Y + SILL_H * 0.5; // 10.45
  const WINDOW_W = 18.0; // Clear bay Z in [-9.0, +9.0]
  const WINDOW_H = 19.6; // Clear bay Y in [10.45, 30.05]
  const WINDOW_TOP_Y = SILL_TOP_Y + WINDOW_H; // 30.05
  const WINDOW_Z_MIN = -WINDOW_W * 0.5; // -9.0
  const WINDOW_Z_MAX = WINDOW_W * 0.5; // +9.0
  const FRAME_THICK = 0.9;
  const FRAME_DEPTH = 1.25;
  const GLASS_THICK = 0.85;
  const GLASS_INSET = 0.2;
  const MULLION_Z = 3.4;
  const TRANSOM_Y = 18.55;

  // =========================================================================
  // 1. WATERTIGHT ARCHITECTURAL ROOM SHELL, WORKBENCH & SOLID CATCH-APRON
  // =========================================================================
  // Solid oak tabletop (y: -1.6..0.0, top surface at y = 0)
  addBox(0, -0.8, 0, 64, 1.6, 30, 'oakWood', true, { noEdgeWrap: true }, false);
  // Solid under-desk cabinet fascia & backing sealing the entire tabletop underside down to y = -4.8
  addBox(-19.2, -3.1, 0, 25.8, 3.4, 30.0, 'oakWood', true, { noEdgeWrap: true }, false);
  addBox(19.2, -3.1, 0, 25.8, 3.4, 30.0, 'oakWood', true, { noEdgeWrap: true }, false);
  addBox(0, -3.1, -0.4, 13.4, 3.4, 29.2, 'oakWood', true, { noEdgeWrap: true }, false);
  // Continuous flat solid trough floor at y = -4.0 (>= 1.6u thick extending downward)
  addBox(0, -4.8, 6.0, 69.0, 1.6, 48.0, 'leather', true, { noEdgeWrap: true }, false);

  // Raised watchmaker's wooden gallery curb (~1.4u tall) on West, North, East rims
  addBox(-31.4, 0.7, 0, 1.2, 1.4, 30.0, 'oakWood', true);
  addBox(0, 0.7, -14.4, 61.6, 1.4, 1.2, 'oakWood', true);
  addBox(WINDOW_X - WALL_THICK * 0.5 - 0.1, 0.7, 0, 1.2, 1.4, 30.0, 'oakWood', true);

  // Watertight workshop enclosing walls (>= 1.6u thick, overlapping corners, extending y: -6..35)
  // West wall (covers entire bench + apron + back room depth z: -17..+29)
  addBox(-32.8, 14.5, 6.0, 1.6, 41.0, 46.0, 'paintedPlaster', true, { noEdgeWrap: true }, false);
  // North wall (overlaps West & East walls cleanly)
  addBox(0, 14.5, -15.8, 68.4, 41.0, 1.6, 'paintedPlaster', true, { noEdgeWrap: true }, false);
  // South workshop back wall (seals behind watch-box, drawer, and apron — zero sky gap looking South!)
  addBox(0, 14.5, 27.6, 68.4, 41.0, 1.6, 'paintedPlaster', false, { noCameraOcclude: true }, false);
  addBox(0, 2.5, 26.9, 66.8, 17.0, 0.6, 'oakWood', false, { noCameraOcclude: true }, false);

  // East wall cutout derived from shared WINDOW_X / WINDOW_Z_MIN / WINDOW_Z_MAX / SILL_Y / WINDOW_TOP_Y
  const eastSouthLen = 28.4 - WINDOW_Z_MAX;
  const eastNorthLen = WINDOW_Z_MIN - -16.6;
  const eastHeaderBot = WINDOW_TOP_Y - 0.15;
  const eastHeaderH = 35.0 - eastHeaderBot;
  addBox(WINDOW_X, 2.0, 5.9, WALL_THICK, 16.0, 45.0, 'oakWood', true, { noEdgeWrap: true }, false);
  addBox(
    WINDOW_X,
    22.5,
    -16.6 + eastNorthLen * 0.5,
    WALL_THICK,
    25.0,
    eastNorthLen,
    'paintedPlaster',
    true,
    { noEdgeWrap: true },
    false,
  );
  addBox(
    WINDOW_X,
    22.5,
    WINDOW_Z_MAX + eastSouthLen * 0.5,
    WALL_THICK,
    25.0,
    eastSouthLen,
    'paintedPlaster',
    true,
    { noEdgeWrap: true },
    false,
  );
  addBox(
    WINDOW_X,
    eastHeaderBot + eastHeaderH * 0.5,
    0,
    WALL_THICK,
    eastHeaderH,
    WINDOW_W,
    'paintedPlaster',
    true,
    { noEdgeWrap: true },
    false,
  );
  // Exterior workshop wall cheeks & under-sill masonry apron aligned to WINDOW_X
  const extWallX = WINDOW_X + WALL_THICK * 0.5 + 0.55;
  addBox(extWallX, 2.0, 5.9, 1.2, 16.0, 45.0, 'weatheredStone', false, { noCameraOcclude: true }, false);
  addBox(extWallX, 22.5, WINDOW_Z_MIN - 7.5, 1.2, 25.0, 15.0, 'paintedPlaster', false, { noCameraOcclude: true }, false);
  addBox(extWallX, 22.5, WINDOW_Z_MAX + 7.5, 1.2, 25.0, 15.0, 'paintedPlaster', false, { noCameraOcclude: true }, false);
  addBox(extWallX, eastHeaderBot + eastHeaderH * 0.5, 0, 1.2, eastHeaderH, 45.0, 'oakWood', false, { noCameraOcclude: true }, false);
  // Overlapping interior corner timber pilasters (seals vertical wall corners completely)
  addBox(-31.9, 17.0, -14.9, 1.0, 35.0, 1.0, 'oakWood', false, { noCameraOcclude: true }, false);
  addBox(WINDOW_X - WALL_THICK * 0.5 + 0.1, 17.0, -14.9, 1.0, 35.0, 1.0, 'oakWood', false, { noCameraOcclude: true }, false);
  addBox(-31.9, 17.0, 26.6, 1.0, 35.0, 1.0, 'oakWood', false, { noCameraOcclude: true }, false);
  addBox(WINDOW_X - WALL_THICK * 0.5 + 0.1, 17.0, 26.6, 1.0, 35.0, 1.0, 'oakWood', false, { noCameraOcclude: true }, false);

  // Overhead oak rafters for high-altitude swing anchors
  addBox(-18, 33.4, 0, 1.2, 1.2, 31.6, 'oakWood', true);
  addBox(0, 33.4, 0, 1.2, 1.2, 31.6, 'oakWood', true);
  addBox(18, 33.4, 0, 1.2, 1.2, 31.6, 'oakWood', true);
  // Full watertight workshop timber ceiling resting atop rafters & overlapping all 4 walls
  addBox(0, 34.5, 6.0, 69.0, 1.2, 46.4, 'oakWood', false, { noCameraOcclude: true }, false);

  // South Watchmaker's Leather Catch-Apron: ONE solid tilted slab per side (ZERO stair boxes, ZERO trough protrusions!)
  // Top face runs flush from desk lip (z=15.0, y=-0.005) down through trough floor (z=21.8, y=-4.0) to (z=22.0, y=-4.12).
  // Bottom/back faces are tucked strictly behind the desk & below y=-4.0 so nothing protrudes into the open trough.
  function addApronSlope(cx, width) {
    const z0 = 15.0;
    const y0 = -0.005;
    const z1 = 22.0;
    const y1 = -4.12;
    const dz = z1 - z0;
    const dy = y0 - y1;
    const slopeAngle = Math.atan2(dy, dz);
    const slopeLen = Math.hypot(dz, dy);
    const slabThick = 1.2;
    const midY = (y0 + y1) * 0.5;
    const midZ = (z0 + z1) * 0.5;
    const ny = Math.cos(slopeAngle);
    const nz = Math.sin(slopeAngle);

    const slopeGeo = applyWorldBoxUVs(
      new BoxGeometry(width, slabThick, slopeLen),
      width,
      slabThick,
      slopeLen,
      4.8,
    );
    const slopeMesh = new Mesh(slopeGeo, sb.leather);
    slopeMesh.name = cx < 0 ? 'CatchApronSlopeW' : 'CatchApronSlopeE';
    slopeMesh.position.set(cx, midY - ny * slabThick * 0.5, midZ - nz * slabThick * 0.5);
    slopeMesh.rotation.x = slopeAngle;
    markNoOcclude(addInkEdges(slopeMesh, 30, 0.2));
    root.add(slopeMesh);
    collisionWorld.addOrientedBox(slopeMesh, {
      halfW: width * 0.5,
      halfH: slabThick * 0.5,
      halfD: slopeLen * 0.5,
      climbable: true,
      surfaceMaterial: 'leather',
    });
    collisionWorld.cameraOccluders.push(slopeMesh);
    walkables.push(slopeMesh);
    return slopeMesh;
  }
  addApronSlope(-19.35, 25.7);
  addApronSlope(19.35, 25.7);
  // Outer rolled leather catch lip & solid side cheeks (>= 1.1u thick, overlapping floor & walls)
  addBox(0, -2.6, 25.9, 65.8, 3.2, 1.2, 'leather', true);
  addBox(-32.2, -2.0, 20.5, 1.1, 4.4, 12.2, 'leather', true);
  addBox(32.2, -2.0, 20.5, 1.1, 4.4, 12.2, 'leather', true);

  // =========================================================================
  // 2. WEST CORNER — SPINDLE'S NEST & FRAME 1 SIGHTLINE (x: -30 to -12)
  // =========================================================================
  // Open cedar watch-box lined with green velvet felt (Spawn Perch at -25.5, 0.34, 2.0)
  seatProp(addBox(-25.5, 0.11, 2.0, 4.6, 0.24, 3.6, 'cedarWood', true), 0, 'WatchBoxBase');
  seatProp(addBox(-25.5, 0.26, 2.0, 4.0, 0.08, 3.0, 'velvetFelt', true, null, false), 0.23, 'WatchBoxFelt');
  seatProp(addBox(-27.62, 0.4, 2.0, 0.36, 0.64, 3.6, 'cedarWood', true), 0, 'WatchBoxWallW');
  seatProp(addBox(-25.5, 0.4, 0.38, 4.6, 0.64, 0.36, 'cedarWood', true), 0, 'WatchBoxWallN');
  seatProp(addBox(-25.5, 0.4, 3.62, 4.6, 0.64, 0.36, 'cedarWood', true), 0, 'WatchBoxWallS');
  seatProp(addBox(-23.38, 0.25, 2.0, 0.36, 0.3, 3.6, 'cedarWood', true), 0, 'WatchBoxWallE');
  addBox(-23.16, 0.34, 2.0, 0.14, 0.18, 0.55, 'agedBrass', false);
  // Open hinged watch-box lid propped on the North side (keeps East & West camera sightlines open)
  seatProp(addBox(-25.5, 1.92, 0.08, 4.6, 2.84, 0.34, 'cedarWood', true), 0.5, 'WatchBoxLid');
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
  decorGroup.add(sunbeamA, sunbeamB, windowSunPool);

  // Waist-high brass thimble of water (~0.72u tall) with glossy meniscus catching morning window sky
  seatProp(addCyl(-22.0, 0.35, 3.8, 0.46, 0.36, 0.74, 'agedBrass', true, 16), 0, 'BrassThimble');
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
  decorGroup.add(thimbleWater, thimbleMeniscus, thimbleRim);

  // Terraced stack of 3 leather-bound ledgers (~7u x 5u each) seated flush on desk & each other
  seatProp(addBox(-17.8, 0.54, -5.8, 7.2, 1.12, 5.2, 'leather', true), 0, 'Ledger1');
  addBox(-17.8, 0.55, -5.8, 6.8, 0.85, 5.28, 'parchment', false);
  seatProp(addBox(-17.2, 1.64, -6.4, 6.8, 1.12, 5.0, 'leather', true), 1.11, 'Ledger2');
  addBox(-17.2, 1.65, -6.4, 6.4, 0.85, 5.08, 'parchment', false);
  seatProp(addBox(-16.6, 2.74, -7.0, 6.4, 1.12, 4.6, 'leather', true), 2.22, 'Ledger3');
  addBox(-16.6, 2.75, -7.0, 6.0, 0.85, 4.68, 'parchment', false);

  // Tilted 30 cm wooden ruler (7.5u long) leaning cleanly as a ramp onto Ledger 2 (y = 2.2)
  const rulerGeo = applyWorldBoxUVs(new BoxGeometry(7.5, 0.16, 1.05), 7.5, 0.16, 1.05, 4.5);
  const rulerVisual = new Mesh(rulerGeo, sb.oakWood);
  rulerVisual.position.set(-23.8, 1.12, -4.4);
  rulerVisual.rotation.z = Math.atan2(2.2, 6.8);
  markNoOcclude(addInkEdges(rulerVisual, 32, 0.24));
  const rulerEdge = new Mesh(new BoxGeometry(7.52, 0.18, 0.14), sb.agedBrass);
  rulerEdge.position.set(0, 0, 0.48);
  rulerVisual.add(rulerEdge);
  decorGroup.add(rulerVisual);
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
    seatProp(addBox(-20.5, 0.03, 7.6, 6.4, 0.06, 4.6, 'parchmentBlueprint', false), 0, 'Blueprint', 0.005),
  );
  markNoOcclude(addInkEdges(blueprint, 30, 0.3));
  for (const [tx, tz] of [[-23.4, 5.5], [-17.6, 5.5], [-23.4, 9.7], [-17.6, 9.7]]) {
    const tack = markNoOcclude(new Mesh(new CylinderGeometry(0.14, 0.14, 0.08, 8), sb.agedBrass));
    tack.position.set(tx, 0.08, tz);
    decorGroup.add(tack);
  }

  // Towering cold porcelain teacup & saucer (~2.84u tall, zero steam) + smooth curved C-handle
  seatProp(addCyl(-14.0, 0.19, 8.2, 2.5, 1.65, 0.42, 'porcelain', true, 16), 0, 'PorcelainSaucer');
  seatProp(addCyl(-14.0, 1.6, 8.2, 1.65, 1.15, 2.48, 'porcelain', true, 16), 0.38, 'PorcelainTeacup');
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
  decorGroup.add(cupHandle, cupHandleTrim, coldTea);

  // Half-open brass pocket watch on west/center desk (nestles Echo A)
  seatProp(addCyl(-13.8, 0.21, 1.2, 1.5, 1.45, 0.46, 'agedBrass', true, 16), 0, 'PocketWatch');
  const watchDial = markNoOcclude(
    new Mesh(new CylinderGeometry(1.28, 1.28, 0.04, 16), sb.parchment),
  );
  watchDial.position.set(-13.8, 0.45, 1.2);
  decorGroup.add(watchDial);
  seatProp(addBox(-13.8, 1.44, -0.35, 2.6, 2.24, 0.32, 'agedBrass', true), 0.32, 'PocketWatchLid');

  // =========================================================================
  // 3. CENTER DESK — MANTEL CLOCK, MAGNIFIER & SUNKEN DRAWER (x: -12 to +14)
  // =========================================================================
  // Open wooden mantel clock on green felt mat
  seatProp(addBox(-5.0, 0.06, -4.8, 11.4, 0.12, 6.2, 'velvetFelt', true, null, false), 0, 'ClockFeltMat');
  seatProp(addBox(-5.0, 0.56, -6.1, 9.6, 1.0, 3.0, 'cedarWood', true), 0.11, 'MantelClockBase');
  addBox(-9.5, 4.2, -6.1, 0.9, 6.3, 2.8, 'cedarWood', true);
  addBox(-0.5, 4.2, -6.1, 0.9, 6.3, 2.8, 'cedarWood', true);
  addBox(-5.0, 4.2, -7.25, 9.6, 6.3, 0.5, 'cedarWood', true);
  addBox(-5.0, 7.7, -6.1, 10.6, 0.75, 3.4, 'cedarWood', true);

  // 2 interlocking walkable brass gears (strictly inside grid cell x in [-12, 0), z in [-12, 0))
  function addClockGear(gx, gy, gz, radius, teethCount, speed) {
    const axle = new Mesh(new CylinderGeometry(0.28, 0.28, 3.3, 10), sb.agedBrass);
    axle.rotation.x = Math.PI * 0.5;
    axle.position.set(gx, gy, gz - 1.9);
    decorGroup.add(axle);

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
  seatProp(addCyl(6.2, 0.17, -2.0, 1.15, 1.25, 0.38, 'agedBrass', true, 14), 0, 'MagnifierBase');
  seatProp(addCyl(6.2, 2.0, -2.0, 0.16, 0.18, 3.4, 'agedBrass', true, 10), 0.36, 'MagnifierStem');
  const magRing = new Mesh(new TorusGeometry(1.75, 0.16, 10, 22), sb.agedBrass);
  magRing.position.set(6.2, 4.85, -2.0);
  magRing.rotation.y = Math.PI * 0.5;
  magRing.rotation.x = 0.28;
  const magLens = markNoOcclude(
    new Mesh(new CylinderGeometry(1.62, 1.62, 0.06, 20), sb.windowGlass),
  );
  magLens.position.set(6.2, 4.85, -2.0);
  magLens.rotation.z = Math.PI * 0.5 - 0.28;
  decorGroup.add(magRing, magLens);
  // Walkable brass lens crown perch so Spindle can jump/crawl onto the magnifier
  addBox(6.2, 6.55, -2.0, 0.5, 0.35, 1.6, 'agedBrass', true);
  addBox(6.2, 3.25, -2.0, 0.5, 0.35, 1.6, 'agedBrass', true);
  const lightPatch = markNoOcclude(
    new Mesh(new PlaneGeometry(4.2, 4.2), createFloorGlowMaterial({ color: 0xfff0c0, opacity: 0.42 })),
  );
  lightPatch.rotation.x = -Math.PI * 0.5;
  lightPatch.position.set(3.6, 0.03, -1.6);
  decorGroup.add(lightPatch);

  // Spilled brass wire spools & watch springs for pounce/silk-bridge play (seated flush on desk y = 0)
  seatProp(addCyl(-4.6, 0.07, 3.6, 0.98, 0.98, 0.18, 'oakWood', true, 12), 0, 'WireSpoolBase');
  seatProp(addCyl(-4.6, 0.75, 3.6, 0.65, 0.65, 1.38, 'agedBrass', true, 12), 0.16, 'WireSpoolCore');
  seatProp(addCyl(-4.6, 1.48, 3.6, 0.98, 0.98, 0.18, 'oakWood', true, 12), 1.52, 'WireSpoolTop');
  seatProp(addBox(1.8, 0.64, 5.2, 1.5, 1.32, 1.3, 'agedBrass', true), 0, 'BrassBlockSpool');
  seatProp(addCyl(-1.0, 0.17, 2.2, 1.0, 1.0, 0.38, 'agedBrass', true, 12), 0, 'WatchSpringA');
  seatProp(addCyl(8.8, 0.17, 2.6, 1.0, 1.0, 0.38, 'agedBrass', true, 12), 0, 'WatchSpringB');

  // Half-pulled top tool drawer jutting out along front-center (sealed >=0.9u walls + overlapping corners)
  addBox(0, -2.625, 17.8, 13.0, 0.9, 6.8, 'oakWood', true);
  addBox(0, -1.46, 14.72, 13.0, 3.05, 0.95, 'oakWood', true);
  addBox(-6.05, -1.25, 17.8, 0.92, 2.85, 6.8, 'oakWood', true);
  addBox(6.05, -1.25, 17.8, 0.92, 2.85, 6.8, 'oakWood', true);
  addBox(0, -1.12, 20.92, 13.0, 3.05, 0.95, 'cedarWood', true);
  addBox(0, -0.95, 21.65, 3.2, 0.45, 0.65, 'agedBrass', true);
  // Climbable tools seated flush on drawer floor (y = -2.175)
  seatProp(addBox(-3.2, -1.83, 17.4, 2.6, 0.72, 0.72, 'cedarWood', true), -2.175, 'DrawerToolHandle');
  seatProp(addBox(-0.2, -1.96, 17.4, 3.6, 0.26, 0.26, 'darkIron', true), -2.175, 'DrawerFile');
  seatProp(addBox(2.2, -2.04, 19.1, 3.6, 0.3, 0.48, 'agedBrass', true), -2.175, 'DrawerTweezers');
  seatProp(addBox(-0.2, -1.64, 18.8, 0.32, 1.1, 3.2, 'oakWood', true), -2.175, 'DrawerDivider');

  // =========================================================================
  // 4. NORTH WALL — PEGBOARD, GOOSENECK LAMP & APOTHECARY SHELVES (z: -15..-10)
  // =========================================================================
  addBox(0, 8.8, -14.8, 58.0, 13.5, 0.65, 'oakWood', true);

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

  // Arching brass gooseneck desk lamp (~16u tall) standing mid-bench (seated flush at y = 0)
  seatProp(addCyl(1.5, 0.36, -9.2, 2.0, 2.2, 0.8, 'darkIron', true, 14), 0, 'LampBase');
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
  decorGroup.add(bulbMesh, lampCone, lampFloorPool);

  // Staggered High Apothecary Timber Shelves (y = 17u top 17.325, and y = 27u top 27.325)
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
  // Corked warm honey-tinted glass oil vials (walkable, non-occluding), parts drawers & boxed pendulum seated flush on shelves
  const vialSpecs = [
    [-22, 17.325, 'VialL1'],
    [-18.5, 17.325, 'VialL2'],
    [14.5, 17.325, 'VialR1'],
    [19.0, 17.325, 'VialR2'],
    [-16, 27.325, 'VialU1'],
    [14, 27.325, 'VialU2'],
  ];
  for (const [vx, shelfTop, vName] of vialSpecs) {
    seatProp(addCyl(vx, shelfTop + 0.25, -12.6, 0.58, 0.58, 0.52, 'agedBrass', true, 10), shelfTop, `${vName}Base`);
    seatProp(addCyl(vx, shelfTop + 1.05, -12.6, 0.55, 0.58, 2.1, 'oilGlass', true, 12, true), shelfTop, `${vName}Glass`);
    addCyl(vx, shelfTop + 2.25, -12.6, 0.36, 0.42, 0.45, 'cedarWood', true, 10);
  }
  seatProp(addBox(-11.0, 18.76, -12.8, 4.2, 2.9, 3.0, 'oakWood', true), 17.325, 'PartsDrawerL');
  seatProp(addBox(23.5, 18.76, -12.8, 3.6, 2.9, 3.0, 'oakWood', true), 17.325, 'PartsDrawerR');
  // Boxed pendulum & upper books seated flush on upper shelf (y = 27.325)
  seatProp(addBox(0, 28.86, -12.8, 6.2, 3.1, 3.0, 'cedarWood', true), 27.325, 'BoxedPendulum');
  addCyl(0, 28.6, -11.15, 0.85, 0.85, 0.3, 'agedBrass', false, 14, true);
  seatProp(addBox(-8.5, 28.46, -12.8, 4.4, 2.3, 3.2, 'leather', true), 27.325, 'UpperLedgerL');
  seatProp(addBox(9.5, 28.46, -12.8, 4.4, 2.3, 3.2, 'sageTimber', true), 27.325, 'UpperBoxR');

  // =========================================================================
  // 5. EAST BAY — SINGLE-COORDINATE CASEMENT WINDOW, SCALE & VALLEY VISTA
  // =========================================================================
  const sillTopY = SILL_TOP_Y;
  // Deep timber window sill (x: 27.0..34.2, top y = SILL_TOP_Y = 10.45)
  addBox(30.6, SILL_Y, 0, 7.2, SILL_H, WINDOW_W + FRAME_THICK, 'oakWood', true);

  // Outer perimeter jambs & head rail overlapping wall cutout by 0.2u (zero daylight cracks!)
  const jambH = WINDOW_H + 0.6;
  const jambCenterY = SILL_Y + jambH * 0.5;
  const jambZ = WINDOW_Z_MAX - FRAME_THICK * 0.5 + 0.2; // 8.75 (outer face +9.2 inside wall, inner face +8.3)
  const jambInnerZ = jambZ - FRAME_THICK * 0.5; // 8.3
  const headY = WINDOW_TOP_Y - FRAME_THICK * 0.5; // 29.6 (top 30.05 overlapping wall header)
  const headInnerY = headY - FRAME_THICK * 0.5; // 29.15
  addBox(WINDOW_X, jambCenterY, -jambZ, FRAME_DEPTH, jambH, FRAME_THICK, 'oakWood', true);
  addBox(WINDOW_X, jambCenterY, jambZ, FRAME_DEPTH, jambH, FRAME_THICK, 'oakWood', true);
  addBox(WINDOW_X, headY, 0, FRAME_DEPTH, FRAME_THICK, WINDOW_W + 0.4, 'oakWood', true);

  // Twin vertical mullions at +/- MULLION_Z and horizontal transom bar at TRANSOM_Y
  const mullionH = headInnerY - SILL_TOP_Y + 0.2;
  const mullionCenterY = (SILL_TOP_Y + headInnerY) * 0.5;
  addBox(WINDOW_X, mullionCenterY, -MULLION_Z, FRAME_DEPTH, mullionH, FRAME_THICK, 'oakWood', true);
  addBox(WINDOW_X, mullionCenterY, MULLION_Z, FRAME_DEPTH, mullionH, FRAME_THICK, 'oakWood', true);
  addBox(WINDOW_X, TRANSOM_Y, 0, FRAME_DEPTH, FRAME_THICK, WINDOW_W, 'oakWood', true);

  // Fixed glass panes: GLASS_THICK (0.85) recessed 0.2u INSIDE FRAME_DEPTH (1.25) so glass never overhangs posts,
  // with GLASS_INSET (0.2) perimeter overlap into jambs/mullions/sill/header (zero daylight cracks, 100% walkable).
  const mullionOuterZ = MULLION_Z + FRAME_THICK * 0.5; // 3.85
  const mullionInnerZ = MULLION_Z - FRAME_THICK * 0.5; // 2.95
  const sidePaneZMin = mullionOuterZ - GLASS_INSET; // 3.65
  const sidePaneZMax = jambInnerZ + GLASS_INSET; // 8.50
  const sidePaneD = sidePaneZMax - sidePaneZMin; // 4.85
  const sidePaneCenterZ = (sidePaneZMin + sidePaneZMax) * 0.5; // 6.075
  const sidePaneYMin = SILL_TOP_Y - GLASS_INSET; // 10.25
  const sidePaneYMax = headInnerY + GLASS_INSET; // 29.35
  const sidePaneH = sidePaneYMax - sidePaneYMin; // 19.10
  const sidePaneCenterY = (sidePaneYMin + sidePaneYMax) * 0.5; // 19.80
  for (const sign of [-1, 1]) {
    addBox(
      WINDOW_X,
      sidePaneCenterY,
      sign * sidePaneCenterZ,
      GLASS_THICK,
      sidePaneH,
      sidePaneD,
      'windowGlass',
      true,
      { noCameraOcclude: true, isWindowGlass: true },
      false,
    );
  }
  const transomTopY = TRANSOM_Y + FRAME_THICK * 0.5; // 19.0
  const upperPaneYMin = transomTopY - GLASS_INSET; // 18.8
  const upperPaneYMax = headInnerY + GLASS_INSET; // 29.35
  const upperPaneH = upperPaneYMax - upperPaneYMin; // 10.55
  const upperPaneD = (mullionInnerZ + GLASS_INSET) * 2; // 6.30
  addBox(
    WINDOW_X,
    (upperPaneYMin + upperPaneYMax) * 0.5,
    0,
    GLASS_THICK,
    upperPaneH,
    upperPaneD,
    'windowGlass',
    true,
    { noCameraOcclude: true, isWindowGlass: true },
    false,
  );

  // Exterior potted ivy: smooth clay pot seated flush on sillTopY; ZERO ghost ivy colliders!
  seatProp(
    addCyl(32.8, sillTopY + 0.7, 1.9, 1.0, 0.74, 1.4, 'terracottaPot', true, 16),
    sillTopY,
    'TerracottaPot',
  );
  const potRim = markNoOcclude(new Mesh(new TorusGeometry(1.01, 0.09, 8, 18), sb.terracottaPot));
  potRim.rotation.x = Math.PI * 0.5;
  potRim.position.set(32.8, sillTopY + 1.33, 1.9);
  decorGroup.add(potRim);

  const ivyCardGeo = new PlaneGeometry(1, 1);
  const addIvyCard = (x, y, z, w, h, rx, ry, rz, swayPhase) => {
    const card = markNoOcclude(new Mesh(ivyCardGeo, sb.ivyCard));
    card.position.set(x, y, z);
    card.scale.set(w, h, 1);
    card.rotation.set(rx, ry, rz);
    card.raycast = () => {};
    decorGroup.add(card);
    ivyCards.push({ mesh: card, baseRx: rx, baseRz: rz, phase: swayPhase });
    return card;
  };
  // Lush 3-way crossed foliage crown bursting from terracotta pot (visual-only in decorGroup)
  addIvyCard(32.8, sillTopY + 1.87, 1.9, 2.9, 2.7, 0.14, -Math.PI * 0.5, 0.05, 0.2);
  addIvyCard(32.85, sillTopY + 1.85, 1.95, 2.8, 2.6, 0.16, -Math.PI * 0.22, -0.06, 1.1);
  addIvyCard(32.85, sillTopY + 1.85, 1.85, 2.8, 2.6, 0.16, -Math.PI * 0.78, 0.06, 2.0);
  // Crossed multi-angle trailing vines draping naturally OVER the outer wooden sill lip (zero ghost colliders)
  addIvyCard(33.55, sillTopY + 0.37, 0.35, 2.8, 2.6, 0.62, -Math.PI * 0.36, -0.06, 2.6);
  addIvyCard(33.6, sillTopY + 0.35, 0.25, 2.8, 2.6, 0.62, -Math.PI * 0.64, 0.06, 3.2);
  addIvyCard(33.65, sillTopY + 0.23, -0.95, 2.6, 2.5, 0.66, -Math.PI * 0.34, 0.08, 3.9);
  addIvyCard(33.7, sillTopY + 0.21, -1.05, 2.6, 2.5, 0.66, -Math.PI * 0.66, -0.08, 4.5);
  // Crossed trailing cascades hanging gracefully below the outer sill edge
  addIvyCard(34.12, sillTopY - 1.3, 0.9, 2.8, 3.8, 0.2, -Math.PI * 0.38, 0.05, 0.7);
  addIvyCard(34.12, sillTopY - 1.3, 0.9, 2.8, 3.8, 0.2, -Math.PI * 0.62, -0.05, 1.5);
  addIvyCard(34.12, sillTopY - 1.4, -1.1, 2.7, 3.7, 0.22, -Math.PI * 0.36, -0.05, 2.3);
  addIvyCard(34.12, sillTopY - 1.4, -1.1, 2.7, 3.7, 0.22, -Math.PI * 0.64, 0.05, 3.1);
  // Crossed upper window-frame corner ivy garlands framing the mullions
  addIvyCard(WINDOW_X + 0.65, 17.7, 3.0, 2.4, 2.8, 0.14, -Math.PI * 0.36, 0.12, 4.2);
  addIvyCard(WINDOW_X + 0.65, 17.7, 3.0, 2.4, 2.8, 0.14, -Math.PI * 0.64, -0.08, 4.8);
  addIvyCard(WINDOW_X + 0.65, 17.6, -3.0, 2.3, 2.7, 0.14, -Math.PI * 0.36, -0.1, 5.4);
  addIvyCard(WINDOW_X + 0.65, 17.6, -3.0, 2.3, 2.7, 0.14, -Math.PI * 0.64, 0.08, 6.0);

  // Antique brass balance scale assembly (every static component seated flush via seatProp)
  seatProp(addBox(19.5, 0.1, 4.2, 3.4, 0.28, 6.8, 'cedarWood', true), 0, 'ScaleBase');
  seatProp(addCyl(19.5, 3.65, 4.2, 0.26, 0.34, 7.3, 'agedBrass', true, 10), 0.26, 'ScalePillar');
  addBox(19.5, 7.2, 4.2, 0.45, 0.45, 5.8, 'agedBrass', true);
  // South weighing pan platform (top 0.41) + low West chamfer lip for snag-free block pushing/pulling
  seatProp(addBox(19.5, 0.3, 6.4, 2.3, 0.16, 2.3, 'agedBrass', true), 0.26, 'ScalePan');
  seatProp(addBox(17.9, 0.1, 6.4, 1.2, 0.24, 2.2, 'cedarWood', true, { isRampStep: true }), 0, 'ScaleChamfer');
  // Step pedestal near North end of scale bridging cleanly up toward the lowered counterweight
  seatProp(addBox(21.0, 1.33, 1.6, 2.4, 2.74, 2.4, 'cedarWood', true), 0, 'ScalePedestal');
  // Overhead brass pulley beam for counterweight chains
  addBox(24.4, 21.6, 2.2, 3.2, 0.5, 0.8, 'agedBrass', true);

  let scaleGate = null;
  let casementGate = null;
  const scaleChains = [];

  if (puzzleSystem) {
    // Puzzle 1 — Apothecary Balance Scale (Brass Gram Weight -> Pressure Plate -> Smoothly Lowering Counterweight)
    scaleGate = puzzleSystem.addMovingGate({
      x: 24.4,
      y: 13.6,
      z: 2.2,
      w: 4.0,
      h: 0.65,
      d: 4.0,
      openMode: 'slide',
      openDuration: 1.05,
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
      decorGroup.add(chain);
      scaleChains.push(chain);
    }

    puzzleSystem.addPressurePlate({
      x: 19.5,
      y: 0.41,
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

    // Puzzle 2 — Brass Casement Latch (PullLever -> Smoothly Hinged Oak-Framed Glass Sash derived from exact bay opening)
    const transomBotY = TRANSOM_Y - FRAME_THICK * 0.5; // 18.10
    const sashH = transomBotY - SILL_TOP_Y + 0.12; // 7.77 (overlaps sill & transom cleanly)
    const sashCenterY = (SILL_TOP_Y + transomBotY) * 0.5; // 14.275
    const sashD = mullionInnerZ * 2 + 0.12; // 6.02 (seals inner faces of North & South mullions cleanly)
    casementGate = puzzleSystem.addMovingGate({
      x: WINDOW_X,
      y: sashCenterY,
      z: 0,
      w: GLASS_THICK,
      h: sashH,
      d: sashD,
      openMode: 'hinge',
      openDuration: 1.0,
      hingeOffset: [0, 0, -sashD * 0.5],
      hingeAxis: 'y',
      openAngle: Math.PI * 0.54,
      material: sb.windowGlass,
    });
    markNoOcclude(casementGate.mesh);
    casementGate.mesh.userData.isWindowGlass = true;
    casementGate.mesh.userData.puzzleGateRef = casementGate;
    if (casementGate.collider) {
      casementGate.collider.noCameraOcclude = true;
      casementGate.collider.isWindowGlass = true;
      casementGate.collider.puzzleGateRef = casementGate;
    }
    walkables.push(casementGate.mesh);
    // Crisp oak sash frame & muntin crossbars orbiting smoothly with the hinged casement (recessed inside FRAME_DEPTH)
    const sashFrameW = GLASS_THICK + 0.08;
    const topRail = new Mesh(new BoxGeometry(sashFrameW, 0.34, sashD), sb.oakWood);
    topRail.position.y = sashH * 0.5 - 0.17;
    const botRail = new Mesh(new BoxGeometry(sashFrameW, 0.34, sashD), sb.oakWood);
    botRail.position.y = -sashH * 0.5 + 0.17;
    const midBarH = new Mesh(new BoxGeometry(sashFrameW - 0.02, 0.22, sashD - 0.1), sb.oakWood);
    const midBarV = new Mesh(new BoxGeometry(sashFrameW - 0.02, sashH - 0.1, 0.22), sb.oakWood);
    const leftStile = new Mesh(new BoxGeometry(sashFrameW, sashH, 0.32), sb.oakWood);
    leftStile.position.z = -sashD * 0.5 + 0.16;
    const rightStile = new Mesh(new BoxGeometry(sashFrameW, sashH, 0.32), sb.oakWood);
    rightStile.position.z = sashD * 0.5 - 0.16;
    casementGate.mesh.add(topRail, botRail, midBarH, midBarV, leftStile, rightStile);

    const casementLever = puzzleSystem.addPullLever({
      x: WINDOW_X - FRAME_DEPTH * 0.5 - 0.04,
      y: 16.5,
      z: -MULLION_Z,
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
  // 6. CURVED HORIZON VALLEY VISTA OUTSIDE CASEMENT WINDOW (Visual-Only)
  // =========================================================================
  const vista = markNoOcclude(new Group());
  vista.name = 'OutsideValleyVista';
  decorGroup.add(vista);

  // Reusable wide-arc curved cylindrical horizon panorama (feathered seamlessly into sky & mist)
  const panoMesh = createCurvedHorizonVista(wcTex.valleyVista, {
    radius: 195,
    height: 158,
    arcStart: -Math.PI * 0.22,
    arcLength: Math.PI * 1.44,
    centerX: 24,
    centerY: 26,
    centerZ: 0,
    topFade: 0.2,
    botFade: 0.08,
    sideFade: 0.14,
    horizonTint: 0xe6d9c4,
    horizonBlend: 0.24,
  });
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

  const spawnPoint = new Vector3(-25.5, 0.43, 2.0);
  const spawnNormal = new Vector3(0, 1, 0);
  const spawnForward = new Vector3(1, 0, 0);
  let _breezeTime = 0;

  return {
    root,
    decorGroup,
    walkables,
    seatedProps,
    sillTopY,
    casementGate,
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
      // Safe exterior window boundary: gently catch Spindle onto the exterior sill instead of the vista void
      const dbg = typeof window !== 'undefined' ? window.__SPINDLE__ : null;
      const spider = dbg && dbg.spider;
      if (spider && spider.pos) {
        const sp = spider.pos;
        if (sp.x > 34.4 || (sp.x > 33.4 && sp.y < 8.8)) {
          sp.set(32.6, sillTopY + 0.14, -0.4);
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
