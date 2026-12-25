import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { CLOCK_GEAR_SPEED } from '../config/constants.js';
import { batchStaticGeometry } from '../render/staticBatcher.js';
import {
  applyStorybookAtmosphere,
  createFloatingMotes,
  createVolumetricBeamMaterial,
  getStorybookMaterials,
  updateWatercolorTime,
} from '../render/watercolorToolkit.js';
import { applyWindDraftForces, createWindDraftColumn, createZoneBuilder } from './zoneKit.js';
import {
  buildBellRopeCoil,
  buildBrassSpectacles,
  buildClockToothMallet,
  buildStoryClueHalo,
  buildTeaFlask,
} from './storyProps.js';
import {
  addGuardRail,
  addHumanDoorway,
  addKneeBrace,
  addSupportPost,
  addTimberLadder,
  addTimberStaircase,
} from './humanArchitecture.js';
import {
  ZONE4_MEMORY_LINES,
  createZone4MilestoneState,
  enforceZone4Enclosure,
  evaluateZone4Milestones,
  isZone4VictoryReached,
} from './zone4Logic.js';

function createTowerDialTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 250);
    grad.addColorStop(0, '#fffaf0');
    grad.addColorStop(0.75, '#f2e0ba');
    grad.addColorStop(1, '#c9a46b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#3d2c1e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 256, 232, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(256, 256, 175, 0, Math.PI * 2);
    ctx.stroke();

    const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.fillStyle = '#2d2016';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      ctx.fillText(numerals[i], 256 + Math.cos(a) * 204, 256 + Math.sin(a) * 204);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function buildGreatBronzeBell(sb) {
  const g = new Group();
  g.name = 'GreatClockTowerBell';
  const bronzeMat = sb.agedBrass.clone();
  bronzeMat.color.setHex(0xc89548);
  bronzeMat.roughness = 0.34;
  bronzeMat.metalness = 0.62;

  const pts = [
    new Vector2(0, 0.2),
    new Vector2(1.05, 0.15),
    new Vector2(1.3, -0.45),
    new Vector2(1.55, -1.9),
    new Vector2(2.05, -3.55),
    new Vector2(2.68, -4.55),
    new Vector2(2.85, -4.85),
    new Vector2(2.58, -4.92),
    new Vector2(2.0, -3.7),
    new Vector2(1.2, -0.65),
    new Vector2(0, -0.55),
  ];
  const shell = new Mesh(new LatheGeometry(pts, 28), bronzeMat);
  const yoke = new Mesh(new BoxGeometry(5.6, 0.72, 1.15), sb.oakWood);
  yoke.position.y = 0.45;
  const clapper = new Mesh(new SphereGeometry(0.46, 14, 12), sb.darkIron);
  clapper.position.y = -4.65;
  const clapperRod = new Mesh(new CylinderGeometry(0.08, 0.08, 4.1, 8), sb.darkIron);
  clapperRod.position.y = -2.6;
  const rimBand = new Mesh(new TorusGeometry(2.7, 0.09, 8, 28), sb.agedBrass);
  rimBand.rotation.x = Math.PI * 0.5;
  rimBand.position.y = -4.52;
  g.add(shell, yoke, clapper, clapperRod, rimBand);
  return g;
}

export function buildZone4ClockTower(scene, collisionWorld, puzzleSystem = null, renderer = null) {
  const root = new Group();
  root.name = 'Zone4ClockTowerFinale';
  scene.add(root);

  const decorGroup = new Group();
  decorGroup.name = 'Zone4Decor';
  root.add(decorGroup);

  applyStorybookAtmosphere(scene, renderer, 'dusk');
  const sb = getStorybookMaterials();
  const builder = createZoneBuilder({ root, decorGroup, collisionWorld, sb });
  const { addBox, addCyl, addWalkableGear, markNoOcclude, walkables, seatedProps, rotatingPivots } = builder;

  const towerMotes = createFloatingMotes(
    { minX: -18, maxX: 18, minY: 1, maxY: 46, minZ: -18, maxZ: 18 },
    190,
  );
  markNoOcclude(towerMotes.points);
  decorGroup.add(towerMotes.points);

  collisionWorld.shaftBounds = {
    minX: -19.4,
    maxX: 19.4,
    minZ: -19.4,
    maxZ: 19.4,
    abyssY: -8.0,
  };

  // =========================================================================
  // 1. AIRTIGHT STONE BELFRY SHAFT, VAULT FLOOR & SPIRE CEILING
  // =========================================================================
  addBox(0, -0.6, 0, 41.0, 1.2, 41.0, 'weatheredStone', true, { noEdgeWrap: true }, false);
  addBox(0, 24.0, -20.0, 41.2, 49.5, 1.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(0, 24.0, 20.0, 41.2, 49.5, 1.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(-20.0, 24.0, 0, 1.2, 49.5, 41.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(20.0, 24.0, 0, 1.2, 49.5, 41.2, 'weatheredStone', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  addBox(0, 48.4, 0, 42.0, 1.4, 42.0, 'cedarWood', true, { noCameraOcclude: true, noEdgeWrap: true }, false);

  for (const [bx, bz] of [[-19.0, -19.0], [19.0, -19.0], [-19.0, 19.0], [19.0, 19.0]]) {
    addBox(bx, 24.0, bz, 1.6, 48.5, 1.6, 'darkIron', true, { noCameraOcclude: true, noEdgeWrap: true }, false);
  }

  // =========================================================================
  // 2. GIANT TRANSLUCENT ROMAN-NUMERAL CLOCK DIAL (East Wall, 11:59 -> 12:00!)
  // =========================================================================
  const dialTex = createTowerDialTexture();
  const dialMat = new MeshBasicMaterial({
    map: dialTex,
    transparent: true,
    opacity: 0.92,
    side: DoubleSide,
  });
  const dialDisc = markNoOcclude(new Mesh(new CylinderGeometry(13.2, 13.2, 0.25, 36), dialMat));
  dialDisc.rotation.z = Math.PI * 0.5;
  dialDisc.position.set(19.1, 24.5, 0);
  const dialFrame = markNoOcclude(new Mesh(new TorusGeometry(13.4, 0.65, 10, 36), sb.agedBrass));
  dialFrame.rotation.y = Math.PI * 0.5;
  dialFrame.position.set(18.95, 24.5, 0);
  decorGroup.add(dialDisc, dialFrame);

  // Live giant hands starting frozen at 11:59, snapping gracefully to XII:00 on Noon Restoration!
  const hourHandPivot = markNoOcclude(new Group());
  hourHandPivot.position.set(18.6, 24.5, 0);
  const hourMesh = new Mesh(new BoxGeometry(0.32, 7.6, 0.95), sb.darkIron);
  hourMesh.position.y = 3.2;
  hourHandPivot.add(hourMesh);
  hourHandPivot.rotation.x = 0.08;
  root.add(hourHandPivot);

  const minuteHandPivot = markNoOcclude(new Group());
  minuteHandPivot.position.set(18.3, 24.5, 0);
  const minMesh = new Mesh(new BoxGeometry(0.28, 10.6, 0.58), sb.darkIron);
  minMesh.position.y = 4.6;
  minuteHandPivot.add(minMesh);
  minuteHandPivot.rotation.x = -0.14;
  root.add(minuteHandPivot);

  // 3 Glowing Escapement Halo Rings framing the tower heart (ignite as each Ring Lever pulls)
  const haloMats = [];
  const haloRadii = [6.2, 8.6, 11.2];
  for (let i = 0; i < 3; i++) {
    const hMat = new MeshStandardMaterial({
      color: 0x5c4f3d,
      emissive: 0xffc85a,
      emissiveIntensity: 0.05,
      roughness: 0.35,
      metalness: 0.6,
    });
    const ring = markNoOcclude(new Mesh(new TorusGeometry(haloRadii[i], 0.28, 10, 32), hMat));
    ring.rotation.y = Math.PI * 0.5;
    ring.position.set(18.2 - i * 0.22, 24.5, 0);
    root.add(ring);
    haloMats.push(hMat);
  }

  // Radiant golden sunbeam pouring through the clock face (brightens hugely on Noon Finale!)
  const dialBeamMat = createVolumetricBeamMaterial({ color: 0xffcf7e, opacity: 0.16, fresnelPower: 1.6 });
  const dialBeam = markNoOcclude(new Mesh(new CylinderGeometry(6.5, 13.0, 30, 22, 1, true), dialBeamMat));
  dialBeam.rotation.z = Math.PI * 0.5;
  dialBeam.position.set(4.5, 24.5, 0);
  decorGroup.add(dialBeam);

  // =========================================================================
  // 3. LIVING SWINGING PENDULUM, INTERLOCKING GEARS & 3 GALLERY TIERS
  // =========================================================================
  const pendulumPivot = markNoOcclude(new Group());
  pendulumPivot.name = 'GrandTowerPendulum';
  pendulumPivot.position.set(-4.0, 31.0, 0);
  const pRod = new Mesh(new CylinderGeometry(0.24, 0.28, 22.5, 10), sb.agedBrass);
  pRod.position.y = -11.25;
  const pBob = new Mesh(new CylinderGeometry(3.2, 3.2, 0.85, 24), sb.agedBrass);
  pBob.rotation.z = Math.PI * 0.5;
  pBob.position.y = -22.5;
  const pRing = new Mesh(new TorusGeometry(3.28, 0.2, 8, 24), sb.darkIron);
  pRing.rotation.y = Math.PI * 0.5;
  pRing.position.y = -22.5;
  pendulumPivot.add(pRod, pBob, pRing);
  root.add(pendulumPivot);

  // Colossal interlocking escapement gears (start barely creeping; accelerate as Rings ignite!)
  const gearA = addWalkableGear(-9.5, 12.0, -7.2, 6.2, 10, CLOCK_GEAR_SPEED * 0.35, { axis: 'z', matKey: 'agedBrass', thickness: 0.9 });
  const gearB = addWalkableGear(1.8, 17.5, -9.8, 5.2, 8, -CLOCK_GEAR_SPEED * 0.45, { axis: 'z', matKey: 'darkIron', rimMatKey: 'agedBrass', thickness: 0.9 });
  const gearC = addWalkableGear(8.5, 25.5, 9.5, 5.6, 10, CLOCK_GEAR_SPEED * 0.4, { axis: 'y', matKey: 'agedBrass', thickness: 0.9 });
  for (const rp of rotatingPivots) {
    rp.speedMult = 0.2;
  }

  // Grand iron-bound oak entrance doorway on West wall (arrival from the Windmill Skyway, clear of low catwalk!)
  addHumanDoorway(decorGroup, sb, { x: -19.3, y: 0, z: 8.6, width: 5.8, height: 9.8, facing: 'x' });

  // Tier 0 — Pendulum Vault perimeter ledges supported by stone/timber piers + walkable staircase!
  addBox(0, 4.2, -16.2, 34.0, 0.65, 6.8, 'weatheredStone', true);
  addSupportPost(decorGroup, sb, { x: -13.0, z: -13.2, yBot: 0, yTop: 4.0, size: 0.9, matKey: 'weatheredStone' });
  addSupportPost(decorGroup, sb, { x: 13.0, z: -13.2, yBot: 0, yTop: 4.0, size: 0.9, matKey: 'weatheredStone' });
  addTimberStaircase(builder, decorGroup, sb, {
    xStart: -11.5, zStart: -5.2, yBot: 0, yTop: 4.2, dir: '-z', length: 7.6, width: 3.4, steps: 6,
  });
  addBox(-15.5, 8.8, -5.0, 7.2, 0.65, 18.0, 'oakWood', true);
  addSupportPost(decorGroup, sb, { x: -12.4, z: 2.5, yBot: 0, yTop: 8.52, size: 0.85 });
  addSupportPost(decorGroup, sb, { x: -19.0, z: -5.0, yBot: 0, yTop: 8.52, size: 0.72, matKey: 'oakWood' });
  addKneeBrace(decorGroup, sb, { x1: -19.0, y1: 5.0, z1: -5.0, x2: -12.6, y2: 8.52, z2: -5.0, thick: 0.58 });

  // Tier 1 — Giant Dial Gallery (y = 18.5) with full-height timber/iron piers & guardrails
  addBox(-14.5, 18.5, 0, 9.2, 0.72, 34.0, 'oakWood', true);
  addBox(14.0, 18.5, 0, 10.0, 0.72, 34.0, 'oakWood', true);
  addBox(0, 18.5, -14.8, 22.0, 0.72, 8.8, 'oakWood', true);
  addBox(0, 18.5, 14.8, 22.0, 0.72, 8.8, 'oakWood', true);
  for (const [px, pz] of [[-10.2, -10.8], [10.2, -10.8], [-10.2, 10.8], [10.2, 10.8]]) {
    addSupportPost(decorGroup, sb, { x: px, z: pz, yBot: 0, yTop: 33.5, size: 0.92, matKey: 'darkIron' });
  }
  addGuardRail(decorGroup, sb, { x: 0, y: 18.86, z: -10.8, length: 18.0, axis: 'x', matKey: 'darkIron' });
  addGuardRail(decorGroup, sb, { x: 0, y: 18.86, z: 10.8, length: 18.0, axis: 'x', matKey: 'darkIron' });

  // Tier 2 — Belfry Ring Loft (y = 33.5) with guardrails & vertical maintenance ladders
  addBox(-14.2, 33.5, 0, 9.0, 0.72, 30.0, 'cedarWood', true);
  addBox(14.2, 33.5, 0, 9.0, 0.72, 30.0, 'cedarWood', true);
  addBox(0, 33.5, -14.2, 22.0, 0.72, 9.0, 'cedarWood', true);
  addBox(0, 33.5, 14.2, 22.0, 0.72, 9.0, 'cedarWood', true);
  addGuardRail(decorGroup, sb, { x: 0, y: 33.86, z: -10.1, length: 16.5, axis: 'x', matKey: 'darkIron' });
  addGuardRail(decorGroup, sb, { x: 0, y: 33.86, z: 10.1, length: 16.5, axis: 'x', matKey: 'darkIron' });

  // Human maintenance ladders linking every floor from Vault -> Catwalk -> Dial Gallery -> Belfry Loft!
  addTimberLadder(decorGroup, sb, { x: -12.6, z: -11.4, yBot: 4.53, yTop: 9.15, facing: 'z', width: 2.0, rungMatKey: 'agedBrass' });
  addTimberLadder(decorGroup, sb, { x: -12.6, z: 1.5, yBot: 9.15, yTop: 18.86, facing: 'z', width: 2.2, rungMatKey: 'agedBrass' });
  addTimberLadder(decorGroup, sb, { x: 11.4, z: 11.2, yBot: 18.86, yTop: 33.86, facing: 'z', width: 2.2, rungMatKey: 'agedBrass' });

  // Central Sunlit Great Bell Crown Platform (y = 36.2) with 4 approach bridges + diagonal iron trusses!
  addCyl(0, 35.8, 0, 5.8, 6.2, 0.9, 'agedBrass', true, 24);
  addBox(0, 34.9, -8.5, 3.6, 0.55, 7.5, 'oakWood', true);
  addBox(0, 34.9, 8.5, 3.6, 0.55, 7.5, 'oakWood', true);
  addBox(-8.5, 34.9, 0, 7.5, 0.55, 3.6, 'oakWood', true);
  addBox(8.5, 34.9, 0, 7.5, 0.55, 3.6, 'oakWood', true);
  // 4 sweeping structural trusses anchoring the central bell crown directly to the outer piers
  for (const [tx, tz] of [[-10.2, -10.2], [10.2, -10.2], [-10.2, 10.2], [10.2, 10.2]]) {
    addKneeBrace(decorGroup, sb, { x1: tx, y1: 27.5, z1: tz, x2: tx * 0.42, y2: 35.5, z2: tz * 0.42, thick: 0.62, matKey: 'darkIron' });
  }
  addTimberLadder(decorGroup, sb, { x: 0, z: 12.1, yBot: 33.86, yTop: 35.2, facing: 'z', width: 2.2, rungMatKey: 'agedBrass' });

  // The Great Bronze Bell hung high overhead on timber beams above the central platform
  const bellPivot = markNoOcclude(buildGreatBronzeBell(sb));
  bellPivot.position.set(0, 44.5, 0);
  root.add(bellPivot);
  addBox(0, 45.2, 0, 38.0, 1.1, 1.4, 'oakWood', true);

  // 2 Gentle Golden Chime Updrafts guiding vertical ascent smoothly
  const draftVault = createWindDraftColumn({
    x: -10.0, z: 10.0, radius: 3.8, minY: 0.2, maxY: 20.5, liftAccel: 30, color: 0xffe1a8,
  });
  const draftBelfry = createWindDraftColumn({
    x: 11.2, z: -11.0, radius: 4.0, minY: 17.5, maxY: 36.0, liftAccel: 32, color: 0xffe8b8,
  });
  const windDrafts = [draftVault, draftBelfry];
  for (const d of windDrafts) root.add(d.group);

  // Warm golden beacon halo beneath the Great Bell Crown once unlocked
  const bellBeaconMat = new MeshBasicMaterial({ color: 0xffe494, transparent: true, opacity: 0.08, side: DoubleSide });
  const bellBeacon = markNoOcclude(new Mesh(new PlaneGeometry(9.6, 9.6), bellBeaconMat));
  bellBeacon.rotation.x = -Math.PI * 0.5;
  bellBeacon.position.set(0, 36.3, 0);
  decorGroup.add(bellBeacon);

  // =========================================================================
  // 4. PUZZLES: 3 ESCAPEMENT RINGS, GREAT BELL NOON LEVER & 10 SPOOLS
  // =========================================================================
  let ringLever1 = null;
  let ringLever2 = null;
  let ringLever3 = null;
  let bellLever = null;
  let _milestones = createZone4MilestoneState();
  let _finaleElapsed = 0;
  let _noonVisualApplied = false;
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
      line: ZONE4_MEMORY_LINES[index] || '',
      unlockedCount: _triggeredMemories.size,
      totalMemories: ZONE4_MEMORY_LINES.length,
    });
  }

  if (puzzleSystem) {
    ringLever1 = puzzleSystem.addPullLever({
      x: 12.0, y: 5.3, z: -15.6,
      facing: new Vector3(0, 0, 1),
      oneShot: true,
      onActivate: () => triggerMemory('ring1', 0, 'THE PENDULUM VAULT'),
    });
    markNoOcclude(ringLever1.group);

    ringLever2 = puzzleSystem.addPullLever({
      x: 15.2, y: 19.6, z: 0.0,
      facing: new Vector3(-1, 0, 0),
      oneShot: true,
      onActivate: () => triggerMemory('ring2', 1, 'THE GIANT DIAL'),
    });
    markNoOcclude(ringLever2.group);

    ringLever3 = puzzleSystem.addPullLever({
      x: -14.2, y: 34.6, z: 11.8,
      facing: new Vector3(1, 0, 0),
      oneShot: true,
      onActivate: () => triggerMemory('ring3', 2, 'THE BELFRY LOFT'),
    });
    markNoOcclude(ringLever3.group);

    // Physical storytelling evidence seated directly beside each Zone IV memory lever
    const vaultSpecs = buildBrassSpectacles(sb, { scale: 1.5, withSilk: true });
    vaultSpecs.position.set(9.8, 4.53, -15.4);
    vaultSpecs.rotation.y = -0.35;
    const teaFlaskRig = buildTeaFlask(sb);
    teaFlaskRig.group.position.set(10.9, 4.53, -15.6);
    const vaultHalo = buildStoryClueHalo(1.55);
    vaultHalo.position.set(10.4, 4.54, -15.5);
    decorGroup.add(vaultSpecs, teaFlaskRig.group, vaultHalo);
    // Keep reference for gentle steam animation inside update()
    decorGroup.userData.teaFlaskRig = teaFlaskRig;

    const dialMallet = buildClockToothMallet(sb);
    dialMallet.position.set(13.6, 18.86, 1.8);
    dialMallet.rotation.y = 0.55;
    const dialHalo = buildStoryClueHalo(1.3);
    dialHalo.position.set(13.6, 18.88, 1.8);
    decorGroup.add(dialMallet, dialHalo);

    const belfryRope = buildBellRopeCoil(sb);
    belfryRope.position.set(-12.6, 33.86, 10.6);
    belfryRope.rotation.y = 0.45;
    const belfryHalo = buildStoryClueHalo(1.4, 0xd8f4ff);
    belfryHalo.position.set(-12.6, 33.88, 10.6);
    decorGroup.add(belfryRope, belfryHalo);

    // Central Great Bell Clapper / Noon Lever — unlocked ONLY once all 3 Escapement Rings ignite!
    bellLever = puzzleSystem.addPullLever({
      x: 0.0, y: 37.35, z: -2.2,
      facing: new Vector3(0, 0, 1),
      locked: true,
      unlockSources: [ringLever1, ringLever2, ringLever3],
      oneShot: true,
    });
    markNoOcclude(bellLever.group);

    // 10 Hidden Golden Silk Spools across the Frozen Clock Tower (completes 40/40 campaign!)
    const TOWER_SPOOLS = [
      { id: 'z4_spool_vault_w', x: -15.5, y: 5.5, z: -16.0 },
      { id: 'z4_spool_vault_e', x: 16.5, y: 1.4, z: 14.5 },
      { id: 'z4_spool_catwalk_l', x: -15.5, y: 10.1, z: -11.5 },
      { id: 'z4_spool_dial_n', x: 14.5, y: 19.8, z: -14.5 },
      { id: 'z4_spool_dial_s', x: 14.5, y: 19.8, z: 14.5 },
      { id: 'z4_spool_gallery_w', x: -15.2, y: 19.8, z: 0.0 },
      { id: 'z4_spool_belfry_n', x: 0.0, y: 34.8, z: -16.2 },
      { id: 'z4_spool_belfry_s', x: 0.0, y: 34.8, z: 16.2 },
      { id: 'z4_spool_belfry_e', x: 15.8, y: 34.8, z: 0.0 },
      { id: 'z4_spool_bell_crown', x: 4.2, y: 37.4, z: 0.0 },
    ];
    for (const s of TOWER_SPOOLS) {
      puzzleSystem.addCollectible({ ...s, style: 'spool' });
    }
  }

  batchStaticGeometry({
    root,
    decorGroup,
    cameraOccluders: collisionWorld.cameraOccluders,
    excludedObjects: [
      pendulumPivot,
      hourHandPivot,
      minuteHandPivot,
      bellPivot,
      gearA,
      gearB,
      gearC,
      ringLever1?.group,
      ringLever2?.group,
      ringLever3?.group,
      bellLever?.group,
      ...windDrafts.map((d) => d.group),
    ],
  });

  const spawnPoint = new Vector3(-13.5, 0.45, 13.5);
  const spawnNormal = new Vector3(0, 1, 0);
  const spawnForward = new Vector3(0.7, 0, -0.7).normalize();
  let _time = 0;

  function getActiveRings() {
    let n = 0;
    if (ringLever1 && ringLever1.active) n += 1;
    if (ringLever2 && ringLever2.active) n += 1;
    if (ringLever3 && ringLever3.active) n += 1;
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
    zoneId: 'zone4_clocktower',
    memoryLines: ZONE4_MEMORY_LINES,
    getObjectiveProgress() {
      return { seated: getActiveRings(), required: 3 };
    },
    getScaleProgress() {
      return this.getObjectiveProgress();
    },
    resetProgress() {
      _milestones = createZone4MilestoneState();
      _finaleElapsed = 0;
      _noonVisualApplied = false;
      _pendingEvents.length = 0;
      _triggeredMemories.clear();
      hourHandPivot.rotation.x = 0.08;
      minuteHandPivot.rotation.x = -0.14;
      bellPivot.rotation.z = 0;
      bellBeaconMat.opacity = 0.08;
      dialBeamMat.opacity = 0.16;
      for (const hm of haloMats) {
        hm.color.setHex(0x5c4f3d);
        hm.emissiveIntensity = 0.05;
      }
      applyStorybookAtmosphere(scene, renderer, 'dusk');
    },
    applyEnvironmentForces(spider, dt) {
      applyWindDraftForces(spider, windDrafts, dt);
    },
    checkBoundary(spider, grappleSystem) {
      return enforceZone4Enclosure({ spider, grappleSystem });
    },
    evaluateProgress() {
      const rings = getActiveRings();
      const evaluated = evaluateZone4Milestones({
        activeRings: rings,
        requiredRings: 3,
        bellLeverActive: Boolean(bellLever && bellLever.active),
        state: _milestones,
      });
      _milestones = evaluated.state;
      const events = [..._pendingEvents, ...evaluated.events];
      _pendingEvents.length = 0;

      if (_milestones.noonRestored && !_noonVisualApplied) {
        _noonVisualApplied = true;
        applyStorybookAtmosphere(scene, renderer, 'golden');
        dialBeamMat.opacity = 0.34;
        bellBeaconMat.opacity = 0.42;
      }

      if (
        !_milestones.completed &&
        isZone4VictoryReached({
          noonRestored: _milestones.noonRestored,
          finaleElapsedSec: _finaleElapsed,
        })
      ) {
        _milestones = { ..._milestones, completed: true };
        events.push('zone_complete');
      }
      return events;
    },
    updateTitleCamera(t, followCam) {
      if (!followCam) return;
      followCam.currentPos.set(-14 + Math.sin(t * 0.12) * 3, 24.0 + Math.cos(t * 0.1) * 1.4, 15.0);
      followCam.currentLookAt.set(8, 26.5, 0);
      followCam.currentUp.set(0, 1, 0);
      followCam._applyCameraTransform(followCam.currentPos, followCam.currentLookAt, followCam.currentUp);
    },
    update(dt) {
      const stepDt = Math.min(dt, 0.05);
      _time += stepDt;
      updateWatercolorTime(stepDt);
      towerMotes.update(stepDt);
      if (decorGroup.userData.teaFlaskRig) {
        decorGroup.userData.teaFlaskRig.update(_time);
      }
      for (let i = 0; i < windDrafts.length; i++) {
        windDrafts[i].update(stepDt);
      }

      const activeRings = getActiveRings();
      const gearMult = _milestones.noonRestored ? 1.15 : 0.2 + activeRings * 0.26;
      for (let i = 0; i < rotatingPivots.length; i++) {
        rotatingPivots[i].speedMult = gearMult;
      }
      builder.stepMovingParts(stepDt);

      // Update glowing Escapement Ring halos
      const ringStates = [
        Boolean(ringLever1 && ringLever1.active),
        Boolean(ringLever2 && ringLever2.active),
        Boolean(ringLever3 && ringLever3.active),
      ];
      for (let i = 0; i < haloMats.length; i++) {
        const lit = ringStates[i];
        haloMats[i].color.setHex(lit ? 0xf3d48c : 0x5c4f3d);
        haloMats[i].emissiveIntensity += ((lit ? 0.95 : 0.05) - haloMats[i].emissiveIntensity) * Math.min(1, stepDt * 6);
      }

      // Gentle swinging brass pendulum bob (accelerates smoothly into majestic full sweep!)
      const pendAmp = _milestones.noonRestored ? 0.42 : 0.1 + activeRings * 0.09;
      pendulumPivot.rotation.x = Math.sin(_time * 1.25) * pendAmp;

      // Bell crown readiness beacon
      if (_milestones.bellUnlocked && !_milestones.noonRestored) {
        bellBeaconMat.opacity = 0.22 + Math.sin(_time * 3.2) * 0.09;
      }

      // Grand Noon Finale animation: hands snap cleanly to XII:00 & Great Bell tolls!
      if (_milestones.noonRestored) {
        _finaleElapsed += stepDt;
        hourHandPivot.rotation.x += (0 - hourHandPivot.rotation.x) * Math.min(1, stepDt * 4.5);
        minuteHandPivot.rotation.x += (0 - minuteHandPivot.rotation.x) * Math.min(1, stepDt * 4.5);
        bellPivot.rotation.z = Math.sin(_finaleElapsed * 3.4) * 0.34 * Math.exp(-_finaleElapsed * 0.18);
      }
    },
    setDustDensity(density) {
      if (towerMotes.points && towerMotes.points.material) {
        towerMotes.points.material.opacity = 0.72 * Math.max(0.2, Math.min(1, density));
      }
    },
  };
}
