import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Lightweight FileReader polyfill for Three.js GLTFExporter binary mode in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (typeof this.onloadend === 'function') this.onloadend();
          if (typeof this.onload === 'function') this.onload({ target: this });
        })
        .catch((err) => {
          if (typeof this.onerror === 'function') this.onerror(err);
        });
    }
  };
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '..', 'public', 'assets', 'models', 'zone1');

function makePalette() {
  return {
    walnut: new MeshStandardMaterial({
      name: 'CarvedWalnut',
      color: 0x7d4c32,
      roughness: 0.78,
      metalness: 0.04,
      side: DoubleSide,
    }),
    darkOak: new MeshStandardMaterial({
      name: 'RecessedOak',
      color: 0x5d3924,
      roughness: 0.85,
      metalness: 0.03,
      side: DoubleSide,
    }),
    agedBrass: new MeshStandardMaterial({
      name: 'AgedBrass',
      color: 0xd9ae5f,
      roughness: 0.34,
      metalness: 0.56,
    }),
    burnishedBrass: new MeshStandardMaterial({
      name: 'BurnishedBrass',
      color: 0xe9c87c,
      roughness: 0.26,
      metalness: 0.65,
    }),
    darkIron: new MeshStandardMaterial({
      name: 'WroughtIron',
      color: 0x3b404c,
      roughness: 0.52,
      metalness: 0.42,
    }),
  };
}

function lathe(points, material, segments = 22) {
  const v2 = points.map(([r, y]) => new Vector2(r, y));
  return new Mesh(new LatheGeometry(v2, segments), material);
}

function buildGramWeight(mat, height = 0.92) {
  const s = height / 0.68;
  const g = new Group();
  g.name = 'CounterWeight';
  const body = lathe(
    [
      [0.0, 0.0],
      [0.29 * s, 0.0],
      [0.31 * s, 0.05 * s],
      [0.28 * s, 0.09 * s],
      [0.25 * s, 0.34 * s],
      [0.28 * s, 0.43 * s],
      [0.26 * s, 0.48 * s],
      [0.09 * s, 0.51 * s],
      [0.075 * s, 0.57 * s],
      [0.14 * s, 0.62 * s],
      [0.12 * s, 0.67 * s],
      [0.0, 0.69 * s],
    ],
    mat.agedBrass,
    20,
  );
  const collar = new Mesh(new TorusGeometry(0.275 * s, 0.018 * s, 8, 20), mat.burnishedBrass);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 0.44 * s;
  g.add(body, collar);
  return g;
}

/**
 * Hero Asset 1: `zone1/balance_scale.glb`
 * Total height: 7.85u, centered in X/Z, grounded at y = 0.
 * Exposes named nodes `BalanceScaleBeamPivot`, `BalanceScaleNorthPan`, `BalanceScaleSouthPan`
 * so Zone 1's puzzle system smoothly tilts the live `.glb` model when balanced.
 */
