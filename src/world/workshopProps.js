import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { addInkEdges, applyWatercolorShader } from '../render/watercolorToolkit.js';

let _clearLensMat = null;
let _porcelainBlueMat = null;
let _pocketDialMat = null;
let _teaMat = null;
let _lampEnamelMat = null;

function _getLampEnamelMat() {
  if (_lampEnamelMat) return _lampEnamelMat;
  _lampEnamelMat = new MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: 0xffc96e,
    emissiveIntensity: 0.42,
    roughness: 0.42,
    metalness: 0.04,
    side: DoubleSide,
  });
  return _lampEnamelMat;
}

function _getClearLensMat() {
  if (_clearLensMat) return _clearLensMat;
  _clearLensMat = new MeshStandardMaterial({
    color: 0xeef9ff,
    emissive: 0x3b4e5a,
    emissiveIntensity: 0.08,
    roughness: 0.04,
    metalness: 0.18,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: DoubleSide,
  });
  return _clearLensMat;
}

function _getPorcelainBlueMat() {
  if (_porcelainBlueMat) return _porcelainBlueMat;
  _porcelainBlueMat = applyWatercolorShader(
    new MeshStandardMaterial({
      color: 0x3f648e,
      roughness: 0.24,
      metalness: 0.08,
    }),
    { shadowStrength: 0.72, rimStrength: 0.34, paperScale: 0.5, paperStrength: 0.025 },
  );
  return _porcelainBlueMat;
}

function _getTeaMat() {
  if (_teaMat) return _teaMat;
  _teaMat = new MeshStandardMaterial({
    color: 0x4b2a14,
    roughness: 0.12,
    metalness: 0.15,
  });
  return _teaMat;
}

function _getPocketDialMat() {
  if (_pocketDialMat) return _pocketDialMat;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, '#fbf4e2');
    grad.addColorStop(0.84, '#f0e2c2');
    grad.addColorStop(1, '#d8c39b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#3b2b1e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.stroke();

    const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.fillStyle = '#2d1f16';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      ctx.fillText(romans[i], 128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    }
    // Delicate frozen watch hands just shy of noon
    ctx.strokeStyle = '#241812';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(124, 72);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(116, 46);
    ctx.stroke();
    ctx.fillStyle = '#c99b44';
    ctx.beginPath();
    ctx.arc(128, 128, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  _pocketDialMat = applyWatercolorShader(
    new MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.04 }),
    { shadowStrength: 0.65, rimStrength: 0.18, paperScale: 0.5, paperStrength: 0.02 },
  );
  return _pocketDialMat;
}

function _lathe(pts, mat, segs = 20, ink = false) {
  const v2 = pts.map(([r, y]) => new Vector2(r, y));
  const m = new Mesh(new LatheGeometry(v2, segs), mat);
  if (ink) addInkEdges(m, 34, 0.22);
  return m;
}

// =========================================================================
// PERMANENT SCULPTED CODE PROPS (Retained even when hero .glb models load)
// =========================================================================

/** Turned tapered antique brass thimble filled with sky-catching water meniscus. */
export function createBrassThimble(sb) {
  const g = new Group();
  g.name = 'SculptedBrassThimble';
  const body = _lathe(
    [
      [0.0, 0.0],
      [0.34, 0.0],
      [0.37, 0.06],
      [0.39, 0.35],
      [0.44, 0.65],
      [0.49, 0.72],
      [0.47, 0.76],
      [0.41, 0.74],
      [0.39, 0.6],
      [0.34, 0.12],
      [0.0, 0.12],
    ],
    sb.agedBrass,
    22,
  );
  // Decorative dimpled/beaded crown rings around upper brass sleeve
  const bandA = new Mesh(new TorusGeometry(0.455, 0.022, 7, 22), sb.agedBrass);
  bandA.rotation.x = Math.PI * 0.5;
  bandA.position.y = 0.62;
  const bandB = new Mesh(new TorusGeometry(0.435, 0.018, 7, 22), sb.agedBrass);
  bandB.rotation.x = Math.PI * 0.5;
  bandB.position.y = 0.48;

  const water = new Mesh(new CylinderGeometry(0.405, 0.39, 0.05, 20), sb.creekWater);
  water.position.y = 0.67;
  const meniscus = new Mesh(
    new TorusGeometry(0.365, 0.018, 6, 20),
    new MeshBasicMaterial({ color: 0xecf8ff, transparent: true, opacity: 0.82 }),
  );
  meniscus.rotation.x = Math.PI * 0.5;
  meniscus.position.y = 0.7;
  g.add(body, bandA, bandB, water, meniscus);
  return g;
}

