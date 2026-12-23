import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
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
  loadStorybookModel,
  seatOnSurface,
  updateWatercolorTime,
} from '../render/watercolorToolkit.js';
import { batchStaticGeometry } from '../render/staticBatcher.js';
import {
  createApothecaryVial,
  createBalanceScaleFallback,
  createBrassCalipersFallback,
  createBrassGramWeight,
  createBrassThimble,
  createBrassTweezers,
  createGooseneckLampFallback,
  createLeatherLedger,
  createMagnifyingGlassFallback,
  createMantelClockFallback,
  createPocketWatchFallback,
  createScrewdriver,
  createTeacupSaucerFallback,
  createWatchSpring,
  createWireSpool,
} from './workshopProps.js';
import {
  computeScaleSouthPanPose,
  createZone1MilestoneState,
  enforceRoomEnclosure,
  evaluateZone1Milestones,
  isZone1VictoryReached,
} from './zone1Logic.js';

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
  const heroModelSlots = [];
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

  /** Registers a clean invisible walkable collider shell without rendering a boxy visual mesh. */
  function addInvisibleBox(x, y, z, w, h, d, matKey = 'oakWood', boxOpts = null) {
    const m = addBox(x, y, z, w, h, d, matKey, true, boxOpts, false);
    m.visible = false;
    return m;
  }

  function addInvisibleCyl(x, y, z, rTop, rBot, h, matKey = 'agedBrass', segs = 12, noCameraOcclude = false) {
    const m = addCyl(x, y, z, rTop, rBot, h, matKey, true, segs, noCameraOcclude);
    m.visible = false;
    return m;
  }

  /** Mounts a permanent sculpted visual prop in decorGroup (never walkables) and seats it flush. */
  function placeSculptedProp(obj, x, y, z, surfaceY = null, name = '', rotY = 0) {
    obj.traverse((child) => {
      child.userData = child.userData || {};
      child.userData.noCameraOcclude = true;
      if (child.isMesh) child.raycast = () => {};
    });
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    decorGroup.add(obj);
    if (surfaceY !== null && surfaceY !== undefined) {
      seatOnSurface(obj, surfaceY, 0.01);
      if (name) seatedProps.push({ name, mesh: obj, expectedSupportY: surfaceY });
    }
    return obj;
  }

  /** Mounts one of Zone 1's 7 hybrid .glb hero prop slots with immediate sculpted fallback & silent swap. */
  function registerHeroSlot(path, fallbackMesh, opts = {}) {
    const holder = loadStorybookModel({
      path,
      fallbackMesh,
      decorGroup,
      ...opts,
    });
    heroModelSlots.push({ path, holder });
    if (opts.surfaceY !== null && opts.surfaceY !== undefined && opts.auditName) {
      seatedProps.push({ name: opts.auditName, mesh: holder, expectedSupportY: opts.surfaceY });
    }
    return holder;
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

  // Tighten collisionWorld.shaftBounds to the sealed workshop envelope (exterior sill extends to x = 34.6)
  collisionWorld.shaftBounds = {
    minX: -31.8,
    maxX: 34.6,
    minZ: -14.8,
    maxZ: 26.4,
    abyssY: -10.0,
  };

  // Watertight workshop enclosing walls (>= 1.6u thick, overlapping corners, extending y: -6..35)
  // West wall (covers entire bench + apron + back room depth z: -17..+29)
  addBox(-32.8, 14.5, 6.0, 2.0, 42.0, 48.0, 'paintedPlaster', true, { noEdgeWrap: true }, false);
  // North wall (overlaps West & East walls cleanly)
  addBox(0, 14.5, -15.8, 70.0, 42.0, 2.0, 'paintedPlaster', true, { noEdgeWrap: true }, false);
  // South workshop back wall — solid collider with noCameraOcclude so Spindle can never clip South!
  addBox(
    0,
    14.5,
    27.6,
    70.0,
    42.0,
    2.0,
    'paintedPlaster',
    true,
    { noCameraOcclude: true, noEdgeWrap: true },
    false,
  );
  addBox(
    0,
    2.5,
    26.9,
    66.8,
    17.0,
    0.8,
    'oakWood',
    true,
    { noCameraOcclude: true, noEdgeWrap: true },
    false,
  );

  // East wall cutout derived from shared WINDOW_X / WINDOW_Z_MIN / WINDOW_Z_MAX / SILL_Y / WINDOW_TOP_Y
  const eastSouthLen = 28.4 - WINDOW_Z_MAX;
  const eastNorthLen = WINDOW_Z_MIN - -16.6;
  const eastHeaderBot = WINDOW_TOP_Y - 0.15;
  const eastHeaderH = 35.0 - eastHeaderBot;
  addBox(WINDOW_X, 2.0, 5.9, WALL_THICK, 16.0, 46.0, 'oakWood', true, { noEdgeWrap: true }, false);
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
    WINDOW_W + 0.6,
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
  // Overlapping interior corner timber pilasters (solid noEdgeWrap seals at all 4 vertical wall corners)
  addBox(-31.9, 17.0, -14.9, 1.2, 36.0, 1.2, 'oakWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(WINDOW_X - WALL_THICK * 0.5 + 0.1, 17.0, -14.9, 1.2, 36.0, 1.2, 'oakWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(-31.9, 17.0, 26.6, 1.2, 36.0, 1.2, 'oakWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(WINDOW_X - WALL_THICK * 0.5 + 0.1, 17.0, 26.6, 1.2, 36.0, 1.2, 'oakWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);

  // Overhead oak rafters for high-altitude swing anchors
  addBox(-18, 33.4, 0, 1.2, 1.2, 31.6, 'oakWood', true);
  addBox(0, 33.4, 0, 1.2, 1.2, 31.6, 'oakWood', true);
  addBox(18, 33.4, 0, 1.2, 1.2, 31.6, 'oakWood', true);
  // Full watertight workshop timber ceiling — solid collider so Spindle can never wrap into the sky!
  addBox(
    0,
    34.5,
    6.0,
    70.0,
    1.6,
    48.0,
    'oakWood',
    true,
    { noCameraOcclude: true, noEdgeWrap: true },
    false,
  );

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

  // Waist-high turned brass thimble of water (~0.76u tall) with glossy meniscus catching morning window sky
  seatProp(addInvisibleCyl(-22.0, 0.37, 3.8, 0.48, 0.36, 0.76, 'agedBrass', 14), 0);
  placeSculptedProp(createBrassThimble(sb), -22.0, 0, 3.8, 0, 'BrassThimble');

  // Terraced stack of 3 sculpted leather-bound ledgers with ribbed spines & recessed cream pages
  seatProp(addInvisibleBox(-17.8, 0.54, -5.8, 7.2, 1.12, 5.2, 'leather'), 0);
  placeSculptedProp(createLeatherLedger(sb, { w: 7.2, h: 1.12, d: 5.2 }), -17.8, 0, -5.8, 0, 'Ledger1');
  seatProp(addInvisibleBox(-17.2, 1.64, -6.4, 6.8, 1.12, 5.0, 'leather'), 1.11);
  placeSculptedProp(createLeatherLedger(sb, { w: 6.8, h: 1.12, d: 5.0 }), -17.2, 1.11, -6.4, 1.11, 'Ledger2');
  seatProp(addInvisibleBox(-16.6, 2.74, -7.0, 6.4, 1.12, 4.6, 'leather'), 2.22);
  placeSculptedProp(
    createLeatherLedger(sb, { w: 6.4, h: 1.12, d: 4.6, coverKey: 'cedarWood' }),
    -16.6,
    2.22,
    -7.0,
    2.22,
    'Ledger3',
  );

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

  // Hero Slot: zone1/teacup_saucer.glb — Sculpted porcelain teacup & saucer with decoupled walkable colliders
  seatProp(addInvisibleCyl(-14.0, 0.22, 8.2, 2.5, 1.65, 0.46, 'porcelain', 14), 0);
  seatProp(addInvisibleCyl(-14.0, 1.62, 8.2, 1.72, 1.15, 2.48, 'porcelain', 14), 0.38);
  addInvisibleBox(-15.7, 2.32, 8.2, 0.85, 0.28, 0.36, 'porcelain');
  addInvisibleBox(-16.18, 1.66, 8.2, 0.28, 1.55, 0.36, 'porcelain');
  addInvisibleBox(-15.7, 0.98, 8.2, 0.85, 0.28, 0.36, 'porcelain');
  registerHeroSlot('zone1/teacup_saucer.glb', createTeacupSaucerFallback(sb), {
    targetHeight: 2.84,
    targetPos: [-14.0, 0, 8.2],
    surfaceY: 0,
    auditName: 'PorcelainTeacup',
  });

  // Hero Slot: zone1/pocket_watch.glb — Half-open turned brass pocket watch nestling Echo A
  seatProp(addInvisibleCyl(-13.8, 0.22, 1.2, 1.54, 1.48, 0.46, 'agedBrass', 14), 0);
  seatProp(addInvisibleBox(-13.8, 1.44, -0.35, 2.6, 2.24, 0.32, 'agedBrass'), 0.32);
  registerHeroSlot('zone1/pocket_watch.glb', createPocketWatchFallback(sb), {
    targetHeight: 2.48,
    targetPos: [-13.8, 0, 1.2],
    surfaceY: 0,
    auditName: 'PocketWatch',
  });

  // =========================================================================
  // 3. CENTER DESK — MANTEL CLOCK, MAGNIFIER & SUNKEN DRAWER (x: -12 to +14)
  // =========================================================================
  // Hero Slot: zone1/mantel_clock.glb — Carved arched mantel clock framing 2 live rotating brass gears
  seatProp(addBox(-5.0, 0.06, -4.8, 11.4, 0.12, 6.2, 'velvetFelt', true, null, false), 0, 'ClockFeltMat');
  // Plinth base (y: 0.11..1.11)
  seatProp(addInvisibleBox(-5.0, 0.61, -6.1, 10.4, 1.0, 3.3, 'cedarWood'), 0.11);
  // Straight side pilasters (y: 1.1..6.7, hugging inner & outer arch pillars cleanly)
  addInvisibleBox(-9.22, 3.9, -6.1, 1.12, 5.6, 2.75, 'cedarWood');
  addInvisibleBox(-0.78, 3.9, -6.1, 1.12, 5.6, 2.75, 'cedarWood');
  // Solid recessed oak backplate (z: -7.52..-6.68, flush with visual backplate)
  addInvisibleBox(-5.0, 4.4, -7.1, 8.6, 6.6, 0.85, 'oakWood');
  // 3-tier arch-conforming crown colliders (zero invisible air walls above the curved shoulders!)
  addInvisibleBox(-5.0, 7.15, -6.1, 8.2, 1.0, 2.7, 'cedarWood');
  addInvisibleBox(-5.0, 8.15, -6.1, 5.9, 1.0, 2.7, 'cedarWood');
  addInvisibleBox(-5.0, 8.98, -6.1, 3.6, 0.68, 2.7, 'cedarWood');
  registerHeroSlot('zone1/mantel_clock.glb', createMantelClockFallback(sb), {
    targetHeight: 9.8,
    targetPos: [-5.0, 0.11, -6.1],
    surfaceY: 0.11,
    auditName: 'MantelClock',
  });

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

  // Hero Slot: zone1/magnifying_glass.glb — Turned brass magnifier with crystal-clear specular glass lens
  seatProp(addInvisibleCyl(6.2, 0.19, -2.0, 1.18, 1.28, 0.4, 'agedBrass', 12), 0);
  seatProp(addInvisibleCyl(6.2, 1.95, -2.0, 0.22, 0.24, 3.2, 'agedBrass', 10), 0.36);
  // Walkable brass lens crown & lower bezel perch so Spindle can crawl onto the magnifier
  addInvisibleBox(6.2, 6.62, -2.0, 0.52, 0.36, 1.6, 'agedBrass');
  addInvisibleBox(6.2, 3.28, -2.0, 0.52, 0.36, 1.6, 'agedBrass');
  registerHeroSlot('zone1/magnifying_glass.glb', createMagnifyingGlassFallback(sb), {
    targetHeight: 6.75,
    targetPos: [6.2, 0, -2.0],
    surfaceY: 0,
    auditName: 'MagnifyingGlass',
  });
  const lightPatch = markNoOcclude(
    new Mesh(new PlaneGeometry(4.2, 4.2), createFloorGlowMaterial({ color: 0xfff0c0, opacity: 0.42 })),
  );
  lightPatch.rotation.x = -Math.PI * 0.5;
  lightPatch.position.set(3.6, 0.03, -1.6);
  decorGroup.add(lightPatch);

  // Sculpted brass wire spools & spiral coiled watch mainsprings for pounce/silk-bridge play
  seatProp(addInvisibleCyl(-4.6, 0.83, 3.6, 0.98, 0.98, 1.66, 'agedBrass', 12), 0);
  placeSculptedProp(createWireSpool(sb, { radius: 0.98, height: 1.66 }), -4.6, 0, 3.6, 0, 'WireSpoolA');
  seatProp(addInvisibleCyl(1.8, 0.68, 5.2, 0.86, 0.86, 1.38, 'agedBrass', 12), 0);
  placeSculptedProp(createWireSpool(sb, { radius: 0.86, height: 1.38 }), 1.8, 0, 5.2, 0, 'WireSpoolB');
  seatProp(addInvisibleCyl(-1.0, 0.17, 2.2, 1.05, 1.05, 0.36, 'agedBrass', 12), 0);
  placeSculptedProp(createWatchSpring(sb, { radius: 1.05 }), -1.0, 0, 2.2, 0, 'WatchSpringA');
  seatProp(addInvisibleCyl(8.8, 0.17, 2.6, 1.05, 1.05, 0.36, 'agedBrass', 12), 0);
  placeSculptedProp(createWatchSpring(sb, { radius: 1.05 }), 8.8, 0, 2.6, 0, 'WatchSpringB', 1.1);

  // Half-pulled top tool drawer jutting out along front-center (sealed >=0.9u walls + overlapping corners)
  addBox(0, -2.625, 17.8, 13.0, 0.9, 6.8, 'oakWood', true);
  addBox(0, -1.46, 14.72, 13.0, 3.05, 0.95, 'oakWood', true);
  addBox(-6.05, -1.25, 17.8, 0.92, 2.85, 6.8, 'oakWood', true);
  addBox(6.05, -1.25, 17.8, 0.92, 2.85, 6.8, 'oakWood', true);
  addBox(0, -1.12, 20.92, 13.0, 3.05, 0.95, 'cedarWood', true);
  addBox(0, -0.95, 21.65, 3.2, 0.45, 0.65, 'agedBrass', true);
  // Sculpted watchmaker's screwdriver & curved brass tweezers seated flush on drawer floor (y = -2.175)
  seatProp(addInvisibleBox(-3.2, -1.83, 17.4, 2.6, 0.72, 0.72, 'cedarWood'), -2.175);
  seatProp(addInvisibleBox(-0.2, -1.96, 17.4, 3.6, 0.28, 0.28, 'darkIron'), -2.175);
  placeSculptedProp(createScrewdriver(sb, { length: 6.2 }), -1.65, -2.175, 17.4, -2.175, 'DrawerScrewdriver');
  seatProp(addInvisibleBox(2.2, -2.04, 19.1, 3.8, 0.3, 0.52, 'agedBrass'), -2.175);
  placeSculptedProp(createBrassTweezers(sb, { length: 3.8 }), 2.2, -2.175, 19.1, -2.175, 'DrawerTweezers');
  seatProp(addBox(-0.2, -1.64, 18.8, 0.32, 1.1, 3.2, 'oakWood', true), -2.175, 'DrawerDivider');

  // =========================================================================
  // 4. NORTH WALL — PEGBOARD, GOOSENECK LAMP & APOTHECARY SHELVES (z: -15..-10)
  // =========================================================================
  addBox(0, 8.8, -14.8, 58.0, 13.5, 0.65, 'oakWood', true);

  // Hero Slot: zone1/brass_calipers.glb — Curved bow calipers mounted on North pegboard with invisible colliders
  addInvisibleBox(-20.5, 10.1, -14.15, 2.8, 5.4, 0.85, 'agedBrass');
  registerHeroSlot('zone1/brass_calipers.glb', createBrassCalipersFallback(sb), {
    targetHeight: 5.7,
    targetPos: [-20.5, 7.25, -14.18],
    surfaceY: null,
  });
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

  // Hero Slot: zone1/gooseneck_lamp.glb — Smooth curved brass gooseneck lamp with invisible walkable shell
  seatProp(addInvisibleCyl(1.5, 0.44, -9.2, 2.0, 2.25, 0.9, 'darkIron', 14), 0);
  addInvisibleCyl(1.5, 5.2, -9.2, 0.3, 0.34, 8.6, 'agedBrass', 10);
  addInvisibleCyl(1.5, 11.8, -9.0, 0.28, 0.3, 6.2, 'agedBrass', 10);
  addInvisibleBox(2.2, 15.2, -8.1, 1.6, 0.65, 2.0, 'agedBrass');
  addInvisibleBox(3.1, 16.2, -6.9, 1.6, 0.65, 2.0, 'agedBrass');
  addInvisibleCyl(3.8, 16.05, -5.8, 1.75, 3.1, 1.85, 'agedBrass', 14);
  registerHeroSlot('zone1/gooseneck_lamp.glb', createGooseneckLampFallback(sb), {
    targetHeight: 17.39,
    targetPos: [1.5, 0, -9.2],
    surfaceY: 0,
    auditName: 'GooseneckLamp',
  });
  const bulbMesh = markNoOcclude(new Mesh(new SphereGeometry(0.56, 14, 12), sb.lampBulb));
  bulbMesh.position.set(3.8, 15.52, -5.8);
  const lampBeamMat = createVolumetricBeamMaterial({
    color: 0xffd580,
    opacity: 0.28,
    fresnelPower: 1.75,
    bottomFade: 0.36,
    topFade: 0.16,
  });
  const lampCone = markNoOcclude(
    new Mesh(new CylinderGeometry(2.55, 5.4, 15.05, 24, 1, true), lampBeamMat),
  );
  lampCone.position.set(3.8, 7.55, -5.8);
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
  // Turned apothecary glass oil vials with inner amber oil & corks seated flush on shelves
  const vialSpecs = [
    [-22, 17.325, 'VialL1', 0.62],
    [-18.5, 17.325, 'VialL2', 0.44],
    [14.5, 17.325, 'VialR1', 0.7],
    [19.0, 17.325, 'VialR2', 0.52],
    [-16, 27.325, 'VialU1', 0.58],
    [14, 27.325, 'VialU2', 0.48],
  ];
  for (const [vx, shelfTop, vName, liq] of vialSpecs) {
    seatProp(addInvisibleCyl(vx, shelfTop + 1.35, -12.6, 0.58, 0.58, 2.7, 'oilGlass', 10, true), shelfTop);
    placeSculptedProp(
      createApothecaryVial(sb, { height: 2.4, radius: 0.58, liquidLevel: liq }),
      vx,
      shelfTop,
      -12.6,
      shelfTop,
      vName,
    );
  }
  seatProp(addBox(-11.0, 18.76, -12.8, 4.2, 2.9, 3.0, 'oakWood', true), 17.325, 'PartsDrawerL');
  seatProp(addBox(23.5, 18.76, -12.8, 3.6, 2.9, 3.0, 'oakWood', true), 17.325, 'PartsDrawerR');
  // Boxed pendulum & upper sculpted ledger seated flush on upper shelf (y = 27.325)
  seatProp(addBox(0, 28.86, -12.8, 6.2, 3.1, 3.0, 'cedarWood', true), 27.325, 'BoxedPendulum');
  addCyl(0, 28.6, -11.15, 0.85, 0.85, 0.3, 'agedBrass', false, 14, true);
  seatProp(addInvisibleBox(-8.5, 28.46, -12.8, 4.4, 2.3, 3.2, 'leather'), 27.325);
  placeSculptedProp(
    createLeatherLedger(sb, { w: 4.4, h: 2.3, d: 3.2 }),
    -8.5,
    27.325,
    -12.8,
    27.325,
    'UpperLedgerL',
  );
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
  addBox(WINDOW_X, jambCenterY, -jambZ, FRAME_DEPTH, jambH, FRAME_THICK, 'oakWood', true, { noEdgeWrap: true });
  addBox(WINDOW_X, jambCenterY, jambZ, FRAME_DEPTH, jambH, FRAME_THICK, 'oakWood', true, { noEdgeWrap: true });
  addBox(WINDOW_X, headY, 0, FRAME_DEPTH, FRAME_THICK, WINDOW_W + 0.4, 'oakWood', true, { noEdgeWrap: true });

  // Twin vertical mullions at +/- MULLION_Z and horizontal transom bar at TRANSOM_Y
  const mullionH = headInnerY - SILL_TOP_Y + 0.2;
  const mullionCenterY = (SILL_TOP_Y + headInnerY) * 0.5;
  addBox(WINDOW_X, mullionCenterY, -MULLION_Z, FRAME_DEPTH, mullionH, FRAME_THICK, 'oakWood', true, { noEdgeWrap: true });
  addBox(WINDOW_X, mullionCenterY, MULLION_Z, FRAME_DEPTH, mullionH, FRAME_THICK, 'oakWood', true, { noEdgeWrap: true });
  addBox(WINDOW_X, TRANSOM_Y, 0, FRAME_DEPTH, FRAME_THICK, WINDOW_W, 'oakWood', true, { noEdgeWrap: true });

  // Fixed glass panes: GLASS_THICK (0.85) recessed 0.2u INSIDE FRAME_DEPTH (1.25) so glass never overhangs posts,
  // with GLASS_INSET (0.2) perimeter overlap into jambs/mullions/sill/header (zero daylight cracks, no exterior edge-wrap).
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
      { noCameraOcclude: true, isWindowGlass: true, noEdgeWrap: true },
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
    { noCameraOcclude: true, isWindowGlass: true, noEdgeWrap: true },
    false,
  );

  // Exterior potted ivy: smooth clay pot seated flush on sillTopY with dark soil bed; ZERO ghost ivy colliders!
  seatProp(
    addCyl(32.8, sillTopY + 0.7, 1.9, 1.0, 0.74, 1.4, 'terracottaPot', true, 16),
    sillTopY,
    'TerracottaPot',
  );
  const potRim = markNoOcclude(new Mesh(new TorusGeometry(1.01, 0.09, 8, 18), sb.terracottaPot));
  potRim.rotation.x = Math.PI * 0.5;
  potRim.position.set(32.8, sillTopY + 1.33, 1.9);
  const potSoil = markNoOcclude(new Mesh(new CylinderGeometry(0.9, 0.86, 0.12, 16), sb.leather));
  potSoil.position.set(32.8, sillTopY + 1.16, 1.9);
  decorGroup.add(potRim, potSoil);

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
  // Lush multi-tiered crossed foliage crown rooted cleanly in terracotta pot soil (visual-only in decorGroup)
  addIvyCard(32.8, sillTopY + 1.88, 1.9, 2.85, 2.65, 0.12, -Math.PI * 0.5, 0.05, 0.2);
  addIvyCard(32.84, sillTopY + 1.84, 1.94, 2.75, 2.55, 0.14, -Math.PI * 0.22, -0.06, 1.1);
  addIvyCard(32.84, sillTopY + 1.84, 1.86, 2.75, 2.55, 0.14, -Math.PI * 0.78, 0.06, 2.0);
  addIvyCard(32.82, sillTopY + 1.48, 1.9, 2.55, 1.85, 0.24, -Math.PI * 0.35, 0.04, 2.3);
  addIvyCard(32.82, sillTopY + 1.48, 1.9, 2.55, 1.85, 0.24, -Math.PI * 0.65, -0.04, 2.9);
  // Trailing ivy spilling directly over the clay pot rim onto the outer sill lip (ZERO loose mid-plank cards!)
  addIvyCard(33.48, sillTopY + 0.92, 1.82, 2.15, 2.1, 0.42, -Math.PI * 0.36, -0.05, 2.6);
  addIvyCard(33.52, sillTopY + 0.88, 1.98, 2.15, 2.1, 0.42, -Math.PI * 0.64, 0.05, 3.2);
  // Hanging cascade spilling straight down from the pot-side outer sill edge
  addIvyCard(34.12, sillTopY - 1.15, 1.85, 2.55, 3.6, 0.16, -Math.PI * 0.38, 0.04, 0.7);
  addIvyCard(34.12, sillTopY - 1.15, 1.85, 2.55, 3.6, 0.16, -Math.PI * 0.62, -0.04, 1.5);
  // Crossed upper window-frame corner ivy garlands rooted cleanly into outer mullion/transom corners
  addIvyCard(WINDOW_X + 0.65, 17.7, 3.0, 2.3, 2.7, 0.14, -Math.PI * 0.36, 0.12, 4.2);
  addIvyCard(WINDOW_X + 0.65, 17.7, 3.0, 2.3, 2.7, 0.14, -Math.PI * 0.64, -0.08, 4.8);
  addIvyCard(WINDOW_X + 0.65, 17.6, -3.0, 2.2, 2.6, 0.14, -Math.PI * 0.36, -0.1, 5.4);
  addIvyCard(WINDOW_X + 0.65, 17.6, -3.0, 2.2, 2.6, 0.14, -Math.PI * 0.64, 0.08, 6.0);

  // Hero Slot: zone1/balance_scale.glb — Sculpted antique apothecary balance scale with synchronized moving pan
  const initialPanPose = computeScaleSouthPanPose(0);
  const scaleRig = createBalanceScaleFallback(sb);
  scaleRig.beamPivot.rotation.x = initialPanPose.tilt;
  scaleRig.northPan.rotation.x = -initialPanPose.tilt;
  scaleRig.southPan.rotation.x = -initialPanPose.tilt;
  registerHeroSlot('zone1/balance_scale.glb', scaleRig.group, {
    targetHeight: 8.21,
    targetPos: [19.5, 0, 4.2],
    surfaceY: 0,
    auditName: 'BalanceScale',
    onLoaded: (model) => {
      const beamPivot = model.getObjectByName('BalanceScaleBeamPivot');
      const northPan = model.getObjectByName('BalanceScaleNorthPan');
      const southPan = model.getObjectByName('BalanceScaleSouthPan');
      if (beamPivot) {
        const curTilt = scaleRig.beamPivot ? scaleRig.beamPivot.rotation.x : initialPanPose.tilt;
        beamPivot.rotation.x = curTilt;
        if (northPan) northPan.rotation.x = -curTilt;
        if (southPan) southPan.rotation.x = -curTilt;
        scaleRig.group = model;
        scaleRig.beamPivot = beamPivot;
        if (northPan) scaleRig.northPan = northPan;
        if (southPan) scaleRig.southPan = southPan;
      }
    },
  });
  seatProp(addInvisibleBox(19.5, 0.18, 4.2, 3.4, 0.36, 6.8, 'cedarWood'), 0);
  seatProp(addInvisibleCyl(19.5, 3.85, 4.2, 0.3, 0.42, 7.2, 'agedBrass', 10), 0.36);
  addInvisibleBox(19.5, 7.15, 4.2, 0.48, 0.45, 5.1, 'agedBrass');
  // South weighing pan walkable surface synced dynamically to the moving brass dish floor
  const southPanMesh = addInvisibleBox(
    initialPanPose.panX,
    initialPanPose.panFloorY - 0.08,
    initialPanPose.panZ,
    2.04,
    0.16,
    2.04,
    'agedBrass',
  );
  const southPanCol = meshColliders.get(southPanMesh)?.[0] || null;
  // Sculpted stepped cedar & brass West loading ramp (clear of the moving dish rim at x = 18.40)
  const scaleRampDecor = markNoOcclude(new Group());
  scaleRampDecor.name = 'ScaleLoadingRamp';
  const rampHeights = [0.22, 0.44, 0.66, 0.88, 1.1, 1.3];
  for (let i = 0; i < rampHeights.length; i++) {
    const stepH = rampHeights[i];
    const stepX = 15.56 + i * 0.49;
    const stepMesh = addBox(
      stepX,
      stepH * 0.5,
      6.45,
      0.52,
      stepH,
      2.06,
      'cedarWood',
      true,
      { isRampStep: true },
      false,
    );
    if (i === 0) seatProp(stepMesh, 0, 'ScaleChamfer');
    const tread = new Mesh(new BoxGeometry(0.07, 0.035, 2.08), sb.agedBrass);
    tread.position.set(stepX + 0.21, stepH + 0.012, 6.45);
    scaleRampDecor.add(tread);
  }
  decorGroup.add(scaleRampDecor);

  // Diegetic brass mechanical linkage rod routing cleanly from Balance Scale base -> East wall -> Casement lock keeper
  const linkGroup = markNoOcclude(new Group());
  linkGroup.name = 'ScaleToLatchLinkage';
  const linkSegA = new Mesh(new CylinderGeometry(0.065, 0.065, 11.1, 8), sb.agedBrass);
  linkSegA.rotation.z = Math.PI * 0.5;
  linkSegA.position.set(25.1, 0.24, 4.2);
  const linkCornerA = new Mesh(new SphereGeometry(0.13, 8, 6), sb.darkIron);
  linkCornerA.position.set(30.65, 0.24, 4.2);
  const linkSegB = new Mesh(new CylinderGeometry(0.065, 0.065, 7.6, 8), sb.agedBrass);
  linkSegB.rotation.x = Math.PI * 0.5;
  linkSegB.position.set(30.65, 0.24, 0.4);
  const linkCornerB = new Mesh(new SphereGeometry(0.13, 8, 6), sb.darkIron);
  linkCornerB.position.set(30.65, 0.24, -MULLION_Z);
  const linkSegC = new Mesh(new CylinderGeometry(0.065, 0.065, 16.4, 8), sb.agedBrass);
  linkSegC.position.set(30.65, 8.44, -MULLION_Z);
  linkGroup.add(linkSegA, linkCornerA, linkSegB, linkCornerB, linkSegC);
  decorGroup.add(linkGroup);

  // Visible iron slide-keeper & retracting aged-brass locking bolt mounted across the casement lever arm
  const leverX = WINDOW_X - FRAME_DEPTH * 0.5 - 0.04; // 30.735
  const lockKeeper = markNoOcclude(new Group());
  lockKeeper.name = 'CasementLockKeeper';
  const keeperCollarTop = new Mesh(new BoxGeometry(0.46, 0.24, 0.62), sb.darkIron);
  keeperCollarTop.position.set(leverX - 0.34, 17.55, -MULLION_Z);
  const keeperCollarBot = new Mesh(new BoxGeometry(0.46, 0.24, 0.62), sb.darkIron);
  keeperCollarBot.position.set(leverX - 0.34, 15.65, -MULLION_Z);
  const keeperRail = new Mesh(new BoxGeometry(0.16, 2.25, 0.46), sb.darkIron);
  keeperRail.position.set(leverX - 0.1, 16.6, -MULLION_Z);
  lockKeeper.add(keeperCollarTop, keeperCollarBot, keeperRail);
  decorGroup.add(lockKeeper);

  const lockBoltGroup = markNoOcclude(new Group());
  lockBoltGroup.name = 'CasementLockBolt';
  lockBoltGroup.position.set(leverX - 0.36, 16.58, -MULLION_Z);
  const boltShaft = new Mesh(new CylinderGeometry(0.11, 0.11, 1.55, 10), sb.agedBrass);
  const boltBar = new Mesh(new BoxGeometry(0.42, 0.24, 0.56), sb.agedBrass);
  boltBar.position.set(-0.08, -0.06, 0);
  const boltCap = new Mesh(new SphereGeometry(0.16, 10, 8), sb.agedBrass);
  boltCap.position.set(0, 0.82, 0);
  lockBoltGroup.add(boltShaft, boltBar, boltCap);
  decorGroup.add(lockBoltGroup);

  let scalePlate = null;
  let gramWeight = null;
  const gramWeights = [];
  let drawerLever = null;
  let clockLever = null;
  let lampLever = null;
  let casementGate = null;
  let casementLever = null;
  let drawerHoistGroup = null;
  const drawerPulleyWheels = [];
  const drawerHoistCables = [];
  let clockRetainerPivot = null;
  let lampClaspLeft = null;
  let lampClaspRight = null;
  let drawerHoistReleased = false;
  let _drawerHoistT = 0;
  const _pendingWorldEvents = [];
  const _triggeredMemories = new Set();

  function triggerStoryMemory(wingId, index, title) {
    if (_triggeredMemories.has(wingId)) return;
    _triggeredMemories.add(wingId);
    _pendingWorldEvents.push({
      type: 'story_memory',
      wingId,
      index,
      title,
      line: ZONE1_MEMORY_LINES[index] || '',
      unlockedCount: _triggeredMemories.size,
      totalMemories: ZONE1_MEMORY_LINES.length,
    });
  }

  if (puzzleSystem) {
    // Apothecary Balance Scale — circular inlaid brass pan liner nestled inside the round dish (3/3 weights)
    scalePlate = puzzleSystem.addPressurePlate({
      x: initialPanPose.panX,
      y: initialPanPose.panFloorY,
      z: initialPanPose.panZ,
      width: 1.88,
      shape: 'circle',
      mode: 'momentary',
      targets: [],
      requiredBlocks: 3,
      allowSpiderWeight: false,
    });

    // =========================================================================
    // WING 1 — THE SUNKEN DRAWER HOIST (South Pit -> Tabletop + Story Memory I)
    // =========================================================================
    // Sculpted brass elevator cage with riveted iron base, open North release deck, 4 corner stanchions & overhead yoke
    drawerHoistGroup = markNoOcclude(new Group());
    drawerHoistGroup.name = 'DrawerBrassHoist';
    drawerHoistGroup.position.set(3.6, -2.06, 15.85);
    const hoistBase = new Mesh(new BoxGeometry(1.62, 0.08, 1.62), sb.darkIron);
    hoistBase.position.y = -0.04;
    const hoistDeck = new Mesh(new BoxGeometry(1.5, 0.1, 1.5), sb.agedBrass);
    hoistDeck.position.y = 0.03;
    // 3 low brass deck guard rails (South, West, East — leaving North side open for release onto desk)
    const railS = new Mesh(new BoxGeometry(1.5, 0.12, 0.08), sb.agedBrass);
    railS.position.set(0, 0.12, 0.71);
    const railW = new Mesh(new BoxGeometry(0.08, 0.12, 1.46), sb.agedBrass);
    railW.position.set(-0.71, 0.12, 0);
    const railE = new Mesh(new BoxGeometry(0.08, 0.12, 1.46), sb.agedBrass);
    railE.position.set(0.71, 0.12, 0);
    drawerHoistGroup.add(hoistBase, hoistDeck, railS, railW, railE);

    // 4 slender corner stanchions rising to the overhead winch cross-yoke
    for (const [sx, sz] of [[-0.7, -0.43], [0.7, -0.43], [-0.7, 0.68], [0.7, 0.68]]) {
      const post = new Mesh(new CylinderGeometry(0.036, 0.042, 1.0, 8), sb.darkIron);
      post.position.set(sx, 0.54, sz);
      drawerHoistGroup.add(post);
    }
    const yokeBar = new Mesh(new BoxGeometry(1.52, 0.09, 0.12), sb.agedBrass);
    yokeBar.position.set(0, 1.02, -0.43);
    const sideTieL = new Mesh(new BoxGeometry(0.08, 0.07, 1.15), sb.darkIron);
    sideTieL.position.set(-0.7, 1.02, 0.12);
    const sideTieR = new Mesh(new BoxGeometry(0.08, 0.07, 1.15), sb.darkIron);
    sideTieR.position.set(0.7, 1.02, 0.12);
    const yokeEye = new Mesh(new TorusGeometry(0.11, 0.028, 8, 16), sb.agedBrass);
    yokeEye.position.set(0, 1.12, -0.43);
    drawerHoistGroup.add(yokeBar, sideTieL, sideTieR, yokeEye);
    root.add(drawerHoistGroup);

    // Twin brass gallows guide rails rising above the desk edge with overhead pulley sheaves & live cables
    const gallowsCrossbar = markNoOcclude(new Mesh(new BoxGeometry(1.66, 0.12, 0.16), sb.darkIron));
    gallowsCrossbar.position.set(3.6, 1.68, 15.1);
    decorGroup.add(gallowsCrossbar);
    for (const gx of [2.9, 4.3]) {
      const guideRail = markNoOcclude(new Mesh(new CylinderGeometry(0.055, 0.062, 3.88, 10), sb.agedBrass));
      guideRail.position.set(gx, -0.22, 15.1);
      const railFoot = markNoOcclude(new Mesh(new CylinderGeometry(0.13, 0.15, 0.1, 10), sb.darkIron));
      railFoot.position.set(gx, -2.12, 15.1);
      const pulleyArm = markNoOcclude(new Mesh(new BoxGeometry(0.14, 0.12, 0.46), sb.darkIron));
      pulleyArm.position.set(gx, 1.64, 15.28);
      decorGroup.add(guideRail, railFoot, pulleyArm);

      // Animated spinning brass pulley sheave + live shortening hoist cable
      const wheel = markNoOcclude(new Group());
      wheel.position.set(gx, 1.58, 15.42);
      const sheave = new Mesh(new CylinderGeometry(0.18, 0.18, 0.07, 16), sb.agedBrass);
      sheave.rotation.z = Math.PI * 0.5;
      const sheaveGroove = new Mesh(new TorusGeometry(0.16, 0.025, 6, 16), sb.darkIron);
      sheaveGroove.rotation.y = Math.PI * 0.5;
      const sheavePin = new Mesh(new CylinderGeometry(0.04, 0.04, 0.14, 8), sb.darkIron);
      sheavePin.rotation.z = Math.PI * 0.5;
      wheel.add(sheave, sheaveGroove, sheavePin);
      root.add(wheel);
      drawerPulleyWheels.push(wheel);

      const cable = markNoOcclude(new Mesh(new CylinderGeometry(0.022, 0.022, 1.0, 8), sb.agedBrass));
      cable.position.set(gx, 0.25, 15.42);
      root.add(cable);
      drawerHoistCables.push(cable);
    }

    const weightDrawer = puzzleSystem.addPhysicsBlock({
      x: 3.6,
      y: -1.7,
      z: 15.85,
      size: 0.56,
      material: sb.agedBrass,
      visualChild: createBrassGramWeight(sb, 0.62),
      held: true,
      releasePos: new Vector3(4.0, 0.58, 13.3),
      releaseVel: new Vector3(2.8, 2.2, -3.4),
      releasedRespawnPos: new Vector3(8.5, 0.58, 9.2),
    });

    drawerLever = puzzleSystem.addPullLever({
      x: 5.05,
      y: -1.18,
      z: 15.22,
      facing: new Vector3(0, 0, 1),
      baseMaterial: sb.darkIron,
      armMaterial: sb.agedBrass,
      workshopStyle: true,
      oneShot: true,
      onActivate: () => {
        triggerStoryMemory('drawer', 0, 'THE SUNKEN DRAWER');
      },
    });
    markNoOcclude(drawerLever.group);

    // =========================================================================
    // WING 2 — THE MANTEL CLOCK GEARS (Center-North Arch -> Desk + Story Memory II)
    // =========================================================================
    // Sculpted brass drop-chute mounted flush on Tier 2 of the Mantel Clock arch (y = 8.65)
    const clockChute = markNoOcclude(new Group());
    clockChute.name = 'ClockBrassChute';
    clockChute.position.set(-2.8, 8.66, -5.05);
    const chuteBed = new Mesh(new BoxGeometry(1.16, 0.1, 1.32), sb.agedBrass);
    chuteBed.rotation.x = 0.12;
    const chuteFootL = new Mesh(new BoxGeometry(0.14, 0.22, 1.1), sb.darkIron);
    chuteFootL.position.set(-0.52, -0.06, -0.05);
    const chuteFootR = new Mesh(new BoxGeometry(0.14, 0.22, 1.1), sb.darkIron);
    chuteFootR.position.set(0.52, -0.06, -0.05);
    const chuteRailL = new Mesh(new BoxGeometry(0.08, 0.24, 1.32), sb.agedBrass);
    chuteRailL.position.set(-0.54, 0.14, 0);
    chuteRailL.rotation.x = 0.12;
    const chuteRailR = new Mesh(new BoxGeometry(0.08, 0.24, 1.32), sb.agedBrass);
    chuteRailR.position.set(0.54, 0.14, 0);
    chuteRailR.rotation.x = 0.12;
    const chuteBackstop = new Mesh(new BoxGeometry(1.16, 0.28, 0.08), sb.darkIron);
    chuteBackstop.position.set(0, 0.22, -0.62);
    clockChute.add(chuteBed, chuteFootL, chuteFootR, chuteRailL, chuteRailR, chuteBackstop);
    decorGroup.add(clockChute);

    // Animated hinged brass retainer bar swinging open when clockLever is pulled
    clockRetainerPivot = markNoOcclude(new Group());
    clockRetainerPivot.name = 'ClockChuteRetainer';
    clockRetainerPivot.position.set(-2.8, 8.62, -4.42);
    const retainerAxle = new Mesh(new CylinderGeometry(0.036, 0.036, 1.24, 8), sb.darkIron);
    retainerAxle.rotation.z = Math.PI * 0.5;
    const retainerGate = new Mesh(new BoxGeometry(1.06, 0.34, 0.07), sb.agedBrass);
    retainerGate.position.set(0, 0.2, 0);
    const retainerLatch = new Mesh(new BoxGeometry(0.18, 0.42, 0.1), sb.darkIron);
    retainerLatch.position.set(0, 0.22, 0.02);
    clockRetainerPivot.add(retainerAxle, retainerGate, retainerLatch);
    root.add(clockRetainerPivot);

    const weightClock = puzzleSystem.addPhysicsBlock({
      x: -2.8,
      y: 9.02,
      z: -5.05,
      size: 0.56,
      material: sb.agedBrass,
      visualChild: createBrassGramWeight(sb, 0.62),
      held: true,
      releasePos: new Vector3(-2.6, 8.9, -3.5),
      releaseVel: new Vector3(4.2, 1.6, 5.0),
      releasedRespawnPos: new Vector3(3.5, 0.58, 2.5),
    });

    clockLever = puzzleSystem.addPullLever({
      x: -5.0,
      y: 9.06,
      z: -4.72,
      facing: new Vector3(0, 0, 1),
      baseMaterial: sb.darkIron,
      armMaterial: sb.agedBrass,
      workshopStyle: true,
      oneShot: true,
      onActivate: () => {
        weightClock.release();
        triggerStoryMemory('clock', 1, 'THE MANTEL CLOCK');
      },
    });
    markNoOcclude(clockLever.group);

    // =========================================================================
    // WING 3 — THE HIGH CANOPY GOOSENECK LAMP (High North -> Sunbeam Drop + Story Memory III)
    // =========================================================================
    // Turned brass rim-clamp pulley bracket seated onto the outer dome shoulder + articulated twin-jaw clasp
    const lampRig = markNoOcclude(new Group());
    lampRig.name = 'LampPendantPulley';
    lampRig.position.set(5.45, 16.45, -5.12);
    const rimClamp = new Mesh(new BoxGeometry(0.46, 0.16, 0.28), sb.darkIron);
    rimClamp.position.set(-0.18, 0.06, -0.06);
    rimClamp.rotation.y = -0.36;
    const lampPulley = new Mesh(new CylinderGeometry(0.16, 0.16, 0.08, 14), sb.agedBrass);
    lampPulley.rotation.x = Math.PI * 0.5;
    lampPulley.rotation.z = -0.36;
    const lampCord = new Mesh(new CylinderGeometry(0.026, 0.026, 0.94, 8), sb.agedBrass);
    lampCord.position.y = -0.48;
    const claspHub = new Mesh(new CylinderGeometry(0.09, 0.1, 0.12, 10), sb.darkIron);
    claspHub.position.y = -0.94;
    lampRig.add(rimClamp, lampPulley, lampCord, claspHub);
    decorGroup.add(lampRig);

    // Articulated twin brass caliper jaws that snap open when lampLever triggers
    lampClaspLeft = markNoOcclude(new Group());
    lampClaspLeft.position.set(5.45, 15.51, -5.12);
    const jawLArm = new Mesh(new BoxGeometry(0.06, 0.34, 0.1), sb.agedBrass);
    jawLArm.position.set(-0.13, -0.15, 0);
    jawLArm.rotation.z = -0.34;
    const jawLTip = new Mesh(new BoxGeometry(0.14, 0.06, 0.1), sb.agedBrass);
    jawLTip.position.set(-0.14, -0.31, 0);
    lampClaspLeft.add(jawLArm, jawLTip);
    root.add(lampClaspLeft);

    lampClaspRight = markNoOcclude(new Group());
    lampClaspRight.position.set(5.45, 15.51, -5.12);
    const jawRArm = new Mesh(new BoxGeometry(0.06, 0.34, 0.1), sb.agedBrass);
    jawRArm.position.set(0.13, -0.15, 0);
    jawRArm.rotation.z = 0.34;
    const jawRTip = new Mesh(new BoxGeometry(0.14, 0.06, 0.1), sb.agedBrass);
    jawRTip.position.set(0.14, -0.31, 0);
    lampClaspRight.add(jawRArm, jawRTip);
    root.add(lampClaspRight);

    const weightLamp = puzzleSystem.addPhysicsBlock({
      x: 5.45,
      y: 15.12,
      z: -5.12,
      size: 0.56,
      material: sb.agedBrass,
      visualChild: createBrassGramWeight(sb, 0.62),
      held: true,
      releasePos: new Vector3(5.65, 14.85, -4.6),
      releaseVel: new Vector3(4.6, 0.8, 4.8),
      releasedRespawnPos: new Vector3(12.2, 0.58, 2.2),
    });

    lampLever = puzzleSystem.addPullLever({
      x: 4.55,
      y: 16.82,
      z: -5.45,
      facing: new Vector3(0.55, 0, 0.84),
      baseMaterial: sb.darkIron,
      armMaterial: sb.agedBrass,
      workshopStyle: true,
      oneShot: true,
      onActivate: () => {
        weightLamp.release();
        triggerStoryMemory('lamp', 2, 'THE HIGH CANOPY');
      },
    });
    markNoOcclude(lampLever.group);

    gramWeights.push(weightDrawer, weightClock, weightLamp);
    gramWeight = weightDrawer;

    // Register visual Focus Mode linkage lines from all 3 Wing Levers -> Apothecary Balance Scale
    for (const wingLever of [drawerLever, clockLever, lampLever]) {
      if (wingLever?.mesh && scalePlate?.mesh) {
        puzzleSystem._links.push({
          trigger: wingLever,
          gate: scalePlate,
          fromMesh: wingLever.mesh,
          toMesh: scalePlate.mesh,
          isActive: false,
        });
      }
    }

    // Mechanically Locked Brass Casement Latch (Unlocked once 3/3 Weights balance the Scale -> Hinged Glass Sash)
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

    casementLever = puzzleSystem.addPullLever({
      x: leverX,
      y: 16.5,
      z: -MULLION_Z,
      facing: new Vector3(-1, 0, 0),
      targets: [casementGate],
      baseMaterial: sb.darkIron,
      armMaterial: sb.agedBrass,
      workshopStyle: true,
      locked: true,
      unlockSources: [scalePlate],
      lockBoltMesh: lockBoltGroup,
      lockBoltRetractOffset: new Vector3(0, 1.15, 0),
      lockDuration: 0.8,
    });
    markNoOcclude(casementLever.group);

    // 10 Hidden Golden Silk Spools tucked into nooks, crannies & vertical perches across every wing
    const GOLDEN_SPOOL_SPOTS = [
      { id: 'z1_spool_teacup', x: -14.0, y: 2.35, z: 8.2 },       // 1. Inside the Porcelain Teacup
      { id: 'z1_spool_thimble', x: -22.0, y: 1.35, z: 3.8 },      // 2. Atop the Brass Thimble
      { id: 'z1_spool_watch', x: -13.8, y: 1.35, z: 0.35 },       // 3. Beneath the Open Pocket Watch lid
      { id: 'z1_spool_magnifier', x: 6.2, y: 7.28, z: -2.0 },     // 4. Perched on the Magnifying Glass rim
      { id: 'z1_spool_drawer', x: -4.4, y: -1.55, z: 19.2 },      // 5. Deep in the Sunken Drawer's far nook
      { id: 'z1_spool_clock_arch', x: -8.2, y: 6.95, z: -4.4 },   // 6. Tucked inside the Mantel Clock arch
      { id: 'z1_spool_calipers', x: -20.5, y: 11.4, z: -13.3 },   // 7. Hanging in the North Brass Calipers
      { id: 'z1_spool_mid_shelf', x: -20.2, y: 18.0, z: -12.4 },  // 8. Hidden between Apothecary Vials (y=17.3)
      { id: 'z1_spool_high_pendulum', x: 0.0, y: 31.1, z: -12.6 }, // 9. Atop the high Upper Shelf pendulum box
      { id: 'z1_spool_scale_pan', x: 19.5, y: 1.95, z: 1.95 },    // 10. Atop the Balance Scale North pan
    ];
    for (const spot of GOLDEN_SPOOL_SPOTS) {
      puzzleSystem.addCollectible({ ...spot, style: 'spool' });
    }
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

  // Distant Frozen Clock Tower — crisp storybook silhouette scaled naturally into the painted village center
  const ctGroup = new Group();
  ctGroup.name = 'VistaClockTower';
  ctGroup.position.set(166, 4.2, -3.0);
  ctGroup.scale.setScalar(0.76);
  vista.add(ctGroup);

  const addCtPart = (mesh, x, y, z, inkAngle = 0) => {
    mesh.position.set(x, y, z);
    if (inkAngle > 0) markNoOcclude(addInkEdges(mesh, inkAngle, 0.18));
    ctGroup.add(mesh);
    return mesh;
  };
  const ctStoneMat = getVistaMat('weatheredStone', 0.34);
  const ctPlasterMat = getVistaMat('paintedPlaster', 0.3);
  const ctRoofMat = getVistaMat('terracottaShingle', 0.26);
  const ctIronMat = getVistaMat('darkIron', 0.26);
  const ctWoodMat = getVistaMat('oakWood', 0.28);

  // Tapered 4-sided stone & plaster shaft seated neatly into the painted village treeline
  addCtPart(new Mesh(new CylinderGeometry(5.5, 6.2, 7.2, 4), ctStoneMat), 0, 3.6, 0, 35).rotation.y = Math.PI * 0.25;
  addCtPart(new Mesh(new CylinderGeometry(4.55, 5.45, 23.0, 4), ctPlasterMat), 0, 18.2, 0, 35).rotation.y = Math.PI * 0.25;
  // Tiny adjacent village chapel annex tucked along the lower flank
  addCtPart(new Mesh(new BoxGeometry(4.6, 4.8, 5.6), ctPlasterMat), -2.2, 2.4, 5.2);
  const annexRoof = addCtPart(new Mesh(new CylinderGeometry(0.25, 4.2, 3.0, 4), ctRoofMat), -2.2, 6.3, 5.2);
  annexRoof.rotation.y = Math.PI * 0.25;

  // Subtle corner stone quoins up the shaft corners
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let q = 0; q < 5; q++) {
        const qy = 8.4 + q * 4.1;
        const inset = 3.55 - q * 0.11;
        addCtPart(new Mesh(new BoxGeometry(0.95, 1.35, 0.95), ctStoneMat), sx * inset, qy, sz * inset);
      }
    }
  }
  // Molded cornice & timber eaves skirt
  addCtPart(new Mesh(new BoxGeometry(8.6, 1.35, 8.6), ctStoneMat), 0, 30.2, 0, 30);
  addCtPart(new Mesh(new BoxGeometry(7.9, 0.65, 7.9), ctWoodMat), 0, 31.1, 0);
  // Belfry tier with 4 corner stone piers & dark recessed arched belfry openings
  addCtPart(new Mesh(new BoxGeometry(6.4, 6.4, 6.4), ctPlasterMat), 0, 34.5, 0, 30);
  for (const [ax, az, rotY] of [[-3.25, 0, 0], [0, 3.25, Math.PI * 0.5], [0, -3.25, Math.PI * 0.5]]) {
    const archRect = addCtPart(new Mesh(new BoxGeometry(0.32, 3.4, 2.3), ctIronMat), ax, 33.9, az);
    archRect.rotation.y = rotY;
    const archTop = addCtPart(new Mesh(new CylinderGeometry(1.15, 1.15, 0.34, 14), ctIronMat), ax, 35.6, az);
    archTop.rotation.z = Math.PI * 0.5;
    archTop.rotation.y = rotY;
  }
  // Steep pitched terracotta pyramidal spire + flaring eaves + iron weathervane finial
  const ctEaves = addCtPart(new Mesh(new CylinderGeometry(4.9, 6.1, 1.8, 4), ctRoofMat), 0, 38.6, 0, 30);
  ctEaves.rotation.y = Math.PI * 0.25;
  const ctSpireRoof = addCtPart(new Mesh(new CylinderGeometry(0.35, 5.1, 11.4, 4), ctRoofMat), 0, 44.8, 0, 30);
  ctSpireRoof.rotation.y = Math.PI * 0.25;
  addCtPart(new Mesh(new CylinderGeometry(0.11, 0.19, 4.8, 8), ctIronMat), 0, 52.6, 0);
  addCtPart(new Mesh(new SphereGeometry(0.45, 8, 6), getVistaMat('agedBrass', 0.26)), 0, 50.6, 0);

  // Crisp pale ivory clock dial + dark Roman tick marks + stationary frozen hands just shy of noon
  const vFace = addCtPart(new Mesh(new CylinderGeometry(2.75, 2.75, 0.34, 24), getVistaMat('parchment', 0.18)), -3.55, 25.0, 0);
  vFace.rotation.z = Math.PI * 0.5;
  const vRim = addCtPart(new Mesh(new TorusGeometry(2.85, 0.28, 8, 24), getVistaMat('agedBrass', 0.24)), -3.72, 25.0, 0);
  vRim.rotation.y = Math.PI * 0.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = addCtPart(
      new Mesh(new BoxGeometry(0.16, i % 3 === 0 ? 0.55 : 0.34, 0.14), ctIronMat),
      -3.78,
      25.0 + Math.cos(a) * 2.18,
      Math.sin(a) * 2.18,
    );
    tick.rotation.x = a;
  }
  addCtPart(new Mesh(new BoxGeometry(0.22, 1.6, 0.28), ctIronMat), -3.86, 25.75, 0.08);
  const vMin = addCtPart(new Mesh(new BoxGeometry(0.22, 2.2, 0.2), ctIronMat), -3.9, 26.05, -0.28);
  vMin.rotation.x = 0.22;

  // Distant Hilltop Windmill — crisp storybook ridge miniature seated directly onto the painted green hilltop ridge
  const wmX = 174;
  const wmZ = 31;
  const wmBaseY = 26.2;
  const wmGroup = new Group();
  wmGroup.name = 'VistaHilltopWindmill';
  wmGroup.position.set(wmX, wmBaseY, wmZ);
  wmGroup.scale.setScalar(0.84);
  vista.add(wmGroup);

  const wmPlinth = new Mesh(new CylinderGeometry(2.15, 2.55, 3.0, 16), getVistaMat('weatheredStone', 0.32));
  wmPlinth.position.y = 1.5;
  const wmTower = new Mesh(new CylinderGeometry(1.22, 2.08, 8.6, 16), getVistaMat('paintedPlaster', 0.28));
  wmTower.position.y = 6.9;
  markNoOcclude(addInkEdges(wmTower, 38, 0.14));
  const wmEaves = new Mesh(new CylinderGeometry(1.52, 1.66, 0.55, 16), getVistaMat('oakWood', 0.24));
  wmEaves.position.y = 11.25;
  const wmCap = new Mesh(new CylinderGeometry(0.16, 1.68, 3.3, 14), getVistaMat('terracottaShingle', 0.22));
  wmCap.position.y = 13.05;
  markNoOcclude(addInkEdges(wmCap, 38, 0.16));
  const wmDoor = new Mesh(new BoxGeometry(0.3, 1.65, 0.95), getVistaMat('oakWood', 0.26));
  wmDoor.position.set(-2.05, 1.1, 0);
  wmGroup.add(wmPlinth, wmTower, wmEaves, wmCap, wmDoor);

  const vistaWindmillPivot = new Group();
  vistaWindmillPivot.position.set(-1.55, 10.6, 0);
  wmGroup.add(vistaWindmillPivot);
  const wmWoodMat = getVistaMat('oakWood', 0.22);
  const wmSailMat = getVistaMat('parchment', 0.24);
  const vHub = new Mesh(new CylinderGeometry(0.32, 0.38, 0.72, 10), wmWoodMat);
  vHub.rotation.z = Math.PI * 0.5;
  vistaWindmillPivot.add(vHub);
  for (let i = 0; i < 4; i++) {
    const sailArm = new Group();
    sailArm.rotation.x = (i / 4) * Math.PI * 2;
    const spar = new Mesh(new BoxGeometry(0.15, 4.9, 0.2), wmWoodMat);
    spar.position.set(0, 2.45, 0);
    const cloth = new Mesh(new BoxGeometry(0.08, 3.65, 0.95), wmSailMat);
    cloth.position.set(0.05, 2.85, 0.52);
    sailArm.add(spar, cloth);
    for (let r = 0; r < 4; r++) {
      const rung = new Mesh(new BoxGeometry(0.12, 0.09, 1.02), wmWoodMat);
      rung.position.set(0.03, 1.35 + r * 1.0, 0.5);
      sailArm.add(rung);
    }
    vistaWindmillPivot.add(sailArm);
  }

  // Merge static decor/structural meshes and InkEdges by material to stay under mobile draw-call budgets
  batchStaticGeometry({
    root,
    decorGroup,
    cameraOccluders: collisionWorld.cameraOccluders,
    excludedObjects: [
      ...heroModelSlots.map((slot) => slot.holder),
      ...rotatingPivots.map((rp) => rp.pivot),
      ...movingParts.map((mp) => mp.mesh),
      ...ivyCards.map((ic) => ic.mesh),
      vistaWindmillPivot,
      lockBoltGroup,
      drawerHoistGroup,
      ...drawerPulleyWheels,
      ...drawerHoistCables,
      clockRetainerPivot,
      lampClaspLeft,
      lampClaspRight,
      casementGate?.pivot,
      casementLever?.group,
      drawerLever?.group,
      clockLever?.group,
      lampLever?.group,
      scalePlate?.group,
      ...gramWeights.map((w) => w.mesh),
    ],
  });

  const spawnPoint = new Vector3(-25.5, 0.43, 2.0);
  const spawnNormal = new Vector3(0, 1, 0);
  const spawnForward = new Vector3(1, 0, 0);
  let _breezeTime = 0;
  let _scaleBalanceT = 0;
  let _clockGateT = 0;
  let _lampClaspT = 0;
  let _watchChimeCooldown = 0;
  let _milestones = createZone1MilestoneState();

  function syncScalePose(easedProgress) {
    const pose = computeScaleSouthPanPose(easedProgress);
    if (scaleRig && scaleRig.beamPivot && scaleRig.beamPivot.parent) {
      scaleRig.beamPivot.rotation.x = pose.tilt;
      if (scaleRig.northPan) scaleRig.northPan.rotation.x = -pose.tilt;
      if (scaleRig.southPan) scaleRig.southPan.rotation.x = -pose.tilt;
    }
    if (scalePlate) {
      scalePlate.pos.set(pose.panX, pose.panFloorY, pose.panZ);
      scalePlate.group.position.set(pose.panX, pose.panFloorY - 0.015, pose.panZ);
    }
    if (southPanCol) {
      southPanCol.maxY = pose.panFloorY;
      southPanCol.minY = pose.panFloorY - 0.16;
      southPanMesh.position.set(pose.panX, pose.panFloorY - 0.08, pose.panZ);
    }
  }

  function syncDrawerHoistVisuals(easedHoist) {
    const liftY = -2.06 + easedHoist * 2.24;
    if (drawerHoistGroup) {
      drawerHoistGroup.position.set(3.6, liftY, 15.85);
    }
    const yokeTopY = liftY + 1.02;
    const pulleyY = 1.58;
    const cableLen = Math.max(0.18, pulleyY - yokeTopY);
    for (let i = 0; i < drawerHoistCables.length; i++) {
      const cable = drawerHoistCables[i];
      cable.scale.set(1, cableLen, 1);
      cable.position.y = yokeTopY + cableLen * 0.5;
    }
    for (let i = 0; i < drawerPulleyWheels.length; i++) {
      drawerPulleyWheels[i].rotation.x = easedHoist * Math.PI * 3.4;
    }
    return liftY;
  }

  syncScalePose(0);
  syncDrawerHoistVisuals(0);

  return {
    root,
    decorGroup,
    walkables,
    seatedProps,
    heroModelSlots,
    sillTopY,
    scalePlate,
    gramWeight,
    gramWeights,
    drawerLever,
    clockLever,
    lampLever,
    casementGate,
    casementLever,
    lockBoltGroup,
    scaleRig,
    spawnPoint,
    spawnNormal,
    spawnForward,
    zoneId: 'zone1_workbench',
    memoryLines: ZONE1_MEMORY_LINES,
    getScaleProgress() {
      return {
        seated: scalePlate ? scalePlate.activeBlockCount || 0 : 0,
        required: scalePlate ? scalePlate.requiredBlocks || 3 : 3,
      };
    },
    resetProgress() {
      _milestones = createZone1MilestoneState();
      _scaleBalanceT = 0;
      _drawerHoistT = 0;
      _clockGateT = 0;
      _lampClaspT = 0;
      drawerHoistReleased = false;
      _watchChimeCooldown = 0;
      _pendingWorldEvents.length = 0;
      _triggeredMemories.clear();
      syncDrawerHoistVisuals(0);
      syncScalePose(0);
      if (clockRetainerPivot) clockRetainerPivot.rotation.x = 0;
      if (lampClaspLeft) lampClaspLeft.rotation.z = 0;
      if (lampClaspRight) lampClaspRight.rotation.z = 0;
    },
    checkBoundary(spider, grappleSystem) {
      return enforceRoomEnclosure({
        spider,
        grappleSystem,
        casementOpenT: casementGate ? casementGate.openT : 0,
        sillTopY,
      });
    },
    evaluateProgress(spiderPos) {
      const casementOpenT = casementGate ? casementGate.openT : 0;
      const evaluated = evaluateZone1Milestones({
        scalePlateActive: Boolean(scalePlate && scalePlate.active),
        scaleWeightCount: scalePlate ? scalePlate.activeBlockCount || 0 : 0,
        requiredWeights: scalePlate ? scalePlate.requiredBlocks || 3 : 3,
        casementLeverActive: Boolean(casementLever && casementLever.active),
        casementOpenT,
        state: _milestones,
      });
      _milestones = evaluated.state;
      const events = [..._pendingWorldEvents, ...evaluated.events];
      _pendingWorldEvents.length = 0;

      // Micro-delight: stepping onto the open brass Pocket Watch dial chimes its frozen escapement
      if (spiderPos && _watchChimeCooldown <= 0) {
        const dx = spiderPos.x - -13.8;
        const dz = spiderPos.z - 1.2;
        if (dx * dx + dz * dz < 1.35 * 1.35 && spiderPos.y >= 0.3 && spiderPos.y <= 1.2) {
          _watchChimeCooldown = 5.0;
          events.push('pocket_watch_chime');
        }
      }

      if (
        !_milestones.completed &&
        isZone1VictoryReached({ spiderPos, casementOpenT, sillTopY })
      ) {
        _milestones = { ..._milestones, completed: true };
        events.push('zone_complete');
      }
      return events;
    },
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
      if (_watchChimeCooldown > 0) {
        _watchChimeCooldown = Math.max(0, _watchChimeCooldown - stepDt);
      }
      updateWatercolorTime(stepDt);
      dustMotes.update(stepDt);
      vistaWindmillPivot.rotation.x += WINDMILL_SPEED * 0.75 * stepDt;
      for (let i = 0; i < ivyCards.length; i++) {
        const ic = ivyCards[i];
        ic.mesh.rotation.z = ic.baseRz + Math.sin(_breezeTime * 1.35 + ic.phase) * 0.032;
        ic.mesh.rotation.x = ic.baseRx + Math.cos(_breezeTime * 0.95 + ic.phase) * 0.02;
      }

      // Wing 1: Smoothly winch the Brass Drawer Hoist cage up on its twin cables & pulleys and release Weight #1
      if (drawerHoistGroup && drawerLever && drawerLever.active && _drawerHoistT < 1) {
        _drawerHoistT = Math.min(1, _drawerHoistT + stepDt * 1.05);
        const easedHoist = _drawerHoistT * _drawerHoistT * (3 - 2 * _drawerHoistT);
        const liftY = syncDrawerHoistVisuals(easedHoist);
        if (gramWeights[0] && gramWeights[0].held) {
          gramWeights[0].pos.set(3.6, liftY + 0.36, 15.85);
          gramWeights[0].mesh.position.copy(gramWeights[0].pos);
        }
        if (_drawerHoistT >= 1 && !drawerHoistReleased) {
          drawerHoistReleased = true;
          if (gramWeights[0]) {
            gramWeights[0].release();
          }
        }
      }

      // Wing 2: Swing open the Mantel Clock chute's hinged brass retainer gate on lever pull
      if (clockRetainerPivot && clockLever && clockLever.active && _clockGateT < 1) {
        _clockGateT = Math.min(1, _clockGateT + stepDt * 3.8);
        const easedGate = _clockGateT * _clockGateT * (3 - 2 * _clockGateT);
        clockRetainerPivot.rotation.x = easedGate * 1.38;
      }

      // Wing 3: Snap open the Gooseneck Lamp's twin brass caliper jaws on lever pull
      if (lampClaspLeft && lampClaspRight && lampLever && lampLever.active && _lampClaspT < 1) {
        _lampClaspT = Math.min(1, _lampClaspT + stepDt * 4.4);
        const easedClasp = _lampClaspT * _lampClaspT * (3 - 2 * _lampClaspT);
        lampClaspLeft.rotation.z = -easedClasp * 0.62;
        lampClaspRight.rotation.z = easedClasp * 0.62;
      }

      // Progressively level the apothecary balance scale (0/3 -> 1/3 -> 2/3 -> 3/3 LEVEL)
      // keeping the visual brass dish, circular liner plate, and walkable pan collider 100% locked together
      if (scaleRig && scaleRig.beamPivot && scaleRig.beamPivot.parent) {
        const targetT = scalePlate ? scalePlate.progress || 0 : 0;
        const rate = 1 / 0.65;
        if (_scaleBalanceT < targetT) {
          _scaleBalanceT = Math.min(targetT, _scaleBalanceT + stepDt * rate);
        } else if (_scaleBalanceT > targetT) {
          _scaleBalanceT = Math.max(targetT, _scaleBalanceT - stepDt * rate);
        }
        const eased = _scaleBalanceT * _scaleBalanceT * (3 - 2 * _scaleBalanceT);
        syncScalePose(eased);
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
    },
    setDustDensity(density) {
      if (dustMotes.points && dustMotes.points.material) {
        dustMotes.points.material.opacity = 0.62 * Math.max(0.2, Math.min(1, density));
      }
    },
  };
}