function buildBalanceScaleModel() {
  const mat = makePalette();
  const root = new Group();
  root.name = 'HeroBalanceScale';

  // 4 turned brass bun feet grounding the plinth cleanly at y = 0
  for (const fx of [-1.42, 1.42]) {
    for (const fz of [-3.08, 3.08]) {
      const foot = lathe(
        [
          [0.0, 0.0],
          [0.2, 0.0],
          [0.26, 0.05],
          [0.24, 0.11],
          [0.16, 0.14],
          [0.0, 0.14],
        ],
        mat.agedBrass,
        14,
      );
      foot.position.set(fx, 0, fz);
      root.add(foot);
    }
  }

  // Stepped molded walnut plinth + brass inlay trim collar
  const baseLower = new Mesh(new BoxGeometry(3.4, 0.22, 6.8), mat.walnut);
  baseLower.position.y = 0.19;
  const brassTrim = new Mesh(new BoxGeometry(3.44, 0.04, 6.84), mat.burnishedBrass);
  brassTrim.position.y = 0.27;
  const baseUpper = new Mesh(new BoxGeometry(2.92, 0.16, 6.22), mat.walnut);
  baseUpper.position.y = 0.36;
  const plinthCap = new Mesh(new BoxGeometry(2.55, 0.06, 5.75), mat.darkOak);
  plinthCap.position.y = 0.46;
  root.add(baseLower, brassTrim, baseUpper, plinthCap);

  // Ornate turned baluster central brass pillar with collar rings & crown finial (top y = 7.85)
  const pillar = lathe(
    [
      [0.0, 0.46],
      [0.78, 0.46],
      [0.72, 0.62],
      [0.54, 0.82],
      [0.4, 1.05],
      [0.46, 1.24],
      [0.34, 1.48],
      [0.29, 3.72],
      [0.42, 4.02],
      [0.45, 4.12],
      [0.39, 4.24],
      [0.25, 4.46],
      [0.23, 6.32],
      [0.38, 6.6],
      [0.22, 6.92],
      [0.3, 7.26],
      [0.16, 7.62],
      [0.08, 7.78],
      [0.0, 7.85],
    ],
    mat.agedBrass,
    24,
  );
  const collarRingA = new Mesh(new TorusGeometry(0.45, 0.04, 8, 22), mat.burnishedBrass);
  collarRingA.rotation.x = Math.PI * 0.5;
  collarRingA.position.y = 4.12;
  const collarRingB = new Mesh(new TorusGeometry(0.37, 0.035, 8, 22), mat.burnishedBrass);
  collarRingB.rotation.x = Math.PI * 0.5;
  collarRingB.position.y = 6.6;
  const fulcrumYoke = new Mesh(new TorusGeometry(0.36, 0.05, 8, 20), mat.darkIron);
  fulcrumYoke.position.set(0, 6.95, 0);
  root.add(pillar, collarRingA, collarRingB, fulcrumYoke);

  // Symmetrical turned brass bumper pads under both pans (top y = 0.55)
  for (const padZ of [-2.25, 2.25]) {
    const pad = lathe(
      [
        [0.0, 0.46],
        [0.92, 0.46],
        [1.04, 0.51],
        [0.98, 0.55],
        [0.0, 0.55],
      ],
      mat.agedBrass,
      22,
    );
    pad.position.set(0, 0, padZ);
    root.add(pad);
  }

  // Pivoting curved crossbeam + needle pointer + hanging pans
  const beamPivot = new Group();
  beamPivot.name = 'BalanceScaleBeamPivot';
  beamPivot.position.set(0, 6.95, 0);

  const beamCurve = new CatmullRomCurve3([
    new Vector3(0, -0.18, -2.25),
    new Vector3(0, 0.14, -1.15),
    new Vector3(0, 0.34, 0),
    new Vector3(0, 0.14, 1.15),
    new Vector3(0, -0.18, 2.25),
  ]);
  const beam = new Mesh(new TubeGeometry(beamCurve, 28, 0.15, 12, false), mat.agedBrass);
  const centerHub = new Mesh(new CylinderGeometry(0.24, 0.24, 0.4, 16), mat.burnishedBrass);
  centerHub.rotation.z = Math.PI * 0.5;
  centerHub.position.y = 0.24;
  const pointer = new Mesh(new CylinderGeometry(0.025, 0.075, 1.15, 10), mat.darkIron);
  pointer.position.y = 0.68;
  const pointerTip = new Mesh(new SphereGeometry(0.055, 10, 8), mat.burnishedBrass);
  pointerTip.position.y = 1.24;
  beamPivot.add(beam, centerHub, pointer, pointerTip);

  // Stationary graduated balance index arc mounted to the central pillar behind the moving needle
  const indexArc = new Mesh(new TorusGeometry(1.18, 0.032, 8, 22, Math.PI * 0.42), mat.burnishedBrass);
  indexArc.rotation.y = Math.PI * 0.5;
  indexArc.rotation.z = Math.PI * 0.29;
  indexArc.position.set(0, 6.95, 0);
  const centerNotch = new Mesh(new BoxGeometry(0.09, 0.16, 0.06), mat.darkIron);
  centerNotch.position.set(0, 8.13, 0);
  root.add(indexArc, centerNotch);

  const makePan = (name, zPos, dropLen, counterweightCount = 0) => {
    const hanger = new Group();
    hanger.name = name;
    hanger.position.set(0, -0.18, zPos);

    const topRing = new Mesh(new TorusGeometry(0.17, 0.042, 8, 16), mat.burnishedBrass);
    topRing.rotation.y = Math.PI * 0.5;
    hanger.add(topRing);

    const panY = -dropLen;
    for (let idx = 0; idx < 3; idx++) {
      const angle = (idx / 3) * Math.PI * 2;
      const sx = Math.cos(angle) * 0.94;
      const sz = Math.sin(angle) * 0.94;
      const chainLen = Math.hypot(sx, dropLen, sz);
      const chain = new Mesh(new CylinderGeometry(0.026, 0.026, chainLen, 8), mat.agedBrass);
      chain.position.set(sx * 0.5, panY * 0.5, sz * 0.5);
      chain.lookAt(sx, panY, sz);
      chain.rotateX(Math.PI * 0.5);
      hanger.add(chain);

      const lug = new Mesh(new SphereGeometry(0.05, 8, 6), mat.burnishedBrass);
      lug.position.set(sx, panY + 0.03, sz);
      hanger.add(lug);
    }

    const dish = lathe(
      [
        [0.0, panY - 0.19],
        [0.72, panY - 0.17],
        [1.04, panY - 0.05],
        [1.1, panY + 0.06],
        [1.0, panY + 0.07],
        [0.7, panY - 0.1],
        [0.0, panY - 0.1],
      ],
      mat.agedBrass,
      24,
    );
    const rimBead = new Mesh(new TorusGeometry(1.05, 0.032, 8, 24), mat.burnishedBrass);
    rimBead.rotation.x = Math.PI * 0.5;
    rimBead.position.y = panY + 0.05;
    hanger.add(dish, rimBead);

    if (counterweightCount > 0) {
      for (let c = 0; c < counterweightCount; c++) {
        const counter = buildGramWeight(mat, 0.62);
        const angle = (c / counterweightCount) * Math.PI * 2 - Math.PI * 0.5;
        const slotR = counterweightCount > 1 ? 0.4 : 0;
        counter.position.set(Math.cos(angle) * slotR, panY - 0.1, Math.sin(angle) * slotR);
        hanger.add(counter);
      }
    }
    return hanger;
  };

  // Identical 5.62u chains on both arms so tilt = -0.18 rests the heavy North pan (3 weights) on its bumper pad
  // while elevating the empty South pan high above, then levels both pans to equal height (y=1.05) at 3/3 weights
  const northPan = makePan('BalanceScaleNorthPan', -2.25, 5.62, 3);
  const southPan = makePan('BalanceScaleSouthPan', 2.25, 5.62, 0);
  beamPivot.add(northPan, southPan);
  root.add(beamPivot);

  return root;
}