/** Turned antique apothecary brass gram weight (used as visual child of PhysicsBlock). */
export function createBrassGramWeight(sb, height = 0.68) {
  const g = new Group();
  g.name = 'SculptedBrassGramWeight';
  const s = height / 0.68;
  const body = _lathe(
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
    sb.agedBrass,
    20,
  );
  const collar = new Mesh(new TorusGeometry(0.275 * s, 0.018 * s, 6, 18), sb.agedBrass);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 0.44 * s;
  g.add(body, collar);
  return g;
}

/** Turned translucent glass apothecary bottle with inner amber oil level and tapered cork. */
export function createApothecaryVial(sb, { height = 2.4, radius = 0.56, liquidLevel = 0.55 } = {}) {
  const g = new Group();
  g.name = 'SculptedApothecaryVial';
  const r = radius;
  const h = height;
  const glass = _lathe(
    [
      [0.0, 0.0],
      [r * 0.92, 0.0],
      [r, h * 0.06],
      [r, h * 0.62],
      [r * 0.88, h * 0.72],
      [r * 0.44, h * 0.8],
      [r * 0.42, h * 0.92],
      [r * 0.54, h * 0.96],
      [r * 0.48, h],
      [r * 0.34, h],
    ],
    sb.oilGlass,
    18,
  );
  const liqH = Math.max(0.25, h * 0.58 * liquidLevel);
  const oil = new Mesh(new CylinderGeometry(r * 0.85, r * 0.86, liqH, 16), sb.agedBrass);
  oil.position.y = h * 0.05 + liqH * 0.5;
  const cork = _lathe(
    [
      [0.0, h * 0.86],
      [r * 0.33, h * 0.86],
      [r * 0.41, h * 1.12],
      [r * 0.36, h * 1.15],
      [0.0, h * 1.15],
    ],
    sb.cedarWood,
    14,
  );
  const label = new Mesh(
    new CylinderGeometry(r * 1.015, r * 1.015, h * 0.28, 16, 1, true, -0.9, 1.8),
    sb.parchment,
  );
  label.position.y = h * 0.36;
  g.add(glass, oil, cork, label);
  return g;
}

/** Sculpted leather-bound ledger with rounded ribbed spine, overhanging covers, and recessed cream pages. */
export function createLeatherLedger(sb, { w = 7.2, h = 1.12, d = 5.2, coverKey = 'leather' } = {}) {
  const g = new Group();
  g.name = 'SculptedLeatherLedger';
  const coverMat = sb[coverKey] || sb.leather;
  const coverT = Math.min(0.16, h * 0.16);
  const pageH = Math.max(0.2, h - coverT * 2);

  // Bottom & top overhanging covers
  const botCover = new Mesh(new BoxGeometry(w, coverT, d), coverMat);
  botCover.position.y = coverT * 0.5;
  const topCover = new Mesh(new BoxGeometry(w, coverT, d), coverMat);
  topCover.position.y = h - coverT * 0.5;
  addInkEdges(topCover, 34, 0.24);

  // Recessed cream watercolor page block
  const pages = new Mesh(new BoxGeometry(w - 0.32, pageH, d - 0.28), sb.parchment);
  pages.position.set(0.08, h * 0.5, 0);

  // Rounded leather spine along the -X edge with 4 raised horizontal binding ribs
  const spineR = h * 0.5;
  const spine = new Mesh(
    new CylinderGeometry(spineR, spineR, d, 14, 1, false, Math.PI, Math.PI),
    coverMat,
  );
  spine.rotation.x = Math.PI * 0.5;
  spine.position.set(-w * 0.5 + 0.04, h * 0.5, 0);
  g.add(botCover, topCover, pages, spine);

  for (let i = 0; i < 4; i++) {
    const f = -0.34 + (i / 3) * 0.68;
    const rib = new Mesh(new TorusGeometry(spineR + 0.03, 0.045, 6, 12, Math.PI), coverMat);
    rib.rotation.y = Math.PI * 0.5;
    rib.position.set(-w * 0.5 + 0.03, h * 0.5, f * d);
    g.add(rib);
  }
  // Subtle aged brass corner guards on front-right cover corners
  for (const sz of [-1, 1]) {
    const corner = new Mesh(new BoxGeometry(0.45, coverT + 0.03, 0.45), sb.agedBrass);
    corner.position.set(w * 0.5 - 0.22, h - coverT * 0.5, sz * (d * 0.5 - 0.22));
    g.add(corner);
  }
  return g;
}

