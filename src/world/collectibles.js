import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  PointLight,
  RingGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

const MAINSPRING_DEFS = [
  {
    id: 'market_mainspring',
    district: 'Market Plaza',
    pos: new Vector3(-62, 24.4, -4),
    // Tactile oiled-iron collar around the upper Market Hall ledge
    hazards: [
      { cx: -53.8, cy: 20.4, cz: -4, sx: 0.6, sy: 1.6, sz: 24.4 },
      { cx: -62, cy: 20.4, cz: 8.2, sx: 16.4, sy: 1.6, sz: 0.6 },
    ],
    lightPos: new Vector3(-48, 22, -4),
  },
  {
    id: 'alley_mainspring',
    district: "Clockmaker's Alley",
    pos: new Vector3(49, 19.2, -6),
    // Tactile oiled-iron collars flanking the overhead brass alley pipe
    hazards: [
      { cx: 44.5, cy: 16.4, cz: -6, sx: 0.8, sy: 1.6, sz: 3.4 },
      { cx: 53.5, cy: 16.4, cz: -6, sx: 0.8, sy: 1.6, sz: 3.4 },
    ],
    lightPos: new Vector3(49, 18, -4),
  },
  {
    id: 'rooftops_mainspring',
    district: 'Lantern Rooftops',
    pos: new Vector3(0, 22.8, 62),
    // Tactile oiled-iron rim guarding the south manor roofline
    hazards: [
      { cx: 0, cy: 18.8, cz: 53.7, sx: 22.4, sy: 1.5, sz: 0.6 },
    ],
    lightPos: new Vector3(0, 22, 56),
  },
  {
    id: 'spire_mainspring',
    district: 'Grand Spire',
    pos: new Vector3(0, 33.8, -44.2),
    // Tactile oiled-iron collar below the upper belfry balcony
    hazards: [
      { cx: 0, cy: 30.8, cz: -45.2, sx: 13.4, sy: 1.5, sz: 0.7 },
    ],
    lightPos: new Vector3(0, 36, -44),
  },
];

// 24 Luminous Sparks placed along swing arcs, streetlamps, awnings, rooftops, and spire gears
const SPARK_COORDS = [
  // Town Square & Sundial
  [0, 5.8, 0],
  [-16, 9.0, 18],
  [16, 9.0, 18],
  [-16, 9.0, -16],
  [16, 9.0, -16],
  [0, 9.0, -28],
  // Market Plaza (West)
  [-29.5, 6.4, -18],
  [-29.5, 6.4, 14],
  [-38, 19.8, -18],
  [-38, 16.8, 14],
  [-48, 13.0, -4],
  [-52.5, 8.8, -4],
  // Clockmaker's Alley (East)
  [28, 9.0, 0],
  [49, 9.9, -12],
  [49, 12.6, -4],
  [49, 15.0, 4],
  [38, 21.8, -18],
  [60, 25.8, -2],
  // Lantern Rooftops (South)
  [0, 9.0, 30],
  [-18, 15.8, 46],
  [0, 16.0, 46],
  [18, 17.8, 46],
  // Grand Spire Ascent (North)
  [-9.5, 15.4, -44],
  [0, 19.8, -42.2],
];