/**
 * Hero Asset 2: `zone1/mantel_clock.glb`
 * Total height: 9.8u, centered in X/Z, grounded at y = 0.
 * Framed hollow arch cavity aligns cleanly with the two live rotating brass gears.
 */
function buildMantelClockModel() {
  const mat = makePalette();
  const root = new Group();
  root.name = 'HeroMantelClock';

  // 4 brass bun feet grounding the clock cleanly at y = 0
  for (const fx of [-4.85, 4.85]) {
    for (const fz of [-1.42, 1.42]) {
      const foot = lathe(
        [
          [0.0, 0.0],
          [0.28, 0.0],
          [0.36, 0.08],
          [0.32, 0.16],
          [0.2, 0.22],
          [0.0, 0.22],
        ],
        mat.agedBrass,
        14,
      );
      foot.position.set(fx, 0, fz);
      root.add(foot);
    }
  }

  // Molded 2-tier walnut plinth + brass frieze bar
  const plinthA = new Mesh(new BoxGeometry(10.6, 0.44, 3.5), mat.walnut);
  plinthA.position.y = 0.4;
  const plinthTrim = new Mesh(new BoxGeometry(10.68, 0.07, 3.56), mat.burnishedBrass);
  plinthTrim.position.y = 0.62;
  const plinthB = new Mesh(new BoxGeometry(9.8, 0.46, 3.1), mat.walnut);
  plinthB.position.y = 0.85;
  root.add(plinthA, plinthTrim, plinthB);

  // Extruded arched cathedral walnut shell with hollow gear cavity
  const outer = new Shape();
  outer.moveTo(-4.75, 1.04);
  outer.lineTo(-4.75, 5.82);
  outer.quadraticCurveTo(-4.6, 8.65, 0, 9.22);
  outer.quadraticCurveTo(4.6, 8.65, 4.75, 5.82);
  outer.lineTo(4.75, 1.04);
  outer.closePath();

  const cavity = new Shape();
  cavity.moveTo(-3.65, 1.18);
  cavity.lineTo(-3.65, 5.32);
  cavity.quadraticCurveTo(-3.4, 7.25, 0, 7.65);
  cavity.quadraticCurveTo(3.4, 7.25, 3.65, 5.32);
  cavity.lineTo(3.65, 1.18);
  cavity.closePath();
  outer.holes.push(cavity);

  const archGeo = new ExtrudeGeometry(outer, {
    depth: 2.5,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 3,
    curveSegments: 22,
  });
  archGeo.translate(0, 0, -1.25);
  const archShell = new Mesh(archGeo, mat.walnut);
  root.add(archShell);

  // Brass inlaid front arch bezel tracing the upper cavity rim
  const bezelCurve = new CatmullRomCurve3([
    new Vector3(-3.72, 5.25, 1.38),
    new Vector3(-3.1, 6.72, 1.38),
    new Vector3(-1.65, 7.52, 1.38),
    new Vector3(0, 7.74, 1.38),
    new Vector3(1.65, 7.52, 1.38),
    new Vector3(3.1, 6.72, 1.38),
    new Vector3(3.72, 5.25, 1.38),
  ]);
  const archBezel = new Mesh(new TubeGeometry(bezelCurve, 28, 0.1, 10, false), mat.burnishedBrass);
  root.add(archBezel);

  // Solid recessed dark-oak backplate + ornamental brass escutcheon ring behind gears
  const backPlate = new Mesh(new BoxGeometry(8.8, 7.6, 0.78), mat.darkOak);
  backPlate.position.set(0, 4.7, -1.05);
  const backMedallion = new Mesh(new TorusGeometry(2.15, 0.08, 8, 28), mat.agedBrass);
  backMedallion.position.set(0, 4.55, -0.64);
  root.add(backPlate, backMedallion);

  // Twin fluted brass side pilasters with moulded bases, capitals & acorn finials
  for (const sx of [-4.45, 4.45]) {
    const baseCollar = new Mesh(new CylinderGeometry(0.42, 0.46, 0.34, 14), mat.burnishedBrass);
    baseCollar.position.set(sx, 1.24, 1.2);
    const pilaster = new Mesh(new CylinderGeometry(0.28, 0.34, 5.0, 14), mat.agedBrass);
    pilaster.position.set(sx, 3.85, 1.2);
    const capital = new Mesh(new CylinderGeometry(0.44, 0.32, 0.32, 14), mat.burnishedBrass);
    capital.position.set(sx, 6.42, 1.2);
    const finial = lathe(
      [
        [0.0, 0.0],
        [0.24, 0.05],
        [0.34, 0.24],
        [0.28, 0.46],
        [0.1, 0.62],
        [0.0, 0.7],
      ],
      mat.burnishedBrass,
      14,
    );
    finial.position.set(sx, 6.56, 1.2);
    root.add(baseCollar, pilaster, capital, finial);
  }

  // Turned brass crown finial at apex (exact top y = 9.80)
  const crownFinial = lathe(
    [
      [0.0, 9.15],
      [0.44, 9.15],
      [0.36, 9.28],
      [0.42, 9.48],
      [0.26, 9.66],
      [0.08, 9.76],
      [0.0, 9.8],
    ],
    mat.burnishedBrass,
    18,
  );
  root.add(crownFinial);

  return root;
}