/** Watchmaker's wooden-handled flat-head screwdriver. */
export function createScrewdriver(sb, { length = 6.2 } = {}) {
  const g = new Group();
  g.name = 'SculptedScrewdriver';
  const handle = _lathe(
    [
      [0.0, 0.0],
      [0.24, 0.04],
      [0.34, 0.28],
      [0.36, 1.35],
      [0.25, 1.85],
      [0.3, 2.2],
      [0.22, 2.55],
      [0.0, 2.55],
    ],
    sb.cedarWood,
    14,
  );
  const ferrule = new Mesh(new CylinderGeometry(0.2, 0.23, 0.26, 12), sb.agedBrass);
  ferrule.position.y = 2.66;
  const shaftLen = Math.max(1.8, length - 2.9);
  const shaft = new Mesh(new CylinderGeometry(0.095, 0.11, shaftLen, 10), sb.darkIron);
  shaft.position.y = 2.78 + shaftLen * 0.5;
  const tip = new Mesh(new BoxGeometry(0.24, 0.42, 0.06), sb.darkIron);
  tip.position.y = 2.78 + shaftLen + 0.16;

  const inner = new Group();
  inner.add(handle, ferrule, shaft, tip);
  inner.rotation.z = -Math.PI * 0.5;
  inner.position.set(-length * 0.45, 0.36, 0);
  g.add(inner);
  return g;
}

/** Curved precision watchmaker's brass tweezers. */
export function createBrassTweezers(sb, { length = 3.8 } = {}) {
  const g = new Group();
  g.name = 'SculptedBrassTweezers';
  for (const s of [-1, 1]) {
    const curve = new CatmullRomCurve3([
      new Vector3(-length * 0.5, 0.12, 0),
      new Vector3(-length * 0.15, 0.14, s * 0.22),
      new Vector3(length * 0.22, 0.12, s * 0.18),
      new Vector3(length * 0.5, 0.07, s * 0.03),
    ]);
    const arm = new Mesh(new TubeGeometry(curve, 16, 0.065, 8, false), sb.agedBrass);
    g.add(arm);
  }
  const heel = new Mesh(new CylinderGeometry(0.11, 0.11, 0.14, 10), sb.agedBrass);
  heel.position.set(-length * 0.5, 0.12, 0);
  g.add(heel);
  return g;
}

/** Turned wooden bobbin wound with fine brass wire coils. */
export function createWireSpool(sb, { radius = 0.98, height = 1.66 } = {}) {
  const g = new Group();
  g.name = 'SculptedWireSpool';
  const flangeH = 0.2;
  const makeFlange = (yBase) =>
    _lathe(
      [
        [0.16, yBase],
        [radius, yBase],
        [radius, yBase + flangeH * 0.72],
        [radius * 0.86, yBase + flangeH],
        [0.16, yBase + flangeH],
      ],
      sb.oakWood,
      18,
    );
  const bot = makeFlange(0);
  const top = makeFlange(height - flangeH);
  const core = new Mesh(
    new CylinderGeometry(radius * 0.68, radius * 0.68, height - flangeH * 1.8, 16),
    sb.agedBrass,
  );
  core.position.y = height * 0.5;
  g.add(bot, top, core);

  const wraps = 8;
  for (let i = 0; i < wraps; i++) {
    const f = (i + 0.5) / wraps;
    const coil = new Mesh(new TorusGeometry(radius * 0.68, 0.055, 6, 18), sb.agedBrass);
    coil.rotation.x = Math.PI * 0.5;
    coil.position.y = flangeH + f * (height - flangeH * 2);
    g.add(coil);
  }
  return g;
}

