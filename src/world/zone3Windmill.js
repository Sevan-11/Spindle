import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { WINDMILL_SPEED } from '../config/constants.js';
import { batchStaticGeometry } from '../render/staticBatcher.js';
import {
  addInkEdges,
  applyStorybookAtmosphere,
  createCurvedHorizonVista,
  createFloatingMotes,
  createVolumetricBeamMaterial,
  getStorybookMaterials,
  getWatercolorTextures,
  updateWatercolorTime,
} from '../render/watercolorToolkit.js';
import { applyWindDraftForces, createWindDraftColumn, createZoneBuilder } from './zoneKit.js';
import {
  buildJammedWrenchBrakeProp,
  buildNoonDialPlaque,
  buildOilCan,
  buildStoryClueHalo,
} from './storyProps.js';
import {
  addGuardRail,
  addHoistRig,
  addHumanDoorway,
  addKneeBrace,
  addSupportPost,
  addTimberLadder,
  addTimberStaircase,
} from './humanArchitecture.js';
import {
  ZONE3_MEMORY_LINES,
  createZone3MilestoneState,
  enforceZone3Enclosure,
  evaluateZone3Milestones,
  isZone3VictoryReached,
} from './zone3Logic.js';

export function buildZone3Windmill(scene, collisionWorld, puzzleSystem = null, renderer = null) {
  const root = new Group();
  root.name = 'Zone3ValleyWindmill';
  scene.add(root);

  const decorGroup = new Group();
  decorGroup.name = 'Zone3Decor';
  root.add(decorGroup);

  applyStorybookAtmosphere(scene, renderer, 'dawn');
  const sb = getStorybookMaterials();
  const wcTex = getWatercolorTextures();
  const builder = createZoneBuilder({ root, decorGroup, collisionWorld, sb });
  const { addBox, addCyl, addWalkableGear, seatProp, markNoOcclude, walkables, seatedProps } = builder;

  // Floating golden flour & dust motes drifting across the warm mill shaft
  const millMotes = createFloatingMotes(
    { minX: -18, maxX: 18, minY: 1, maxY: 40, minZ: -18, maxZ: 18 },
    160,
  );
  markNoOcclude(millMotes.points);
  decorGroup.add(millMotes.points);

  collisionWorld.shaftBounds = {
    minX: -19.2,
    maxX: 25.5,
    minZ: -19.2,
    maxZ: 19.2,
    abyssY: -8.0,
  };

  // =========================================================================
  // 1. AIRTIGHT TIMBER MILL TOWER WALLS, FLOOR, ROOF & BREEZE SHUTTER
  // =========================================================================
  addBox(0, -0.6, 0, 40.4, 1.2, 40.4, 'oakWood', true, { noEdgeWrap: true }, false);
  // North, South, West solid plaster & timber walls
  addBox(0, 21.5, -19.8, 40.8, 44.0, 1.2, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(0, 21.5, 19.8, 40.8, 44.0, 1.2, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(-19.8, 21.5, 0, 1.2, 44.0, 40.8, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);

  // East wall with high Skyway Shutter portal opening (z: -4.5..4.5, y: 29.0..38.4)
  addBox(19.8, 14.5, 0, 1.2, 29.0, 40.8, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(19.8, 34.0, -12.6, 1.2, 12.0, 16.0, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(19.8, 34.0, 12.6, 1.2, 12.0, 16.0, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(19.8, 41.2, 0, 1.2, 5.8, 40.8, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);

  // Solid timber roof cupola ceiling
  addBox(0, 43.2, 0, 42.0, 1.4, 42.0, 'cedarWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);

  // Exterior Skyway Bridge landing perch overlooking the Frozen Clock Tower (victory zone)
  addBox(22.8, 28.6, 0, 7.2, 0.85, 9.8, 'cedarWood', true, { noEdgeWrap: true }, false);
  addBox(22.8, 29.35, -4.6, 6.8, 0.75, 0.55, 'oakWood', true);
  addBox(22.8, 29.35, 4.6, 6.8, 0.75, 0.55, 'oakWood', true);

  // Heavy corner vertical oak structural beams running full shaft height + West entrance doorway
  for (const [bx, bz] of [[-18.8, -18.8], [18.8, -18.8], [-18.8, 18.8], [18.8, 18.8]]) {
    addBox(bx, 21.5, bz, 1.5, 43.0, 1.5, 'oakWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  }
  // West wall arched oak entrance door (where the clockmaker walked in from the Garden Millpath!)
  addHumanDoorway(decorGroup, sb, { x: -19.05, y: 0, z: 0, width: 5.4, height: 9.2, facing: 'x' });
  // Diagonal brackets bracing the exterior East Skyway Bridge underneath
  addKneeBrace(decorGroup, sb, { x1: 19.6, y1: 23.0, z1: -3.6, x2: 24.4, y2: 28.2, z2: -3.6, thick: 0.65 });
  addKneeBrace(decorGroup, sb, { x1: 19.6, y1: 23.0, z1: 3.6, x2: 24.4, y2: 28.2, z2: 3.6, thick: 0.65 });
  // Dramatic warm dawn sunbeam streaming inward through the high East Skyway arch
  const dawnBeam = markNoOcclude(
    new Mesh(
      new CylinderGeometry(3.2, 8.8, 26, 20, 1, true),
      createVolumetricBeamMaterial({ color: 0xffd29a, opacity: 0.22, fresnelPower: 1.8 }),
    ),
  );
  dawnBeam.rotation.z = Math.PI * 0.34;
  dawnBeam.position.set(11.5, 29.5, 0);
  decorGroup.add(dawnBeam);

  // =========================================================================
  // 2. CENTRAL OAK KING-SHAFT, MILLSTONE & TURNING GEARS
  // =========================================================================
  addCyl(0, 21.5, 0, 1.55, 1.75, 43.0, 'oakWood', true, 16);
  // Giant carved grinding millstone at base
  seatProp(addCyl(0, 1.2, 0, 5.2, 5.4, 2.4, 'weatheredStone', true, 22), 0, 'BaseMillstone');
  // Rotating horizontal oak & brass crown gear hugging Tier 1 (y = 14.0)
  const crownGear = addWalkableGear(0, 14.0, 0, 7.6, 12, WINDMILL_SPEED * 0.42, {
    axis: 'y',
    matKey: 'oakWood',
    rimMatKey: 'agedBrass',
    thickness: 0.85,
  });
  // Secondary vertical bevel gear driving the exterior sail axle at Tier 2 (y = 26.5)
  const sailGear = addWalkableGear(-4.2, 26.5, 0, 5.4, 10, WINDMILL_SPEED * 0.55, {
    axis: 'x',
    matKey: 'agedBrass',
    rimMatKey: 'cedarWood',
    thickness: 0.8,
  });

  // =========================================================================
  // 3. THREE TIERS OF TIMBER CATWALKS, HOPPER & FLOUR SACKS
  // =========================================================================
  // Wing 1 — Ground Grain Hopper & Burlap Flour Sacks (West / South-West)
  seatProp(addCyl(-11.0, 2.2, -9.5, 4.2, 1.8, 4.4, 'cedarWood', true, 14), 0, 'GrainHopper');
  const flourMat = new MeshStandardMaterial({ color: 0xdccaa8, roughness: 0.94, metalness: 0.0 });
  for (const [sx, sz, h] of [[-14.2, 5.2, 1.8], [-12.2, 6.8, 2.2], [-14.0, 8.2, 1.6], [10.5, -12.0, 2.1], [12.4, -10.5, 1.8]]) {
    const sack = markNoOcclude(new Mesh(new CylinderGeometry(0.95, 1.25, h, 10), flourMat));
    sack.position.set(sx, h * 0.5, sz);
    decorGroup.add(sack);
    addBox(sx, h * 0.5, sz, 2.1, h, 2.1, 'leather', true, { noCameraOcclude: true }, false).visible = false;
  }

  // Supported wooden chute landing & walkable timber staircase climbing from floor -> Hopper chute (y = 6.0)
  addBox(-11.0, 6.0, 0.0, 4.6, 0.55, 10.5, 'cedarWood', true);
  addSupportPost(decorGroup, sb, { x: -12.8, z: -4.4, yBot: 0, yTop: 5.8, size: 0.72 });
  addSupportPost(decorGroup, sb, { x: -9.2, z: 4.4, yBot: 0, yTop: 5.8, size: 0.72 });
  addTimberStaircase(builder, decorGroup, sb, {
    xStart: -11.0, zStart: 9.9, yBot: 0, yTop: 6.0, dir: '-z', length: 4.7, width: 3.4, steps: 6,
  });

  // Tier 1 perimeter galleries (y = 14.0) with structural support columns & waist-high guardrails
  addBox(-14.5, 14.0, 0, 9.0, 0.72, 34.0, 'oakWood', true);
  addBox(14.5, 14.0, 0, 9.0, 0.72, 34.0, 'oakWood', true);
  addBox(0, 14.0, -14.5, 22.0, 0.72, 9.0, 'oakWood', true);
  addBox(0, 14.0, 14.5, 22.0, 0.72, 9.0, 'oakWood', true);
  for (const [px, pz] of [[-10.2, -10.2], [10.2, -10.2], [-13.5, 10.2], [-10.2, 15.6], [10.2, 10.2]]) {
    addSupportPost(decorGroup, sb, { x: px, z: pz, yBot: 0, yTop: 28.0, size: 0.85, matKey: 'oakWood' });
  }
  addGuardRail(decorGroup, sb, { x: 0, y: 14.36, z: -10.3, length: 18.0, axis: 'x' });
  addGuardRail(decorGroup, sb, { x: 0, y: 14.36, z: 10.3, length: 18.0, axis: 'x' });
  addGuardRail(decorGroup, sb, { x: 10.3, y: 14.36, z: 0, length: 18.0, axis: 'z' });
  // Human maintenance ladders climbing Floor -> Tier 1 (near jammed wrench!) & Tier 1 -> Tier 2 Loft
  addTimberLadder(decorGroup, sb, { x: 11.2, z: -10.6, yBot: 0, yTop: 14.36, facing: 'z', width: 2.2 });
  addTimberLadder(decorGroup, sb, { x: -11.0, z: -10.6, yBot: 14.36, yTop: 28.36, facing: 'z', width: 2.2 });
  addTimberLadder(decorGroup, sb, { x: 11.0, z: 10.6, yBot: 14.36, yTop: 29.16, facing: 'z', width: 2.2 });

  // Wing 2 — Animated Brass Grain Hoist Platform lifted when Brake I releases + overhead pulley rig!
  const hoistGroup = markNoOcclude(new Group());
  hoistGroup.name = 'MillGrainHoist';
  hoistGroup.position.set(-10.0, 3.2, 12.2);
  const hoistDeck = new Mesh(new BoxGeometry(4.4, 0.45, 4.4), sb.cedarWood);
  const hoistRim = new Mesh(new BoxGeometry(4.6, 0.25, 4.6), sb.darkIron);
  hoistRim.position.y = -0.18;
  hoistGroup.add(hoistDeck, hoistRim);
  root.add(hoistGroup);
  addHoistRig(decorGroup, sb, { x: -10.0, z: 12.2, platformY: 3.4, ceilingY: 42.4, width: 4.4 });
  const hoistCol = collisionWorld.addBox({
    minX: -12.2, maxX: -7.8, minY: 2.98, maxY: 3.42, minZ: 10.0, maxZ: 14.4,
    climbable: true, surfaceMaterial: 'wood', mesh: hoistDeck,
  });

  // Tier 2 — Upper Sail Loft Rafters & Skyway Approach (y = 28.0..29.0) with guardrails
  addBox(-14.0, 28.0, 0, 9.6, 0.72, 30.0, 'cedarWood', true);
  addBox(14.0, 28.8, 0, 10.4, 0.72, 22.0, 'cedarWood', true);
  addBox(0, 28.0, -13.8, 22.0, 0.72, 9.2, 'cedarWood', true);
  addBox(0, 28.0, 13.8, 22.0, 0.72, 9.2, 'cedarWood', true);
  addGuardRail(decorGroup, sb, { x: 0, y: 28.36, z: -9.5, length: 16.5, axis: 'x', matKey: 'cedarWood' });
  addGuardRail(decorGroup, sb, { x: 0, y: 28.36, z: 9.5, length: 16.5, axis: 'x', matKey: 'cedarWood' });
  // Overhead soaring rafters giving grapple swing anchors
  addBox(0, 34.5, -5.8, 36.0, 0.7, 0.9, 'oakWood', true);
  addBox(0, 34.5, 5.8, 36.0, 0.7, 0.9, 'oakWood', true);

  // Exterior wind-vane sails glimpsed through upper West wall framing
  const westFrame = markNoOcclude(new Mesh(new TorusGeometry(6.8, 0.45, 8, 22), sb.darkIron));
  westFrame.rotation.y = Math.PI * 0.5;
  westFrame.position.set(-19.1, 26.5, 0);
  decorGroup.add(westFrame);

  // =========================================================================
  // 4. SIGNATURE ZONE MECHANIC — 3 LIVE UPDRAFT WIND COLUMNS
  // =========================================================================
  const draftHopper = createWindDraftColumn({
    x: -10.0, z: 4.5, radius: 3.6, minY: 0.2, maxY: 16.5, liftAccel: 30, driftX: 0, driftZ: 0,
  });
  const draftCentral = createWindDraftColumn({
    x: 0.0, z: 9.0, radius: 4.2, minY: 12.0, maxY: 32.5, liftAccel: 32, driftX: 0, driftZ: 0, color: 0xffe8c2,
  });
  const draftSkyway = createWindDraftColumn({
    x: 9.2, z: -7.5, radius: 3.8, minY: 22.0, maxY: 36.0, liftAccel: 30, driftX: 2.0, driftZ: 0, color: 0xffd7a8,
  });
  const windDrafts = [draftHopper, draftCentral, draftSkyway];
  for (const d of windDrafts) {
    root.add(d.group);
  }

  // =========================================================================
  // 5. PUZZLES: 3 MILL BRAKES, 3 MANDATORY MEMORIES, SHUTTER & 10 SPOOLS
  // =========================================================================
  let brakeHopper = null;
  let brakeCrown = null;
  let brakeLoft = null;
  let skywayShutter = null;
  let _hoistT = 0;
  const _triggeredMemories = new Set();
  const _pendingEvents = [];

  function triggerMemory(wingId, index, title) {
    if (_triggeredMemories.has(wingId)) return;
    _triggeredMemories.add(wingId);
    _pendingEvents.push({
      type: 'story_memory',
      wingId,
      index,
      title,
      line: ZONE3_MEMORY_LINES[index] || '',
      unlockedCount: _triggeredMemories.size,
      totalMemories: ZONE3_MEMORY_LINES.length,
    });
  }

  if (puzzleSystem) {
    brakeHopper = puzzleSystem.addPullLever({
      x: -11.0, y: 5.5, z: -5.4,
      facing: new Vector3(0, 0, 1),
      oneShot: true,
      onActivate: () => triggerMemory('hopper', 0, 'THE MILLSTONE HOPPER'),
    });
    markNoOcclude(brakeHopper.group);

    brakeCrown = puzzleSystem.addPullLever({
      x: 0.0, y: 15.1, z: -18.5,
      facing: new Vector3(0, 0, 1),
      oneShot: true,
      onActivate: () => triggerMemory('crown', 1, 'THE CROWN GEAR GALLERY'),
    });
    markNoOcclude(brakeCrown.group);

    brakeLoft = puzzleSystem.addPullLever({
      x: -12.6, y: 29.1, z: 0.0,
      facing: new Vector3(1, 0, 0),
      oneShot: true,
      onActivate: () => triggerMemory('loft', 2, 'THE SAIL LOFT'),
    });
    markNoOcclude(brakeLoft.group);

    // Physical storytelling evidence seated directly beside each Zone III memory lever
    const millOilCan = buildOilCan(sb, { tipped: true, withPuddle: true });
    millOilCan.position.set(-12.2, 6.28, -4.4);
    millOilCan.rotation.y = 0.7;
    const hopperHalo = buildStoryClueHalo(1.2);
    hopperHalo.position.set(-12.2, 6.3, -4.4);
    decorGroup.add(millOilCan, hopperHalo);

    // Signature visual clue: oversized antique brass wrench visibly jammed into the brake gear wheel!
    const jammedWrench = buildJammedWrenchBrakeProp(sb);
    jammedWrench.position.set(2.4, 14.36, -15.6);
    jammedWrench.rotation.y = -0.25;
    const crownHalo = buildStoryClueHalo(2.0);
    crownHalo.position.set(2.4, 14.38, -15.6);
    decorGroup.add(jammedWrench, crownHalo);

    // Miniature 11:59 noon dial plaque on stand overlooking the Skyway Shutter east toward the tower
    const loftDial = buildNoonDialPlaque(sb, { onStand: true });
    loftDial.position.set(-11.4, 28.36, -2.2);
    loftDial.rotation.y = Math.PI * 0.5;
    const loftHalo = buildStoryClueHalo(1.1);
    loftHalo.position.set(-11.4, 28.38, -2.2);
    decorGroup.add(loftDial, loftHalo);

    skywayShutter = puzzleSystem.addMovingGate({
      x: 19.6, y: 33.7, z: 0,
      w: 0.8, h: 9.4, d: 8.8,
      openMode: 'slide',
      openOffsetY: 9.6,
      openDuration: 1.2,
      requiredTriggers: [brakeHopper, brakeCrown, brakeLoft],
      material: sb.oakWood,
    });
    markNoOcclude(skywayShutter.mesh);
    // Horizontal iron cross-straps on the heavy timber shutter
    for (const sy of [-2.8, 0, 2.8]) {
      const strap = new Mesh(new BoxGeometry(0.95, 0.35, 8.6), sb.darkIron);
      strap.position.y = sy;
      skywayShutter.mesh.add(strap);
    }

    // 10 Hidden Golden Silk Spools across every level of the Windmill
    const MILL_SPOOLS = [
      { id: 'z3_spool_millstone', x: 3.4, y: 3.4, z: 3.4 },
      { id: 'z3_spool_hopper_rim', x: -11.0, y: 5.5, z: -11.8 },
      { id: 'z3_spool_sacks', x: 11.4, y: 3.1, z: -11.2 },
      { id: 'z3_spool_chute', x: -11.0, y: 7.4, z: 3.2 },
      { id: 'z3_spool_gallery_w', x: -15.6, y: 15.2, z: -10.0 },
      { id: 'z3_spool_gallery_e', x: 15.2, y: 15.2, z: 10.2 },
      { id: 'z3_spool_gallery_s', x: 5.2, y: 15.2, z: 15.6 },
      { id: 'z3_spool_loft_n', x: 0.0, y: 29.2, z: -15.4 },
      { id: 'z3_spool_rafter_mid', x: 0.0, y: 35.8, z: -5.8 },
      { id: 'z3_spool_skyway_ledge', x: 16.5, y: 30.1, z: 8.8 },
    ];
    for (const s of MILL_SPOOLS) {
      puzzleSystem.addCollectible({ ...s, style: 'spool' });
    }
  }

  // =========================================================================
  // 6. DISTANT CLOCK TOWER SILHOUETTE BEYOND THE SKYWAY SHUTTER
  // =========================================================================
  const vista = markNoOcclude(new Group());
  decorGroup.add(vista);
  vista.add(
    createCurvedHorizonVista(wcTex.valleyVista, {
      radius: 190,
      height: 158,
      arcStart: -Math.PI * 0.25,
      arcLength: Math.PI * 1.5,
      centerX: 16,
      centerY: 28,
      centerZ: 0,
      horizonTint: 0xe6cbb8,
      horizonBlend: 0.24,
    }),
  );

  // Towering silhouette of the Clock Tower dead ahead through the East Skyway
  const tower = new Group();
  tower.position.set(106, 0, 0);
  const tShaft = new Mesh(new BoxGeometry(16, 62, 16), sb.weatheredStone);
  tShaft.position.y = 31;
  markNoOcclude(addInkEdges(tShaft, 34, 0.16));
  const tSpire = new Mesh(new CylinderGeometry(0.6, 12.2, 24, 4), sb.terracottaShingle);
  tSpire.rotation.y = Math.PI * 0.25;
  tSpire.position.y = 74;
  const tDial = new Mesh(new CylinderGeometry(5.2, 5.2, 0.5, 24), sb.parchment);
  tDial.rotation.z = Math.PI * 0.5;
  tDial.position.set(-8.1, 48, 0);
  tower.add(tShaft, tSpire, tDial);
  vista.add(tower);

  // Subtle floor arrow / warm lantern pool pointing toward the first updraft column
  const welcomeGlow = markNoOcclude(
    new Mesh(new PlaneGeometry(7.2, 7.2), new MeshStandardMaterial({ color: 0xffd584, emissive: 0xffb84d, emissiveIntensity: 0.25, transparent: true, opacity: 0.28 })),
  );
  welcomeGlow.rotation.x = -Math.PI * 0.5;
  welcomeGlow.position.set(-10.0, 0.03, 4.5);
  decorGroup.add(welcomeGlow);

  batchStaticGeometry({
    root,
    decorGroup,
    cameraOccluders: collisionWorld.cameraOccluders,
    excludedObjects: [
      crownGear,
      sailGear,
      hoistGroup,
      skywayShutter?.mesh,
      brakeHopper?.group,
      brakeCrown?.group,
      brakeLoft?.group,
      ...windDrafts.map((d) => d.group),
    ],
  });

  const spawnPoint = new Vector3(-6.2, 0.45, 13.5);
  const spawnNormal = new Vector3(0, 1, 0);
  const spawnForward = new Vector3(0, 0, -1);
  let _milestones = createZone3MilestoneState();

  function getActiveBrakes() {
    let n = 0;
    if (brakeHopper && brakeHopper.active) n += 1;
    if (brakeCrown && brakeCrown.active) n += 1;
    if (brakeLoft && brakeLoft.active) n += 1;
    return n;
  }

  return {
    root,
    decorGroup,
    walkables,
    seatedProps,
    windDrafts,
    spawnPoint,
    spawnNormal,
    spawnForward,
    zoneId: 'zone3_windmill',
    memoryLines: ZONE3_MEMORY_LINES,
    getObjectiveProgress() {
      return { seated: getActiveBrakes(), required: 3 };
    },
    getScaleProgress() {
      return this.getObjectiveProgress();
    },
    resetProgress() {
      _milestones = createZone3MilestoneState();
      _hoistT = 0;
      _pendingEvents.length = 0;
      _triggeredMemories.clear();
      hoistGroup.position.y = 3.2;
      hoistCol.minY = 2.98;
      hoistCol.maxY = 3.42;
    },
    applyEnvironmentForces(spider, dt) {
      applyWindDraftForces(spider, windDrafts, dt);
    },
    checkBoundary(spider, grappleSystem) {
      return enforceZone3Enclosure({
        spider,
        grappleSystem,
        shutterOpenT: skywayShutter ? skywayShutter.openT : 0,
      });
    },
    evaluateProgress(spiderPos) {
      const shutterOpenT = skywayShutter ? skywayShutter.openT : 0;
      const evaluated = evaluateZone3Milestones({
        activeBrakes: getActiveBrakes(),
        requiredBrakes: 3,
        shutterOpenT,
        state: _milestones,
      });
      _milestones = evaluated.state;
      const events = [..._pendingEvents, ...evaluated.events];
      _pendingEvents.length = 0;

      if (!_milestones.completed && isZone3VictoryReached({ spiderPos, shutterOpenT })) {
        _milestones = { ..._milestones, completed: true };
        events.push('zone_complete');
      }
      return events;
    },
    updateTitleCamera(t, followCam) {
      if (!followCam) return;
      followCam.currentPos.set(-10 + Math.sin(t * 0.14) * 3, 18.0 + Math.cos(t * 0.11) * 1.4, 15.0);
      followCam.currentLookAt.set(2, 16.5, -2);
      followCam.currentUp.set(0, 1, 0);
      followCam._applyCameraTransform(followCam.currentPos, followCam.currentLookAt, followCam.currentUp);
    },
    update(dt) {
      const stepDt = Math.min(dt, 0.05);
      updateWatercolorTime(stepDt);
      millMotes.update(stepDt);
      builder.stepMovingParts(stepDt);
      for (let i = 0; i < windDrafts.length; i++) {
        windDrafts[i].update(stepDt);
      }

      // Brake I smoothly lifts the grain-sack hoist platform to Tier 1 gallery height
      if (brakeHopper && brakeHopper.active && _hoistT < 1) {
        _hoistT = Math.min(1, _hoistT + stepDt * 0.8);
        const eased = _hoistT * _hoistT * (3 - 2 * _hoistT);
        const y = 3.2 + eased * 10.6;
        hoistGroup.position.y = y;
        hoistCol.minY = y - 0.22;
        hoistCol.maxY = y + 0.22;
      }
    },
    setDustDensity(density) {
      if (millMotes.points && millMotes.points.material) {
        millMotes.points.material.opacity = 0.68 * Math.max(0.2, Math.min(1, density));
      }
    },
  };
}