/**
 * Hero Asset 3: `zone1/pocket_watch.glb`
 * Turned beveled brass hunter case, cream Roman-tick dial with hands, winding crown + bow, and open hinged lid.
 */
function buildPocketWatchModel() {
  const mat = makePalette();
  const dialMat = new MeshStandardMaterial({
    name: 'WatchDialCream',
    color: 0xf4ead3,
    roughness: 0.56,
    metalness: 0.04,
  });
  const root = new Group();
  root.name = 'HeroPocketWatch';

  const body = lathe(
    [
      [0.0, 0.0],
      [1.34, 0.0],
      [1.52, 0.14],
      [1.56, 0.3],
      [1.48, 0.46],
      [1.36, 0.46],
      [1.32, 0.38],
      [0.0, 0.38],
    ],
    mat.agedBrass,
    24,
  );
  const dial = new Mesh(new CylinderGeometry(1.3, 1.3, 0.05, 24), dialMat);
  dial.position.y = 0.4;
  root.add(body, dial);

  // 12 Roman tick marks & frozen clock hands (11:59)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new Mesh(
      new BoxGeometry(i % 3 === 0 ? 0.09 : 0.05, 0.03, i % 3 === 0 ? 0.22 : 0.14),
      mat.darkIron,
    );
    tick.position.set(Math.sin(a) * 1.04, 0.435, -Math.cos(a) * 1.04);
    tick.rotation.y = -a;
    root.add(tick);
  }
  const hourHand = new Mesh(new BoxGeometry(0.08, 0.03, 0.62), mat.darkIron);
  hourHand.position.set(-0.04, 0.45, -0.28);
  hourHand.rotation.y = 0.14;
  const minHand = new Mesh(new BoxGeometry(0.05, 0.03, 0.88), mat.darkIron);
  minHand.position.set(0.03, 0.46, -0.4);
  minHand.rotation.y = -0.07;
  const pinCap = new Mesh(new CylinderGeometry(0.09, 0.1, 0.07, 10), mat.burnishedBrass);
  pinCap.position.y = 0.46;
  root.add(hourHand, minHand, pinCap);

  // Winding crown & bow loop on +X edge
  const neck = new Mesh(new CylinderGeometry(0.18, 0.22, 0.36, 12), mat.agedBrass);
  neck.rotation.z = Math.PI * 0.5;
  neck.position.set(1.66, 0.26, 0);
  const crown = new Mesh(new CylinderGeometry(0.28, 0.28, 0.22, 14), mat.burnishedBrass);
  crown.rotation.z = Math.PI * 0.5;
  crown.position.set(1.88, 0.26, 0);
  const bow = new Mesh(new TorusGeometry(0.42, 0.072, 8, 18), mat.burnishedBrass);
  bow.rotation.x = Math.PI * 0.5;
  bow.position.set(2.14, 0.26, 0);
  root.add(neck, crown, bow);

  // Hinged open brass dome lid on -Z edge
  const lidPivot = new Group();
  lidPivot.position.set(0, 0.44, -1.48);
  lidPivot.rotation.x = -1.24;
  const lidDome = lathe(
    [
      [0.0, 0.22],
      [0.85, 0.19],
      [1.34, 0.1],
      [1.5, 0.02],
      [1.46, 0.0],
      [0.0, 0.0],
    ],
    mat.agedBrass,
    22,
  );
  lidDome.position.set(0, 0, 1.48);
  lidPivot.add(lidDome);
  root.add(lidPivot);

  return root;
}