/** Flat Archimedean spiral coiled brass watch mainspring using TubeGeometry. */
export function createWatchSpring(sb, { radius = 1.05 } = {}) {
  const g = new Group();
  g.name = 'SculptedWatchSpring';
  const pts = [];
  const turns = 3.25;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const r = radius * (0.18 + t * 0.82);
    pts.push(new Vector3(Math.cos(ang) * r, 0.14 + Math.sin(t * Math.PI) * 0.03, Math.sin(ang) * r));
  }
  const curve = new CatmullRomCurve3(pts);
  const ribbon = new Mesh(new TubeGeometry(curve, 64, 0.055, 6, false), sb.agedBrass);
  ribbon.scale.set(1, 2.2, 1);
  const arbor = new Mesh(new CylinderGeometry(0.16, 0.18, 0.34, 12), sb.darkIron);
  arbor.position.y = 0.17;
  g.add(ribbon, arbor);
  return g;
}

// =========================================================================
// UPGRADED SCULPTED FALLBACKS FOR THE 7 ZONE 1 HERO .GLB SLOTS
// =========================================================================

/**
 * Hero Slot 1: `zone1/balance_scale.glb`
 * Carved walnut plinth, turned brass pillar, pivoting curved crossbeam, chains, and dished brass pans.
 */
export function createBalanceScaleFallback(sb) {
  const g = new Group();
  g.name = 'FallbackBalanceScale';

  // Molded stepped cedar/walnut base plinth
  const baseLower = new Mesh(new BoxGeometry(3.4, 0.24, 6.8), sb.cedarWood);
  baseLower.position.y = 0.12;
  const baseUpper = new Mesh(new BoxGeometry(2.9, 0.16, 6.2), sb.cedarWood);
  baseUpper.position.y = 0.3;
  addInkEdges(baseLower, 34, 0.24);

  // Turned central brass column
  const pillar = _lathe(
    [
      [0.0, 0.36],
      [0.72, 0.36],
      [0.64, 0.56],
      [0.42, 0.85],
      [0.32, 1.3],
      [0.28, 3.8],
      [0.38, 4.1],
      [0.24, 4.4],
      [0.22, 6.4],
      [0.34, 6.65],
      [0.2, 6.95],
      [0.28, 7.25],
      [0.14, 7.65],
      [0.0, 7.85],
    ],
    sb.agedBrass,
    18,
  );
  // Symmetrical brass bumper pads beneath both weighing pans (top y = 0.55)
  const bumperPads = new Group();
  for (const padZ of [-2.25, 2.25]) {
    const pad = _lathe(
      [
        [0.0, 0.36],
        [0.92, 0.36],
        [1.04, 0.48],
        [0.98, 0.55],
        [0.0, 0.55],
      ],
      sb.agedBrass,
      18,
    );
    pad.position.set(0, 0, padZ);
    bumperPads.add(pad);
  }

  // Pivoting curved brass crossbeam + hanging chains + dished brass pans
  const beamPivot = new Group();
  beamPivot.name = 'BalanceScaleBeamPivot';
  beamPivot.position.set(0, 6.95, 0);

  const beamCurve = new CatmullRomCurve3([
    new Vector3(0, -0.18, -2.25),
    new Vector3(0, 0.16, -1.1),
    new Vector3(0, 0.32, 0),
    new Vector3(0, 0.16, 1.1),
    new Vector3(0, -0.18, 2.25),
  ]);
  const beam = new Mesh(new TubeGeometry(beamCurve, 24, 0.15, 10, false), sb.agedBrass);
  const pointer = new Mesh(new CylinderGeometry(0.03, 0.08, 1.15, 8), sb.darkIron);
  pointer.position.y = 0.65;
  beamPivot.add(beam, pointer);

  const indexArc = new Mesh(new TorusGeometry(1.18, 0.032, 8, 20, Math.PI * 0.42), sb.agedBrass);
  indexArc.rotation.y = Math.PI * 0.5;
  indexArc.rotation.z = Math.PI * 0.29;
  indexArc.position.set(0, 6.95, 0);
  const centerNotch = new Mesh(new BoxGeometry(0.09, 0.16, 0.06), sb.darkIron);
  centerNotch.position.set(0, 8.13, 0);

  const makeHangingPan = (zPos, dropLen, counterweightCount = 0) => {
    const hanger = new Group();
    hanger.position.set(0, -0.18, zPos);
    const ring = new Mesh(new TorusGeometry(0.16, 0.04, 6, 12), sb.agedBrass);
    ring.rotation.y = Math.PI * 0.5;
    hanger.add(ring);

    const panY = -dropLen;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const sx = Math.cos(a) * 0.92;
      const sz = Math.sin(a) * 0.92;
      const chainLen = Math.hypot(sx, dropLen, sz);
      const chain = new Mesh(new CylinderGeometry(0.025, 0.025, chainLen, 6), sb.agedBrass);
      chain.position.set(sx * 0.5, panY * 0.5, sz * 0.5);
      chain.lookAt(sx, panY, sz);
      chain.rotateX(Math.PI * 0.5);
      hanger.add(chain);
    }
    const dish = _lathe(
      [
        [0.0, panY - 0.18],
        [0.72, panY - 0.16],
        [1.04, panY - 0.04],
        [1.08, panY + 0.06],
        [0.98, panY + 0.06],
        [0.7, panY - 0.1],
        [0.0, panY - 0.1],
      ],
      sb.agedBrass,
      20,
    );
    hanger.add(dish);
    if (counterweightCount > 0) {
      for (let c = 0; c < counterweightCount; c++) {
        const counter = createBrassGramWeight(sb, 0.62);
        const angle = (c / counterweightCount) * Math.PI * 2 - Math.PI * 0.5;
        const slotR = counterweightCount > 1 ? 0.4 : 0;
        counter.position.set(Math.cos(angle) * slotR, panY - 0.1, Math.sin(angle) * slotR);
        hanger.add(counter);
      }
    }
    return hanger;
  };

  // Equal 5.62u chains on both arms; 3 matching counterweights weigh down the North pan until 3 weights balance South
  const northPan = makeHangingPan(-2.25, 5.62, 3);
  const southPan = makeHangingPan(2.25, 5.62, 0);
  beamPivot.add(northPan, southPan);

  g.add(baseLower, baseUpper, pillar, bumperPads, indexArc, centerNotch, beamPivot);
  return { group: g, beamPivot, northPan, southPan };
}