export function buildCollectiblesSystem({
  scene,
  palette,
  collisionWorld,
  settingsStore,
  audio,
  particles,
  onProgressChange,
  onMainspringRestored,
  onAllClocksRestored,
}) {
  const root = new Group();
  root.name = 'TownCollectibles';
  scene.add(root);

  const progress = settingsStore ? settingsStore.getProgress() : {};
  const savedMainsprings = new Set(progress.mainspringsCollected || []);
  const savedSparks = new Set(progress.sparksCollected || []);

  // 1. Build 4 Mainsprings + Oiled-Iron Puzzle Hazards + District Restoration Lights
  const mainsprings = [];
  const coilGeo = new TorusGeometry(0.55, 0.12, 8, 22);
  const innerCoilGeo = new TorusGeometry(0.32, 0.075, 8, 18);
  const coreGeo = new OctahedronGeometry(0.24, 0);
  const haloGeo = new RingGeometry(0.75, 0.9, 24);

  for (const def of MAINSPRING_DEFS) {
    // Add tactile oiled-iron non-stick hazards with brass warning rim caps
    for (const h of def.hazards) {
      const hazardMesh = new Mesh(new BoxGeometry(h.sx, h.sy, h.sz), palette.oiledIron);
      hazardMesh.position.set(h.cx, h.cy, h.cz);
      root.add(hazardMesh);
      const rimTop = new Mesh(
        new BoxGeometry(h.sx + 0.08, 0.14, h.sz + 0.08),
        palette.oiledIronRim,
      );
      rimTop.position.set(h.cx, h.cy + h.sy * 0.5, h.cz);
      root.add(rimTop);
      collisionWorld.addBox({
        minX: h.cx - h.sx * 0.5,
        maxX: h.cx + h.sx * 0.5,
        minY: h.cy - h.sy * 0.5,
        maxY: h.cy + h.sy * 0.5,
        minZ: h.cz - h.sz * 0.5,
        maxZ: h.cz + h.sz * 0.5,
        climbable: false,
        surfaceMaterial: 'oiled_iron',
      });
    }

    const collected = savedMainsprings.has(def.id);
    const group = new Group();
    group.position.copy(def.pos);
    group.visible = !collected;

    const coil = new Mesh(coilGeo, palette.brassBright);
    const innerCoil = new Mesh(innerCoilGeo, palette.brassMain);
    innerCoil.rotation.x = Math.PI / 2;
    const core = new Mesh(coreGeo, palette.grappleGlow);
    const halo = new Mesh(haloGeo, palette.pinEmissive);
    group.add(coil, innerCoil, core, halo);
    root.add(group);

    // Warm district restoration light (turns on when this clock's mainspring is restored)
    const light = new PointLight(0xffcf70, collected ? 2.8 : 0, 46, 1.3);
    light.position.copy(def.lightPos);
    root.add(light);

    mainsprings.push({
      id: def.id,
      district: def.district,
      pos: def.pos.clone(),
      collected,
      group,
      coil,
      halo,
      light,
    });
  }

  // 2. Build 24 Luminous Sparks (faceted emerald crystal + tilted brass gimbal ring)
  const sparks = [];
  const sparkCoreGeo = new OctahedronGeometry(0.24, 0);
  const sparkRingGeo = new TorusGeometry(0.38, 0.045, 6, 16);
  for (let i = 0; i < SPARK_COORDS.length; i++) {
    const id = `spark_${i + 1}`;
    const [x, y, z] = SPARK_COORDS[i];
    const collected = savedSparks.has(id);
    const group = new Group();
    group.position.set(x, y, z);
    group.visible = !collected;
    const core = new Mesh(sparkCoreGeo, palette.grappleGlow);
    const ring = new Mesh(sparkRingGeo, palette.brassBright);
    ring.rotation.x = Math.PI / 3;
    group.add(core, ring);
    root.add(group);
    sparks.push({
      id,
      pos: new Vector3(x, y, z),
      collected,
      mesh: group,
      phase: i * 0.7,
    });
  }

  // 3. Spider-Sense Beacon Pillar (points vertically to nearest uncollected Mainspring)
  const beaconGeo = new CylinderGeometry(0.18, 0.55, 36, 10, 1, true);
  const beaconMesh = new Mesh(beaconGeo, palette.lightShaft);
  beaconMesh.visible = false;
  root.add(beaconMesh);

  let senseTimer = 0;
  let elapsed = 0;
  let allRestoredNotified = mainsprings.every((m) => m.collected);

  function getCounts() {
    let clocksRestored = 0;
    for (let i = 0; i < mainsprings.length; i++) {
      if (mainsprings[i].collected) clocksRestored++;
    }
    let sparksCollected = 0;
    for (let i = 0; i < sparks.length; i++) {
      if (sparks[i].collected) sparksCollected++;
    }
    return {
      clocksRestored,
      totalClocks: mainsprings.length,
      sparksCollected,
      totalSparks: sparks.length,
    };
  }

  function findNearestUncollectedMainspring(pos) {
    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < mainsprings.length; i++) {
      const m = mainsprings[i];
      if (m.collected) continue;
      const d2 = pos.distanceToSquared(m.pos);
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = m;
      }
    }
    return best;
  }

  let introBeaconActive = false;

  function getDistrictAt(pos) {
    if (!pos) return 'Town Square';
    if (pos.z <= -30) return 'Grand Spire';
    if (pos.z >= 30) return 'Lantern Rooftops';
    if (pos.x <= -26) return 'Market Plaza';
    if (pos.x >= 26) return "Clockmaker's Alley";
    return 'Town Square';
  }

  function showIntroBeacon(spiderPos) {
    const nearest = spiderPos
      ? findNearestUncollectedMainspring(spiderPos)
      : mainsprings.find((m) => !m.collected);
    if (!nearest) return null;
    introBeaconActive = true;
    beaconMesh.position.set(nearest.pos.x, nearest.pos.y + 16, nearest.pos.z);
    beaconMesh.visible = true;
    return nearest;
  }

  function hideIntroBeacon() {
    introBeaconActive = false;
    if (senseTimer <= 0) {
      beaconMesh.visible = false;
    }
  }

  function triggerSense(spiderPos) {
    const nearest = spiderPos ? findNearestUncollectedMainspring(spiderPos) : mainsprings.find((m) => !m.collected);
    if (!nearest) return null;
    introBeaconActive = false;
    senseTimer = 5.0;
    beaconMesh.position.set(nearest.pos.x, nearest.pos.y + 16, nearest.pos.z);
    beaconMesh.visible = true;
    if (audio && typeof audio.playCheckpointChime === 'function') {
      audio.playCheckpointChime();
    }
    const distance = spiderPos ? Math.round(spiderPos.distanceTo(nearest.pos)) : 0;
    return { ...nearest, distance };
  }

  function collectMainspring(m) {
    if (m.collected) return;
    m.collected = true;
    m.group.visible = false;
    m.light.intensity = 2.4;
    if (settingsStore) {
      settingsStore.markMainspringCollected(m.id);
    }
    if (particles) {
      particles.emitBurst(m.pos, 'brass', 18, 3.6);
    }
    if (audio && typeof audio.playCheckpointChime === 'function') {
      audio.playCheckpointChime();
    }
    const counts = getCounts();
    if (onProgressChange) {
      onProgressChange(counts);
    }
    if (onMainspringRestored) {
      onMainspringRestored(m, counts);
    }
    if (counts.clocksRestored === counts.totalClocks && !allRestoredNotified) {
      allRestoredNotified = true;
      if (settingsStore) {
        settingsStore.markTowerCompleted();
      }
      if (audio && typeof audio.playSummitBell === 'function') {
        audio.playSummitBell();
      }
      if (onAllClocksRestored) {
        onAllClocksRestored(counts);
      }
    }
  }

  function collectSpark(s) {
    if (s.collected) return;
    s.collected = true;
    s.mesh.visible = false;
    if (settingsStore) {
      settingsStore.markSparkCollected(s.id);
    }
    if (particles) {
      particles.emitBurst(s.pos, 'silk', 10, 2.2);
    }
    if (audio && typeof audio.playSilkWeave === 'function') {
      audio.playSilkWeave();
    }
    if (onProgressChange) {
      onProgressChange(getCounts());
    }
  }

  function resetAll(clearStorage = false) {
    if (clearStorage && settingsStore) {
      settingsStore.resetProgress();
    }
    allRestoredNotified = false;
    senseTimer = 0;
    beaconMesh.visible = false;
    for (const m of mainsprings) {
      m.collected = false;
      m.group.visible = true;
      m.light.intensity = 0;
    }
    for (const s of sparks) {
      s.collected = false;
      s.mesh.visible = true;
    }
    if (onProgressChange) {
      onProgressChange(getCounts());
    }
  }

  function update(dt, spiderPos) {
    elapsed += dt;

    // Animate & check Mainspring pickups
    for (let i = 0; i < mainsprings.length; i++) {
      const m = mainsprings[i];
      if (m.collected) continue;
      m.group.position.y = m.pos.y + Math.sin(elapsed * 2.4 + i) * 0.22;
      m.coil.rotation.y = elapsed * 1.8;
      m.coil.rotation.x = Math.sin(elapsed * 1.2) * 0.35;
      m.halo.rotation.z = -elapsed * 1.4;
      if (spiderPos && spiderPos.distanceTo(m.pos) <= 1.85) {
        collectMainspring(m);
      }
    }

    // Animate & check Spark pickups
    const senseBoost = senseTimer > 0 ? 1.45 : 1.0;
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      if (s.collected) continue;
      s.mesh.position.y = s.pos.y + Math.sin(elapsed * 3.1 + s.phase) * 0.18;
      s.mesh.rotation.y = elapsed * 2.2 + s.phase;
      s.mesh.scale.setScalar((0.92 + 0.14 * Math.sin(elapsed * 4 + s.phase)) * senseBoost);
      if (spiderPos && spiderPos.distanceTo(s.pos) <= 1.45) {
        collectSpark(s);
      }
    }

    // Step Spider-Sense beacon
    if (senseTimer > 0) {
      senseTimer = Math.max(0, senseTimer - dt);
      const nearest = spiderPos ? findNearestUncollectedMainspring(spiderPos) : null;
      if (nearest && senseTimer > 0) {
        beaconMesh.visible = true;
        beaconMesh.position.set(nearest.pos.x, nearest.pos.y + 16, nearest.pos.z);
        const pulse = 0.85 + 0.25 * Math.sin(elapsed * 8);
        beaconMesh.scale.set(pulse, 1, pulse);
      } else if (!introBeaconActive) {
        beaconMesh.visible = false;
      }
    } else if (introBeaconActive) {
      const pulse = 0.85 + 0.25 * Math.sin(elapsed * 8);
      beaconMesh.scale.set(pulse, 1, pulse);
    }
  }

  return {
    root,
    mainsprings,
    sparks,
    getCounts,
    getDistrictAt,
    showIntroBeacon,
    hideIntroBeacon,
    triggerSense,
    isSenseActive: () => senseTimer > 0,
    resetAll,
    update,
  };
}