/**
 * Hero Asset 4: `zone1/gooseneck_lamp.glb`
 * Weighted iron base, graceful S-curve brass neck, fluted vent cap, double-walled shade,
 * glowing cream-enamel inner reflector dome, and turned Edison socket cup.
 */
function buildGooseneckLampModel() {
  const mat = makePalette();
  const enamelMat = new MeshStandardMaterial({
    name: 'LampInnerEnamel',
    color: 0xfff2d2,
    emissive: 0xffc96e,
    emissiveIntensity: 0.45,
    roughness: 0.4,
    metalness: 0.04,
    side: DoubleSide,
  });
  const root = new Group();
  root.name = 'HeroGooseneckLamp';

  const base = lathe(
    [
      [0.0, 0.0],
      [2.25, 0.0],
      [2.18, 0.28],
      [1.92, 0.48],
      [1.75, 0.72],
      [0.75, 0.88],
      [0.42, 1.1],
      [0.0, 1.1],
    ],
    mat.darkIron,
    22,
  );
  const brassCollar = new Mesh(new TorusGeometry(1.78, 0.09, 8, 22), mat.burnishedBrass);
  brassCollar.rotation.x = Math.PI * 0.5;
  brassCollar.position.y = 0.68;

  const neckCurve = new CatmullRomCurve3([
    new Vector3(0, 0.95, 0),
    new Vector3(0.05, 5.8, -0.15),
    new Vector3(0.25, 11.4, 0.1),
    new Vector3(0.95, 15.65, 1.25),
    new Vector3(1.85, 17.25, 2.55),
    new Vector3(2.3, 17.0, 3.4),
  ]);
  const neck = new Mesh(new TubeGeometry(neckCurve, 30, 0.27, 10, false), mat.agedBrass);

  const shadeGroup = new Group();
  shadeGroup.position.set(2.3, 15.05, 3.4);

  const ventCap = lathe(
    [
      [0.0, 2.34],
      [0.34, 2.32],
      [0.42, 2.2],
      [0.64, 2.08],
      [0.72, 1.9],
      [0.0, 1.9],
    ],
    mat.agedBrass,
    18,
  );
  const ventBand = new Mesh(new CylinderGeometry(0.66, 0.69, 0.14, 16), mat.darkIron);
  ventBand.position.y = 1.98;
  const knuckleRing = new Mesh(new TorusGeometry(0.36, 0.06, 8, 16), mat.darkIron);
  knuckleRing.rotation.x = Math.PI * 0.5;
  knuckleRing.position.y = 2.24;

  const outerShade = lathe(
    [
      [0.0, 1.96],
      [0.68, 1.94],
      [1.36, 1.76],
      [1.92, 1.44],
      [2.44, 0.96],
      [2.88, 0.42],
      [3.12, 0.04],
      [3.04, 0.0],
      [2.96, 0.04],
    ],
    mat.agedBrass,
    24,
  );
  const innerEnamel = lathe(
    [
      [0.0, 1.84],
      [0.62, 1.82],
      [1.28, 1.66],
      [1.84, 1.35],
      [2.36, 0.9],
      [2.8, 0.38],
      [2.98, 0.04],
    ],
    enamelMat,
    24,
  );
  const rimBead = new Mesh(new TorusGeometry(3.06, 0.09, 8, 24), mat.burnishedBrass);
  rimBead.rotation.x = Math.PI * 0.5;
  rimBead.position.y = 0.04;
  const waistBead = new Mesh(new TorusGeometry(1.94, 0.048, 8, 22), mat.darkIron);
  waistBead.rotation.x = Math.PI * 0.5;
  waistBead.position.y = 1.42;

  const socketCup = lathe(
    [
      [0.0, 1.84],
      [0.44, 1.84],
      [0.48, 1.62],
      [0.42, 1.36],
      [0.46, 1.12],
      [0.38, 0.96],
      [0.0, 0.96],
    ],
    mat.agedBrass,
    16,
  );
  const socketRing = new Mesh(new TorusGeometry(0.45, 0.04, 8, 16), mat.darkIron);
  socketRing.rotation.x = Math.PI * 0.5;
  socketRing.position.y = 1.12;

  shadeGroup.add(ventCap, ventBand, knuckleRing, outerShade, innerEnamel, rimBead, waistBead, socketCup, socketRing);
  root.add(base, brassCollar, neck, shadeGroup);
  return root;
}