/**
 * Hero Slot 2: `zone1/mantel_clock.glb`
 * Arched carved walnut/cedar clock casing with molded plinth, side pilasters, and open gear cavity.
 */
export function createMantelClockFallback(sb) {
  const g = new Group();
  g.name = 'FallbackMantelClock';

  const doubleCedar = sb.cedarWood.clone();
  doubleCedar.side = DoubleSide;
  const doubleOak = sb.oakWood.clone();
  doubleOak.side = DoubleSide;

  // Molded stepped plinth
  const plinthA = new Mesh(new BoxGeometry(10.6, 0.52, 3.5), doubleCedar);
  plinthA.position.y = 0.26;
  const plinthB = new Mesh(new BoxGeometry(9.8, 0.52, 3.1), doubleCedar);
  plinthB.position.y = 0.78;
  addInkEdges(plinthA, 32, 0.26);

  // Extruded arched mantel clock shell with hollow circular/arched cavity framing the live gears
  const outer = new Shape();
  outer.moveTo(-4.75, 1.0);
  outer.lineTo(-4.75, 5.8);
  outer.quadraticCurveTo(-4.6, 8.6, 0, 9.2);
  outer.quadraticCurveTo(4.6, 8.6, 4.75, 5.8);
  outer.lineTo(4.75, 1.0);
  outer.closePath();

  const cavity = new Shape();
  cavity.moveTo(-3.65, 1.15);
  cavity.lineTo(-3.65, 5.3);
  cavity.quadraticCurveTo(-3.4, 7.25, 0, 7.65);
  cavity.quadraticCurveTo(3.4, 7.25, 3.65, 5.3);
  cavity.lineTo(3.65, 1.15);
  cavity.closePath();
  outer.holes.push(cavity);

  const archGeo = new ExtrudeGeometry(outer, {
    depth: 2.5,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 18,
  });
  archGeo.translate(0, 0, -1.25);
  const archShell = new Mesh(archGeo, doubleCedar);
  addInkEdges(archShell, 36, 0.24);

  // Solid recessed oak backplate behind the gears (DoubleSide + thickened so cavity walls never vanish)
  const backPlate = new Mesh(new BoxGeometry(8.8, 7.6, 0.78), doubleOak);
  backPlate.position.set(0, 4.6, -1.05);

  // Decorative turned brass corner finials & pilasters
  for (const sx of [-4.45, 4.45]) {
    const pilaster = new Mesh(new CylinderGeometry(0.28, 0.34, 5.2, 12), sb.agedBrass);
    pilaster.position.set(sx, 3.6, 1.18);
    const finial = new Mesh(new SphereGeometry(0.32, 10, 8), sb.agedBrass);
    finial.position.set(sx, 6.45, 1.18);
    g.add(pilaster, finial);
  }
  const crownFinial = new Mesh(new SphereGeometry(0.42, 12, 10), sb.agedBrass);
  crownFinial.position.set(0, 9.55, 0);

  g.add(plinthA, plinthB, archShell, backPlate, crownFinial);
  return g;
}

