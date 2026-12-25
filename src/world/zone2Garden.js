import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { WINDMILL_SPEED } from '../config/constants.js';
import { batchStaticGeometry } from '../render/staticBatcher.js';
import {
  addInkEdges,
  applyStorybookAtmosphere,
  createCurvedHorizonVista,
  createFloatingMotes,
  createFloorGlowMaterial,
  getStorybookMaterials,
  getWatercolorTextures,
  updateWatercolorTime,
} from '../render/watercolorToolkit.js';
import { createZoneBuilder } from './zoneKit.js';
import {
  buildFootprintTrail,
  buildOilCan,
  buildStoryClueHalo,
  buildWaterSpillPuddle,
} from './storyProps.js';
import { addGuardRail, addKneeBrace, addSupportPost, addTimberLadder } from './humanArchitecture.js';
import {
  ZONE2_MEMORY_LINES,
  createZone2MilestoneState,
  enforceZone2Enclosure,
  evaluateZone2Milestones,
  isZone2VictoryReached,
} from './zone2Logic.js';

function buildCopperWateringCan(sb) {
  const g = new Group();
  g.name = 'GardenWateringCan';
  const copperMat = sb.agedBrass.clone();
  copperMat.color = new Color(0xc87a4a);

  const pts = [
    new Vector2(0, 0),
    new Vector2(1.45, 0),
    new Vector2(1.52, 0.25),
    new Vector2(1.38, 2.35),
    new Vector2(1.18, 2.75),
    new Vector2(1.22, 2.9),
    new Vector2(0.92, 2.9),
    new Vector2(0.92, 2.45),
    new Vector2(0, 2.45),
  ];
  const body = new Mesh(new LatheGeometry(pts, 20), copperMat);
  const handleCurve = new CatmullRomCurve3([
    new Vector3(-1.35, 0.65, 0),
    new Vector3(-2.35, 1.35, 0),
    new Vector3(-2.1, 2.9, 0),
    new Vector3(-0.85, 3.25, 0),
    new Vector3(0.7, 2.85, 0),
  ]);
  const handle = new Mesh(new TubeGeometry(handleCurve, 22, 0.14, 8, false), sb.agedBrass);

  const spoutCurve = new CatmullRomCurve3([
    new Vector3(1.22, 0.55, 0),
    new Vector3(2.25, 1.55, 0),
    new Vector3(3.15, 2.85, 0),
  ]);
  const spout = new Mesh(new TubeGeometry(spoutCurve, 14, 0.24, 10, false), copperMat);
  const rose = new Mesh(new CylinderGeometry(0.62, 0.34, 0.42, 14), sb.agedBrass);
  rose.position.set(3.32, 3.04, 0);
  rose.rotation.z = -0.78;
  g.add(body, handle, spout, rose);
  return g;
}

function buildGardenLantern(sb) {
  const g = new Group();
  g.name = 'PergolaGardenLantern';
  const glassMat = new MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: 0xffb84d,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });
  const cap = new Mesh(new CylinderGeometry(0.18, 0.95, 0.55, 6), sb.darkIron);
  cap.position.y = 1.45;
  const ring = new Mesh(new TorusGeometry(0.22, 0.045, 8, 14), sb.agedBrass);
  ring.position.y = 1.82;
  const core = new Mesh(new CylinderGeometry(0.56, 0.48, 1.15, 6), glassMat);
  core.position.y = 0.65;
  const base = new Mesh(new CylinderGeometry(0.68, 0.52, 0.24, 6), sb.darkIron);
  base.position.y = 0;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const strut = new Mesh(new CylinderGeometry(0.035, 0.035, 1.24, 6), sb.darkIron);
    strut.position.set(Math.cos(a) * 0.58, 0.65, Math.sin(a) * 0.58);
    g.add(strut);
  }
  g.add(cap, ring, core, base);
  return g;
}