/**
 * Hero Asset 5: `zone1/teacup_saucer.glb`
 * Fluted cream porcelain cup with cobalt blue & gold rim bands, curved handle, saucer, and amber tea pool.
 */
function buildTeacupSaucerModel() {
  const mat = makePalette();
  const porcelain = new MeshStandardMaterial({
    name: 'PorcelainCream',
    color: 0xf4eee2,
    roughness: 0.24,
    metalness: 0.04,
  });
  const cobalt = new MeshStandardMaterial({
    name: 'PorcelainCobalt',
    color: 0x365b8c,
    roughness: 0.28,
    metalness: 0.06,
  });
  const teaMat = new MeshStandardMaterial({
    name: 'ColdAmberTea',
    color: 0x5c361a,
    roughness: 0.14,
    metalness: 0.1,
  });

  const root = new Group();
  root.name = 'HeroTeacupSaucer';

  const saucer = lathe(
    [
      [0.0, 0.0],
      [1.45, 0.0],
      [1.62, 0.08],
      [2.15, 0.24],
      [2.52, 0.44],
      [2.44, 0.48],
      [2.05, 0.3],
      [1.3, 0.14],
      [0.0, 0.14],
    ],
    porcelain,
    24,
  );
  const saucerStripe = new Mesh(new TorusGeometry(2.44, 0.032, 6, 24), cobalt);
  saucerStripe.rotation.x = Math.PI * 0.5;
  saucerStripe.position.y = 0.45;

  const cup = lathe(
    [
      [0.0, 0.15],
      [0.95, 0.15],
      [1.05, 0.32],
      [1.24, 0.85],
      [1.56, 1.75],
      [1.72, 2.55],
      [1.76, 2.8],
      [1.64, 2.84],
      [1.56, 2.52],
      [1.36, 1.55],
      [0.95, 0.48],
      [0.0, 0.42],
    ],
    porcelain,
    24,
  );
  const cupRimBlue = new Mesh(new TorusGeometry(1.7, 0.038, 6, 24), cobalt);
  cupRimBlue.rotation.x = Math.PI * 0.5;
  cupRimBlue.position.y = 2.79;
  const cupGoldBand = new Mesh(new TorusGeometry(1.66, 0.025, 6, 24), mat.burnishedBrass);
  cupGoldBand.rotation.x = Math.PI * 0.5;
  cupGoldBand.position.y = 2.66;

  const handleCurve = new CatmullRomCurve3([
    new Vector3(-1.46, 2.34, 0),
    new Vector3(-2.12, 2.48, 0),
    new Vector3(-2.34, 1.92, 0),
    new Vector3(-2.06, 1.24, 0),
    new Vector3(-1.28, 0.84, 0),
  ]);
  const handle = new Mesh(new TubeGeometry(handleCurve, 20, 0.135, 10, false), porcelain);
  const tea = new Mesh(new CylinderGeometry(1.48, 1.46, 0.06, 20), teaMat);
  tea.position.y = 2.38;

  root.add(saucer, saucerStripe, cup, cupRimBlue, cupGoldBand, handle, tea);
  return root;
}