/**
 * Hero Slot 3: `zone1/pocket_watch.glb`
 * Turned beveled brass hunter case, cream Roman-numeral dial, winding crown + bow, and open hinged lid.
 */
export function createPocketWatchFallback(sb) {
  const g = new Group();
  g.name = 'FallbackPocketWatch';

  const body = _lathe(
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
    sb.agedBrass,
    26,
  );
  const dial = new Mesh(new CylinderGeometry(1.31, 1.31, 0.05, 24), _getPocketDialMat());
  dial.position.y = 0.41;

  // Winding crown & curved bow loop at the +X side
  const neck = new Mesh(new CylinderGeometry(0.18, 0.22, 0.36, 12), sb.agedBrass);
  neck.rotation.z = Math.PI * 0.5;
  neck.position.set(1.66, 0.26, 0);
  const crown = new Mesh(new CylinderGeometry(0.28, 0.28, 0.22, 14), sb.agedBrass);
  crown.rotation.z = Math.PI * 0.5;
  crown.position.set(1.88, 0.26, 0);
  const bow = new Mesh(new TorusGeometry(0.44, 0.075, 8, 18), sb.agedBrass);
  bow.rotation.x = Math.PI * 0.5;
  bow.position.set(2.16, 0.26, 0);

  // Open hinged domed brass lid on the -Z hinge edge
  const lidPivot = new Group();
  lidPivot.position.set(0, 0.44, -1.48);
  lidPivot.rotation.x = -1.24;
  const lidDome = _lathe(
    [
      [0.0, 0.22],
      [0.85, 0.19],
      [1.34, 0.1],
      [1.5, 0.02],
      [1.46, 0.0],
      [0.0, 0.0],
    ],
    sb.agedBrass,
    24,
  );
  lidDome.position.set(0, 0, 1.48);
  lidPivot.add(lidDome);

  g.add(body, dial, neck, crown, bow, lidPivot);
  return g;
}

/**
 * Hero Slot 4: `zone1/gooseneck_lamp.glb`
 * Weighted stepped base, smooth S-curved TubeGeometry flexible brass neck, and flared LatheGeometry shade.
 */