function buildBlossomCluster(sb, colorHex, scale = 1) {
  const g = new Group();
  const petalMat = new MeshStandardMaterial({
    color: colorHex,
    roughness: 0.68,
    metalness: 0.02,
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = new Mesh(new SphereGeometry(0.28 * scale, 8, 6), petalMat);
    p.scale.set(1.2, 0.55, 1.0);
    p.position.set(Math.cos(a) * 0.34 * scale, 0.1 * scale, Math.sin(a) * 0.34 * scale);
    g.add(p);
  }
  const core = new Mesh(new SphereGeometry(0.18 * scale, 8, 6), sb.agedBrass);
  core.position.y = 0.16 * scale;
  g.add(core);
  return g;
}

export function buildZone2Garden(scene, collisionWorld, puzzleSystem = null, renderer = null) {
  const root = new Group();
  root.name = 'Zone2GardenTrellis';
  scene.add(root);

  const decorGroup = new Group();
  decorGroup.name = 'Zone2Decor';
  root.add(decorGroup);

  applyStorybookAtmosphere(scene, renderer, 'golden');
  const sb = getStorybookMaterials();
  const wcTex = getWatercolorTextures();
  const builder = createZoneBuilder({ root, decorGroup, collisionWorld, sb });
  const { addBox, addCyl, addInvisibleBox, seatProp, placeSculptedProp, markNoOcclude, walkables, seatedProps } = builder;

  // Floating golden garden pollen motes
  const pollenMotes = createFloatingMotes(
    { minX: -24, maxX: 28, minY: 1.0, maxY: 24, minZ: -15, maxZ: 15 },
    150,
  );
  markNoOcclude(pollenMotes.points);
  decorGroup.add(pollenMotes.points);

  // Tighten spatial bounds cleanly to the enclosed garden courtyard
  collisionWorld.shaftBounds = {
    minX: -24.6,
    maxX: 30.8,
    minZ: -16.4,
    maxZ: 16.4,
    abyssY: -8.0,
  };

  // =========================================================================
  // 1. COURTYARD FLOOR, COTTAGE FAÇADE & STONE ENCLOSURE WALLS
  // =========================================================================
  addBox(0, -0.6, 0, 52.0, 1.2, 34.4, 'weatheredStone', true, { noEdgeWrap: true }, false);
  // Warm sunlit mossy courtyard lawn carpet pad
  const lawnPatch = markNoOcclude(
    new Mesh(
      new PlaneGeometry(48.0, 31.2),
      new MeshStandardMaterial({ color: 0x62804a, roughness: 0.96, metalness: 0.0 }),
    ),
  );
  lawnPatch.rotation.x = -Math.PI * 0.5;
  lawnPatch.position.set(0, 0.015, 0);
  decorGroup.add(lawnPatch);

  // Winding stone garden path leading from cottage window -> birdbath -> East Millpath gate
  const pathCoords = [
    [-19, 0], [-14.5, 1.2], [-9.8, 0.4], [-5.2, -0.6],
    [6.5, -0.4], [11.8, 0.6], [17.2, 0.2], [22.2, 0],
  ];
  for (const [px, pz] of pathCoords) {
    addCyl(px, 0.09, pz, 1.9, 2.05, 0.18, 'weatheredStone', true, 10, true);
  }
  // Sunlit Millpath stepping stone just outside the East Garden Gate (victory landing pad)
  addBox(28.0, -0.3, 0, 7.6, 0.6, 9.6, 'weatheredStone', true, { noEdgeWrap: true }, false);

  // West Cottage Wall (stucco façade + closed window frame Spider just exited)
  addBox(-25.4, 13.8, 0, 1.4, 28.0, 35.0, 'paintedPlaster', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(-24.4, 2.4, 0, 0.65, 4.8, 7.6, 'oakWood', true, { noEdgeWrap: true });
  addBox(-24.25, 0.5, 0, 1.2, 1.0, 8.2, 'cedarWood', true); // Sill perch behind spawn
  addBox(-24.2, 5.1, 0, 0.85, 0.7, 8.4, 'oakWood', true);

  // North & South Mossy Stone Garden Walls (sealed solid with coping stones)
  addBox(0, 13.8, -17.0, 52.0, 28.0, 1.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(0, 13.8, 17.0, 52.0, 28.0, 1.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(0, 10.6, -16.1, 49.0, 0.65, 1.6, 'weatheredStone', true); // Climbable North ledge cap
  addBox(0, 10.6, 16.1, 49.0, 0.65, 1.6, 'weatheredStone', true);  // Climbable South ledge cap

  // East Garden Wall with open archway cutout for the Millpath Garden Gate (z: -4.2..+4.2, y: 0..8.6)
  addBox(25.6, 13.8, -10.9, 1.4, 28.0, 13.4, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(25.6, 13.8, 10.9, 1.4, 28.0, 13.4, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(25.6, 18.2, 0, 1.4, 19.2, 9.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  // Decorative carved stone gateposts
  addBox(24.9, 4.7, -4.4, 1.4, 9.4, 1.4, 'weatheredStone', true, { noEdgeWrap: true });
  addBox(24.9, 4.7, 4.4, 1.4, 9.4, 1.4, 'weatheredStone', true, { noEdgeWrap: true });
  addBox(24.9, 9.5, 0, 1.8, 1.1, 10.4, 'oakWood', true, { noEdgeWrap: true });

  // Soft overhead canopy ceiling collider keeping players inside the courtyard envelope
  addInvisibleBox(0, 27.6, 0, 54.0, 1.2, 36.0, 'oakWood', { noCameraOcclude: true, noEdgeWrap: true });

  // =========================================================================
  // 2. CENTER COURTYARD — STONE BIRDBATH FOUNTAIN
  // =========================================================================
  seatProp(addCyl(0, 0.45, 0, 1.6, 2.0, 0.9, 'weatheredStone', true, 16), 0, 'BirdbathBase');
  seatProp(addCyl(0, 2.35, 0, 0.65, 0.95, 3.0, 'weatheredStone', true, 14), 0.85, 'BirdbathPedestal');
  seatProp(addCyl(0, 4.15, 0, 3.8, 1.4, 0.95, 'weatheredStone', true, 20), 3.75, 'BirdbathBasin');
  const birdWater = markNoOcclude(
    new Mesh(
      new CylinderGeometry(3.35, 3.35, 0.14, 22),
      new MeshStandardMaterial({ color: 0x76b8c8, roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.78 }),
    ),
  );
  birdWater.position.set(0, 4.58, 0);
  decorGroup.add(birdWater);
  const waterGlow = markNoOcclude(new Mesh(new PlaneGeometry(6.2, 6.2), createFloorGlowMaterial({ color: 0xaee8f4, opacity: 0.24 })));
  waterGlow.rotation.x = -Math.PI * 0.5;
  waterGlow.position.set(0, 4.66, 0);
  decorGroup.add(waterGlow);

  // =========================================================================
  // 3. WING 1 — COPPER WATERING CAN & FLOWERBEDS (South-West)
  // =========================================================================
  seatProp(addBox(-9.5, 0.9, 10.5, 11.2, 1.8, 5.6, 'terracottaPot', true), 0, 'SWPlanterBox');
  const swSoil = markNoOcclude(new Mesh(new BoxGeometry(10.6, 0.2, 5.0), sb.leather));
  swSoil.position.set(-9.5, 1.76, 10.5);
  decorGroup.add(swSoil);
  // Stepping terracotta flower pots climbing up to the watering can & valve
  seatProp(addCyl(-16.2, 0.75, 10.5, 1.15, 0.85, 1.5, 'terracottaPot', true, 14), 0, 'PotStepA');
  seatProp(addCyl(-13.8, 1.35, 8.0, 1.25, 0.92, 2.7, 'terracottaPot', true, 14), 0, 'PotStepB');
  placeSculptedProp(buildCopperWateringCan(sb), -9.5, 1.8, 10.5, 1.8, 'CopperWateringCan', 0, {
    exactCollision: true,
    surfaceMaterial: 'brass',
  });

  // Animated valve wheel + floating cork platform rising gently after Wing 1 latch pulls
  const wateringValve = markNoOcclude(new Mesh(new TorusGeometry(0.55, 0.09, 8, 16), sb.agedBrass));
  wateringValve.position.set(-5.2, 3.8, 10.5);
  root.add(wateringValve);
  const corkFloatGroup = markNoOcclude(new Group());
  corkFloatGroup.name = 'GardenCorkLift';
  corkFloatGroup.position.set(-5.2, 1.9, 6.2);
  const corkMesh = new Mesh(new CylinderGeometry(1.5, 1.5, 0.45, 14), sb.cedarWood);
  corkFloatGroup.add(corkMesh);
  root.add(corkFloatGroup);
  const corkCol = collisionWorld.addCylinder({
    cx: -5.2, cz: 6.2, minY: 1.675, maxY: 2.125, rBot: 1.5, rTop: 1.5,
    climbable: true, surfaceMaterial: 'wood', mesh: corkMesh,
  });

  // Blossom clusters scattered across flowerbeds
  const blossomSpots = [
    [-12.8, 1.86, 11.4, 0xf2a7b8, 1.15],
    [-11.2, 1.86, 9.4, 0xffe07a, 0.95],
    [-7.1, 1.86, 11.6, 0x9cb9f0, 1.1],
    [-5.4, 1.86, 9.6, 0xf2a7b8, 1.0],
    [13.5, 0.1, 11.2, 0x9cb9f0, 1.2],
    [15.8, 0.1, 9.5, 0xffe07a, 1.1],
    [-10.5, 0.1, -11.2, 0xf2a7b8, 1.2],
    [10.2, 0.1, -11.5, 0x9cb9f0, 1.05],
  ];
  for (const [bx, by, bz, col, sc] of blossomSpots) {
    const cluster = buildBlossomCluster(sb, col, sc);
    cluster.position.set(bx, by, bz);
    decorGroup.add(cluster);
  }

  // =========================================================================
  // 4. WING 2 — WOODEN LATTICE TRELLIS & WIND CHIME ARBOR (North Wall)
  // =========================================================================
  for (const tx of [-12, -4, 4, 12]) {
    addBox(tx, 7.6, -15.4, 0.65, 15.2, 0.72, 'cedarWood', true);
  }
  for (const ty of [3.2, 6.4, 9.6, 12.8, 15.2]) {
    addBox(0, ty, -15.2, 26.2, 0.48, 0.68, 'oakWood', true);
  }
  // North Wind Chime Arbor shelf (y = 12.8) supported by heavy timber posts, braces & orchard ladder
  addBox(0, 13.0, -13.4, 9.6, 0.52, 3.6, 'cedarWood', true);
  addSupportPost(decorGroup, sb, { x: -4.2, z: -12.1, yBot: 0, yTop: 12.8, size: 0.72, matKey: 'oakWood' });
  addSupportPost(decorGroup, sb, { x: 4.2, z: -12.1, yBot: 0, yTop: 12.8, size: 0.72, matKey: 'oakWood' });
  addKneeBrace(decorGroup, sb, { x1: -4.2, y1: 9.8, z1: -12.1, x2: -2.0, y2: 12.75, z2: -12.1 });
  addKneeBrace(decorGroup, sb, { x1: 4.2, y1: 9.8, z1: -12.1, x2: 2.0, y2: 12.75, z2: -12.1 });
  // Gardener's leaning wooden orchard ladder from courtyard up onto the North Wind Chime Arbor
  addTimberLadder(decorGroup, sb, { x: -4.6, z: -11.4, yBot: 0, yTop: 13.26, facing: 'z', width: 2.0 });

  // 5 Animated swaying brass wind chimes hanging beneath the arbor
  const chimeMeshes = [];
  for (let i = 0; i < 5; i++) {
    const cx = -3.0 + i * 1.5;
    const len = 1.65 + (i % 3) * 0.48;
    const pivot = markNoOcclude(new Group());
    pivot.position.set(cx, 12.74, -12.4);
    const cord = new Mesh(new CylinderGeometry(0.025, 0.025, 0.4, 6), sb.oakWood);
    cord.position.y = -0.2;
    const tube = new Mesh(new CylinderGeometry(0.11, 0.11, len, 10), sb.agedBrass);
    tube.position.y = -0.4 - len * 0.5;
    pivot.add(cord, tube);
    root.add(pivot);
    chimeMeshes.push({ pivot, basePhase: i * 0.9, pos: new Vector3(cx, 11.4, -12.4) });
  }

  // Ivy card clusters climbing the trellis
  const ivyCardGeo = new PlaneGeometry(1, 1);
  const ivyCards = [];
  for (const [ix, iy, iz, w, h] of [
    [-11.8, 4.6, -14.7, 3.8, 4.2], [-3.8, 8.2, -14.7, 4.1, 4.4],
    [4.4, 5.2, -14.7, 3.6, 4.0], [11.6, 11.0, -14.7, 4.2, 4.2],
    [16.2, 16.5, 6.2, 4.4, 4.0], [-14.0, 2.6, 12.8, 3.4, 3.2],
  ]) {
    const card = markNoOcclude(new Mesh(ivyCardGeo, sb.ivyCard));
    card.position.set(ix, iy, iz);
    card.scale.set(w, h, 1);
    card.raycast = () => {};
    decorGroup.add(card);
    ivyCards.push({ mesh: card, baseRz: 0, phase: ix * 0.23 + iy * 0.17 });
  }

  // =========================================================================
  // 5. WING 3 — SUNLIT PERGOLA & HANGING GARDEN LANTERN (High South-East)
  // =========================================================================
  seatProp(addCyl(14.5, 2.4, 11.0, 1.85, 1.35, 4.8, 'terracottaPot', true, 16), 0, 'LargeUrn');
  for (const [px, pz] of [[6.0, 4.2], [18.2, 4.2], [6.0, 13.8], [18.2, 13.8]]) {
    addBox(px, 9.2, pz, 0.85, 18.4, 0.85, 'cedarWood', true);
  }
  // Pergola crossbeams & overhead sun-rafters (y = 18.6)
  for (let rx = 6.0; rx <= 18.2; rx += 3.05) {
    addBox(rx, 18.6, 9.0, 0.6, 0.65, 11.2, 'oakWood', true);
  }
  addBox(12.1, 18.95, 4.2, 13.8, 0.55, 0.9, 'cedarWood', true);
  addBox(12.1, 18.95, 13.8, 13.8, 0.55, 0.9, 'cedarWood', true);
  // Corner trellis landing bridges grounded cleanly with support posts & diagonal braces
  addBox(13.5, 9.4, -5.2, 5.2, 0.5, 2.6, 'oakWood', true);
  addSupportPost(decorGroup, sb, { x: 15.6, z: -5.2, yBot: 0, yTop: 9.2, size: 0.68, matKey: 'cedarWood' });
  addKneeBrace(decorGroup, sb, { x1: 15.6, y1: 6.4, z1: -5.2, x2: 12.2, y2: 9.18, z2: -5.2 });
  addBox(14.8, 13.8, -0.5, 4.4, 0.5, 3.2, 'oakWood', true);
  addSupportPost(decorGroup, sb, { x: 16.5, z: -0.5, yBot: 0, yTop: 13.6, size: 0.68, matKey: 'cedarWood' });
  addKneeBrace(decorGroup, sb, { x1: 16.5, y1: 10.6, z1: -0.5, x2: 13.4, y2: 13.58, z2: -0.5 });
  addBox(12.1, 18.95, 9.0, 4.2, 0.45, 9.2, 'cedarWood', true);
  // Human maintenance ladder climbing from courtyard stone straight up onto the Pergola deck
  addTimberLadder(decorGroup, sb, { x: 6.0, z: 3.6, yBot: 0, yTop: 19.2, facing: 'z', width: 2.0 });
  addTimberLadder(decorGroup, sb, { x: 13.5, z: -3.6, yBot: 9.6, yTop: 14.05, facing: 'z', width: 1.8 });
  addGuardRail(decorGroup, sb, { x: 12.1, y: 19.18, z: 13.4, length: 11.4, axis: 'x', matKey: 'cedarWood' });

  // Coiled brass garden hose reel beside the SE urn for extra climbing joy
  seatProp(addCyl(11.0, 1.0, 11.6, 1.25, 1.25, 2.0, 'darkIron', true, 14), 0, 'HoseReel');
  const hoseRing = markNoOcclude(new Mesh(new TorusGeometry(1.32, 0.16, 8, 22), sb.agedBrass));
  hoseRing.position.set(11.0, 1.15, 11.6);
  hoseRing.rotation.x = Math.PI * 0.5;
  decorGroup.add(hoseRing);

  // Hanging brass garden lantern lowered on Wing 3 latch activation
  const lanternGroup = markNoOcclude(buildGardenLantern(sb));
  lanternGroup.position.set(12.1, 16.0, 9.0);
  root.add(lanternGroup);
  const lanternChain = markNoOcclude(new Mesh(new CylinderGeometry(0.035, 0.035, 2.8, 6), sb.darkIron));
  lanternChain.position.set(12.1, 17.5, 9.0);
  root.add(lanternChain);

  // =========================================================================
  // 6. PUZZLES: 3 GARDEN LATCHES, 3 MANDATORY MEMORIES, GATE & 10 SPOOLS
  // =========================================================================
  let wateringLever = null;
  let chimeLever = null;
  let lanternLever = null;
  let gardenGate = null;
  let _valveT = 0;
  let _lanternT = 0;
  let _chimeCooldown = 0;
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
      line: ZONE2_MEMORY_LINES[index] || '',
      unlockedCount: _triggeredMemories.size,
      totalMemories: ZONE2_MEMORY_LINES.length,
    });
  }

  if (puzzleSystem) {
    wateringLever = puzzleSystem.addPullLever({
      x: -5.2, y: 2.55, z: 10.1,
      facing: new Vector3(0, 0, -1),
      oneShot: true,
      onActivate: () => triggerMemory('watering', 0, 'THE COPPER WATERING CAN'),
    });
    markNoOcclude(wateringLever.group);

    chimeLever = puzzleSystem.addPullLever({
      x: 0.0, y: 14.0, z: -14.7,
      facing: new Vector3(0, 0, 1),
      oneShot: true,
      onActivate: () => triggerMemory('chimes', 1, 'THE WIND CHIME ARBOR'),
    });
    markNoOcclude(chimeLever.group);

    lanternLever = puzzleSystem.addPullLever({
      x: 12.1, y: 19.75, z: 5.0,
      facing: new Vector3(0, 0, 1),
      oneShot: true,
      onActivate: () => triggerMemory('lantern', 2, 'THE PERGOLA LANTERN'),
    });
    markNoOcclude(lanternLever.group);

    // Physical storytelling props seated right beside each Zone II memory lever
    const waterSpill = buildWaterSpillPuddle();
    waterSpill.position.set(-6.8, 1.82, 10.3);
    const wateringHalo = buildStoryClueHalo(1.3);
    wateringHalo.position.set(-6.8, 1.83, 10.3);
    decorGroup.add(waterSpill, wateringHalo);

    const chimesHalo = buildStoryClueHalo(1.5, 0xd8f0ff);
    chimesHalo.position.set(0.0, 13.28, -13.4);
    decorGroup.add(chimesHalo);

    const z2OilCan = buildOilCan(sb, { tipped: false, withPuddle: true });
    z2OilCan.position.set(10.8, 19.18, 5.6);
    z2OilCan.rotation.y = 0.4;
    const lanternHalo = buildStoryClueHalo(1.25);
    lanternHalo.position.set(10.8, 19.2, 5.6);
    decorGroup.add(z2OilCan, lanternHalo);

    // Dusty boot-prints running east across pergola & garden path toward the Millpath Gate / Windmill
    const gardenFootprints = buildFootprintTrail([
      [11.4, 19.18, 6.2, 0.1], [12.5, 19.18, 6.2, 0.0],
      [6.5, 0.02, 0.0, 0.0], [8.5, 0.02, 0.0, 0.0], [10.5, 0.02, 0.0, 0.0],
      [14.5, 0.02, 0.0, 0.0], [17.0, 0.02, 0.0, 0.0], [19.5, 0.02, 0.0, 0.0],
      [22.0, 0.02, 0.0, 0.0], [23.8, 0.02, 0.0, 0.0],
    ]);
    decorGroup.add(gardenFootprints);

    // Millpath Garden Gate — opens smoothly once all 3 garden latches are pulled!
    gardenGate = puzzleSystem.addMovingGate({
      x: 25.0, y: 4.3, z: 0,
      w: 0.65, h: 8.6, d: 8.0,
      openMode: 'slide',
      openOffsetY: 8.8,
      openDuration: 1.15,
      requiredTriggers: [wateringLever, chimeLever, lanternLever],
      material: sb.darkIron,
    });
    markNoOcclude(gardenGate.mesh);
    // Ornamental vertical wrought-iron gate bars
    for (let z = -3.2; z <= 3.2; z += 0.9) {
      const bar = new Mesh(new CylinderGeometry(0.08, 0.08, 8.2, 8), sb.agedBrass);
      bar.position.set(0, 0, z);
      gardenGate.mesh.add(bar);
    }

    // 10 Hidden Golden Silk Spools across the Garden Trellis
    const GARDEN_SPOOLS = [
      { id: 'z2_spool_sill', x: -23.6, y: 1.8, z: -3.2 },
      { id: 'z2_spool_birdbath', x: 0.0, y: 5.5, z: 0.0 },
      { id: 'z2_spool_can_spout', x: -6.2, y: 5.6, z: 10.5 },
      { id: 'z2_spool_sw_corner', x: -16.2, y: 2.3, z: 10.5 },
      { id: 'z2_spool_north_wall', x: -18.0, y: 11.7, z: -15.9 },
      { id: 'z2_spool_chime_loft', x: 3.4, y: 14.1, z: -13.4 },
      { id: 'z2_spool_south_wall', x: 2.0, y: 11.7, z: 16.0 },
      { id: 'z2_spool_hose_reel', x: 11.0, y: 2.8, z: 11.6 },
      { id: 'z2_spool_mid_plank', x: 13.5, y: 10.5, z: -5.2 },
      { id: 'z2_spool_pergola_top', x: 12.1, y: 20.1, z: 12.4 },
    ];
    for (const s of GARDEN_SPOOLS) {
      puzzleSystem.addCollectible({ ...s, style: 'spool' });
    }
  }

  // =========================================================================
  // 7. PAINTED VALLEY VISTA & DISTANT ROTATING WINDMILL (East Horizon)
  // =========================================================================
  const vista = markNoOcclude(new Group());
  vista.name = 'GardenValleyVista';
  decorGroup.add(vista);
  vista.add(
    createCurvedHorizonVista(wcTex.valleyVista, {
      radius: 185,
      height: 152,
      arcStart: -Math.PI * 0.25,
      arcLength: Math.PI * 1.5,
      centerX: 18,
      centerY: 22,
      centerZ: 0,
      horizonTint: 0xeed5b5,
      horizonBlend: 0.22,
    }),
  );

  // Distant rotating Valley Windmill beckoning straight through the East Garden Gate
  const wm = new Group();
  wm.position.set(112, 0, 0);
  const wmBody = new Mesh(new CylinderGeometry(3.2, 5.2, 24, 16), sb.paintedPlaster);
  wmBody.position.y = 12;
  markNoOcclude(addInkEdges(wmBody, 35, 0.16));
  const wmCap = new Mesh(new CylinderGeometry(0.4, 3.8, 6.2, 14), sb.terracottaShingle);
  wmCap.position.y = 27.1;
  const sailPivot = new Group();
  sailPivot.position.set(-4.0, 21.8, 0);
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.x = (i / 4) * Math.PI * 2;
    const spar = new Mesh(new BoxGeometry(0.32, 12.5, 0.4), sb.oakWood);
    spar.position.y = 6.2;
    const sail = new Mesh(new BoxGeometry(0.14, 9.6, 2.3), sb.parchment);
    sail.position.set(0.1, 7.1, 1.25);
    arm.add(spar, sail);
    sailPivot.add(arm);
  }
  wm.add(wmBody, wmCap, sailPivot);
  vista.add(wm);

  batchStaticGeometry({
    root,
    decorGroup,
    cameraOccluders: collisionWorld.cameraOccluders,
    excludedObjects: [
      wateringValve,
      corkFloatGroup,
      lanternGroup,
      lanternChain,
      sailPivot,
      gardenGate?.mesh,
      wateringLever?.group,
      chimeLever?.group,
      lanternLever?.group,
      ...chimeMeshes.map((c) => c.pivot),
      ...ivyCards.map((c) => c.mesh),
    ],
  });

  const spawnPoint = new Vector3(-20.2, 0.45, 0);
  const spawnNormal = new Vector3(0, 1, 0);
  const spawnForward = new Vector3(1, 0, 0);
  let _time = 0;
  let _milestones = createZone2MilestoneState();

  function getActiveLatchCount() {
    let n = 0;
    if (wateringLever && wateringLever.active) n += 1;
    if (chimeLever && chimeLever.active) n += 1;
    if (lanternLever && lanternLever.active) n += 1;
    return n;
  }

  return {
    root,
    decorGroup,
    walkables,
    seatedProps,
    spawnPoint,
    spawnNormal,
    spawnForward,
    zoneId: 'zone2_garden',
    memoryLines: ZONE2_MEMORY_LINES,
    getObjectiveProgress() {
      return { seated: getActiveLatchCount(), required: 3 };
    },
    getScaleProgress() {
      return this.getObjectiveProgress();
    },
    resetProgress() {
      _milestones = createZone2MilestoneState();
      _valveT = 0;
      _lanternT = 0;
      _chimeCooldown = 0;
      _pendingEvents.length = 0;
      _triggeredMemories.clear();
      corkFloatGroup.position.set(-5.2, 1.9, 6.2);
      corkCol.minY = 1.68;
      corkCol.maxY = 2.12;
      lanternGroup.position.set(12.1, 16.0, 9.0);
      lanternChain.scale.set(1, 1, 1);
      lanternChain.position.y = 17.5;
      wateringValve.rotation.z = 0;
    },
    checkBoundary(spider, grappleSystem) {
      return enforceZone2Enclosure({
        spider,
        grappleSystem,
        gateOpenT: gardenGate ? gardenGate.openT : 0,
      });
    },
    evaluateProgress(spiderPos) {
      const gateOpenT = gardenGate ? gardenGate.openT : 0;
      const evaluated = evaluateZone2Milestones({
        activeLatches: getActiveLatchCount(),
        requiredLatches: 3,
        gateOpenT,
        state: _milestones,
      });
      _milestones = evaluated.state;
      const events = [..._pendingEvents, ...evaluated.events];
      _pendingEvents.length = 0;

      // Micro-delight: brushing near the hanging wind chimes rings a soft chord
      if (spiderPos && _chimeCooldown <= 0) {
        for (let i = 0; i < chimeMeshes.length; i++) {
          if (spiderPos.distanceTo(chimeMeshes[i].pos) < 1.9) {
            _chimeCooldown = 2.4;
            events.push('wind_chime');
            break;
          }
        }
      }

      if (!_milestones.completed && isZone2VictoryReached({ spiderPos, gateOpenT })) {
        _milestones = { ..._milestones, completed: true };
        events.push('zone_complete');
      }
      return events;
    },
    updateTitleCamera(t, followCam) {
      if (!followCam) return;
      followCam.currentPos.set(-14 + Math.sin(t * 0.14) * 4, 8.5 + Math.cos(t * 0.12) * 0.8, 12.5);
      followCam.currentLookAt.set(10, 8.2, -1);
      followCam.currentUp.set(0, 1, 0);
      followCam._applyCameraTransform(followCam.currentPos, followCam.currentLookAt, followCam.currentUp);
    },
    update(dt) {
      const stepDt = Math.min(dt, 0.05);
      _time += stepDt;
      if (_chimeCooldown > 0) _chimeCooldown = Math.max(0, _chimeCooldown - stepDt);
      updateWatercolorTime(stepDt);
      pollenMotes.update(stepDt);
      sailPivot.rotation.x += WINDMILL_SPEED * stepDt;

      for (let i = 0; i < chimeMeshes.length; i++) {
        const cm = chimeMeshes[i];
        cm.pivot.rotation.z = Math.sin(_time * 1.85 + cm.basePhase) * (0.045 + (chimeLever?.active ? 0.08 : 0));
      }
      for (let i = 0; i < ivyCards.length; i++) {
        const ic = ivyCards[i];
        ic.mesh.rotation.z = ic.baseRz + Math.sin(_time * 1.3 + ic.phase) * 0.028;
      }

      // Wing 1: valve turns & floating cork lift rises smoothly toward birdbath height
      if (wateringLever && wateringLever.active && _valveT < 1) {
        _valveT = Math.min(1, _valveT + stepDt * 1.15);
        const eased = _valveT * _valveT * (3 - 2 * _valveT);
        wateringValve.rotation.z = eased * Math.PI * 2;
        const nextY = 1.9 + eased * 2.75;
        corkFloatGroup.position.y = nextY;
        corkCol.minY = nextY - 0.22;
        corkCol.maxY = nextY + 0.22;
      }

      // Wing 3: pergola lantern lowers gently on its brass chain
      if (lanternLever && lanternLever.active && _lanternT < 1) {
        _lanternT = Math.min(1, _lanternT + stepDt * 0.9);
        const eased = _lanternT * _lanternT * (3 - 2 * _lanternT);
        const nextLanternY = 16.0 - eased * 4.4;
        lanternGroup.position.y = nextLanternY;
        const chainLen = 18.6 - (nextLanternY + 1.6);
        lanternChain.scale.set(1, Math.max(0.2, chainLen / 2.8), 1);
        lanternChain.position.y = 18.6 - chainLen * 0.5;
      }
    },
    setDustDensity(density) {
      if (pollenMotes.points && pollenMotes.points.material) {
        pollenMotes.points.material.opacity = 0.68 * Math.max(0.2, Math.min(1, density));
      }
    },
  };
}