/**
 * Hero Asset 6: `zone1/magnifying_glass.glb`
 * Turned brass pedestal stand, gimbal bezel ring, dark-iron inner rim, and crystal-clear glass lens.
 */
function buildMagnifyingGlassModel() {
  const mat = makePalette();
  const lensMat = new MeshStandardMaterial({
    name: 'MagnifierLensGlass',
    color: 0xeef9ff,
    roughness: 0.04,
    metalness: 0.18,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: DoubleSide,
  });

  const root = new Group();
  root.name = 'HeroMagnifyingGlass';

  const base = lathe(
    [
      [0.0, 0.0],
      [1.3, 0.0],
      [1.24, 0.18],
      [0.98, 0.34],
      [0.52, 0.44],
      [0.24, 0.62],
      [0.18, 3.15],
      [0.32, 3.28],
      [0.0, 3.35],
    ],
    mat.agedBrass,
    20,
  );

  const lensGroup = new Group();
  lensGroup.position.set(0, 4.95, 0);
  lensGroup.rotation.y = Math.PI * 0.5;
  lensGroup.rotation.x = 0.24;

  const bezel = new Mesh(new TorusGeometry(1.74, 0.17, 10, 26), mat.agedBrass);
  const innerRim = new Mesh(new TorusGeometry(1.58, 0.045, 8, 26), mat.darkIron);
  const lens = new Mesh(new CylinderGeometry(1.58, 1.58, 0.06, 22), lensMat);
  lens.rotation.x = Math.PI * 0.5;
  const screwL = new Mesh(new CylinderGeometry(0.08, 0.08, 0.14, 8), mat.burnishedBrass);
  screwL.position.set(0, -1.78, 0);
  lensGroup.add(bezel, innerRim, lens, screwL);

  root.add(base, lensGroup);
  return root;
}