export function createGooseneckLampFallback(sb) {
  const g = new Group();
  g.name = 'FallbackGooseneckLamp';

  // Weighted stepped cast-iron & brass base
  const base = _lathe(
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
    sb.darkIron,
    24,
  );
  const brassCollar = new Mesh(new TorusGeometry(1.78, 0.09, 8, 24), sb.agedBrass);
  brassCollar.rotation.x = Math.PI * 0.5;
  brassCollar.position.y = 0.68;

  // Smooth continuous arching S-curve gooseneck from base (0, 1.0, 0) to shade knuckle (2.3, 17.0, 3.4)
  const neckCurve = new CatmullRomCurve3([
    new Vector3(0, 0.95, 0),
    new Vector3(0.05, 5.8, -0.15),
    new Vector3(0.25, 11.4, 0.1),
    new Vector3(0.95, 15.65, 1.25),
    new Vector3(1.85, 17.25, 2.55),
    new Vector3(2.3, 17.0, 3.4),
  ]);
  const neck = new Mesh(new TubeGeometry(neckCurve, 36, 0.27, 12, false), sb.agedBrass);

  // Shade assembly centered over (2.3, 15.05, 3.4)
  const shadeGroup = new Group();
  shadeGroup.position.set(2.3, 15.05, 3.4);

  // Turned brass swivel knuckle + ventilated chimney cap crowning the shade apex
  const ventCap = _lathe(
    [
      [0.0, 2.34],
      [0.34, 2.32],
      [0.42, 2.2],
      [0.64, 2.08],
      [0.72, 1.9],
      [0.0, 1.9],
    ],
    sb.agedBrass,
    20,
  );
  const ventBand = new Mesh(new CylinderGeometry(0.66, 0.69, 0.14, 18), sb.darkIron);
  ventBand.position.y = 1.98;
  const knuckleRing = new Mesh(new TorusGeometry(0.36, 0.06, 8, 18), sb.darkIron);
  knuckleRing.rotation.x = Math.PI * 0.5;
  knuckleRing.position.y = 2.24;

  // Smooth antique-brass exterior bell dome (closed crown, graceful ogee curve, flared lip)
  const outerShade = _lathe(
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
    sb.agedBrass,
    28,
  );
  // Warm glowing cream-enamel inner reflector dome (closed inner apex — zero holes!)
  const innerEnamel = _lathe(
    [
      [0.0, 1.84],
      [0.62, 1.82],
      [1.28, 1.66],
      [1.84, 1.35],
      [2.36, 0.9],
      [2.8, 0.38],
      [2.98, 0.04],
    ],
    _getLampEnamelMat(),
    28,
  );
  // Rolled burnished-brass lower rim molding + upper decorative waist bead
  const rimBead = new Mesh(new TorusGeometry(3.06, 0.095, 10, 28), sb.agedBrass);
  rimBead.rotation.x = Math.PI * 0.5;
  rimBead.position.y = 0.04;
  const waistBead = new Mesh(new TorusGeometry(1.94, 0.048, 8, 24), sb.darkIron);
  waistBead.rotation.x = Math.PI * 0.5;
  waistBead.position.y = 1.42;

  // Turned brass Edison bulb socket cup descending cleanly from inner apex to hold the glowing bulb
  const socketCup = _lathe(
    [
      [0.0, 1.84],
      [0.44, 1.84],
      [0.48, 1.62],
      [0.42, 1.36],
      [0.46, 1.12],
      [0.38, 0.96],
      [0.0, 0.96],
    ],
    sb.agedBrass,
    18,
  );
  const socketRing = new Mesh(new TorusGeometry(0.45, 0.04, 8, 18), sb.darkIron);
  socketRing.rotation.x = Math.PI * 0.5;
  socketRing.position.y = 1.12;

  shadeGroup.add(ventCap, ventBand, knuckleRing, outerShade, innerEnamel, rimBead, waistBead, socketCup, socketRing);
  g.add(base, brassCollar, neck, shadeGroup);
  return g;
}

/**
 * Hero Slot 5: `zone1/teacup_saucer.glb`
 * Turned fluted cream-and-blue porcelain cup, sweeping TubeGeometry handle, and lipped saucer.
 */
export function createTeacupSaucerFallback(sb) {
  const g = new Group();
  g.name = 'FallbackTeacupSaucer';
  const blueMat = _getPorcelainBlueMat();

  // Turned lipped porcelain saucer
  const saucer = _lathe(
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
    sb.porcelain,
    26,
  );
  const saucerStripe = new Mesh(new TorusGeometry(2.44, 0.032, 6, 26), blueMat);
  saucerStripe.rotation.x = Math.PI * 0.5;
  saucerStripe.position.y = 0.45;

  // Turned fluted porcelain teacup
  const cup = _lathe(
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
    sb.porcelain,
    26,
  );
  const cupRimBlue = new Mesh(new TorusGeometry(1.7, 0.038, 6, 26), blueMat);
  cupRimBlue.rotation.x = Math.PI * 0.5;
  cupRimBlue.position.y = 2.79;
  const cupGoldBand = new Mesh(new TorusGeometry(1.66, 0.025, 6, 26), sb.agedBrass);
  cupGoldBand.rotation.x = Math.PI * 0.5;
  cupGoldBand.position.y = 2.66;

  // Graceful sweeping curved ear handle using CatmullRomCurve3 + TubeGeometry
  const handleCurve = new CatmullRomCurve3([
    new Vector3(-1.46, 2.34, 0),
    new Vector3(-2.12, 2.48, 0),
    new Vector3(-2.34, 1.92, 0),
    new Vector3(-2.06, 1.24, 0),
    new Vector3(-1.28, 0.84, 0),
  ]);
  const handle = new Mesh(new TubeGeometry(handleCurve, 22, 0.135, 10, false), sb.porcelain);

  // Cold amber-brown tea pool inside cup
  const tea = new Mesh(new CylinderGeometry(1.48, 1.46, 0.06, 22), _getTeaMat());
  tea.position.y = 2.38;

  g.add(saucer, saucerStripe, cup, cupRimBlue, cupGoldBand, handle, tea);
  return g;
}