/**
 * Hero Asset 7: `zone1/brass_calipers.glb`
 * Curved bow caliper legs with dark-iron hinge plate, brass pivot rivet, and wall-hang ring.
 */
function buildBrassCalipersModel() {
  const mat = makePalette();
  const root = new Group();
  root.name = 'HeroBrassCalipers';
  const yOff = 2.35;

  for (const s of [-1, 1]) {
    const legCurve = new CatmullRomCurve3([
      new Vector3(0, 2.55 + yOff, 0),
      new Vector3(s * 0.55, 1.85 + yOff, 0.04),
      new Vector3(s * 1.42, 0.55 + yOff, 0.06),
      new Vector3(s * 1.18, -1.05 + yOff, 0.05),
      new Vector3(s * 0.34, -2.35 + yOff, 0.03),
    ]);
    const leg = new Mesh(new TubeGeometry(legCurve, 20, 0.13, 10, false), mat.agedBrass);
    root.add(leg);
  }
  const hinge = new Mesh(new CylinderGeometry(0.42, 0.42, 0.28, 14), mat.darkIron);
  hinge.rotation.x = Math.PI * 0.5;
  hinge.position.set(0, 2.55 + yOff, 0.04);
  const rivet = new Mesh(new CylinderGeometry(0.18, 0.18, 0.36, 12), mat.burnishedBrass);
  rivet.rotation.x = Math.PI * 0.5;
  rivet.position.set(0, 2.55 + yOff, 0.05);
  const hangLoop = new Mesh(new TorusGeometry(0.32, 0.065, 8, 16), mat.burnishedBrass);
  hangLoop.position.set(0, 3.02 + yOff, 0.04);
  root.add(hinge, rivet, hangLoop);
  return root;
}

async function exportGlb(object, outPath) {
  const exporter = new GLTFExporter();
  const arrayBuffer = await new Promise((resolvePromise, rejectPromise) => {
    exporter.parse(
      object,
      (res) => resolvePromise(res),
      (err) => rejectPromise(err),
      { binary: true, onlyVisible: true },
    );
  });
  const bytes = Buffer.from(arrayBuffer);
  writeFileSync(outPath, bytes);
  return bytes.byteLength;
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const assets = [
    ['balance_scale.glb', buildBalanceScaleModel],
    ['mantel_clock.glb', buildMantelClockModel],
    ['pocket_watch.glb', buildPocketWatchModel],
    ['gooseneck_lamp.glb', buildGooseneckLampModel],
    ['teacup_saucer.glb', buildTeacupSaucerModel],
    ['magnifying_glass.glb', buildMagnifyingGlassModel],
    ['brass_calipers.glb', buildBrassCalipersModel],
  ];
  let totalBytes = 0;
  for (const [filename, builder] of assets) {
    const size = await exportGlb(builder(), resolve(OUT_DIR, filename));
    totalBytes += size;
    console.log(`${filename.padEnd(22)} ${(size / 1024).toFixed(1)} KB`);
  }
  console.log(`TOTAL:                 ${(totalBytes / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