/**
 * Hero Slot 6: `zone1/magnifying_glass.glb`
 * Turned brass stand + circular bezel holding a crisp clear specular glass lens (never opaque grey).
 */
export function createMagnifyingGlassFallback(sb) {
  const g = new Group();
  g.name = 'FallbackMagnifyingGlass';

  const base = _lathe(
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
    sb.agedBrass,
    20,
  );

  // Tilted brass gimbal ring + crisp clear specular glass lens
  const lensGroup = new Group();
  lensGroup.position.set(0, 4.95, 0);
  lensGroup.rotation.y = Math.PI * 0.5;
  lensGroup.rotation.x = 0.24;

  const bezel = new Mesh(new TorusGeometry(1.74, 0.17, 12, 28), sb.agedBrass);
  const innerRim = new Mesh(new TorusGeometry(1.58, 0.045, 8, 28), sb.darkIron);
  const lens = new Mesh(new CylinderGeometry(1.58, 1.58, 0.06, 26), _getClearLensMat());
  lens.rotation.x = Math.PI * 0.5;
  // Subtle curved diagonal specular highlight glint across the crystal-clear glass
  const glintCurve = new CatmullRomCurve3([
    new Vector3(-0.95, 0.65, 0.045),
    new Vector3(-0.45, 1.02, 0.045),
    new Vector3(0.25, 1.12, 0.045),
  ]);
  const glint = new Mesh(
    new TubeGeometry(glintCurve, 12, 0.035, 6, false),
    new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  lensGroup.add(bezel, innerRim, lens, glint);

  g.add(base, lensGroup);
  return g;
}

/**
 * Hero Slot 7: `zone1/brass_calipers.glb`
 * Smooth curved TubeGeometry bow calipers hanging cleanly on the North pegboard.
 */
export function createBrassCalipersFallback(sb) {
  const g = new Group();
  g.name = 'FallbackBrassCalipers';
  const yOff = 2.35;

  for (const s of [-1, 1]) {
    const legCurve = new CatmullRomCurve3([
      new Vector3(0, 2.55 + yOff, 0),
      new Vector3(s * 0.55, 1.85 + yOff, 0.04),
      new Vector3(s * 1.42, 0.55 + yOff, 0.06),
      new Vector3(s * 1.18, -1.05 + yOff, 0.05),
      new Vector3(s * 0.34, -2.35 + yOff, 0.03),
    ]);
    const leg = new Mesh(new TubeGeometry(legCurve, 22, 0.13, 10, false), sb.agedBrass);
    g.add(leg);
  }
  const hinge = new Mesh(new CylinderGeometry(0.42, 0.42, 0.28, 16), sb.darkIron);
  hinge.rotation.x = Math.PI * 0.5;
  hinge.position.set(0, 2.55 + yOff, 0.04);
  const rivet = new Mesh(new CylinderGeometry(0.18, 0.18, 0.36, 12), sb.agedBrass);
  rivet.rotation.x = Math.PI * 0.5;
  rivet.position.set(0, 2.55 + yOff, 0.05);
  const hangLoop = new Mesh(new TorusGeometry(0.32, 0.065, 8, 16), sb.agedBrass);
  hangLoop.position.set(0, 3.02 + yOff, 0.04);
  g.add(hinge, rivet, hangLoop);
  return g;
}
