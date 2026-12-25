import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
} from 'three';

function _markDecor(obj) {
  obj.traverse((child) => {
    child.userData = child.userData || {};
    child.userData.noCameraOcclude = true;
    child.userData.noCollision = true;
    if (child.isMesh) child.raycast = () => {};
  });
  return obj;
}

/**
 * Tiny soft radial golden ground ring that subtly draws the eye to each story prop
 * sitting beside a memory trigger lever.
 */
export function buildStoryClueHalo(radius = 1.25, color = 0xffe49e) {
  const mat = new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new Mesh(new PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      g.addColorStop(0, 'rgba(255,232,168,0.65)');
      g.addColorStop(0.55, 'rgba(255,220,136,0.22)');
      g.addColorStop(1, 'rgba(255,212,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      mat.map = tex;
      mat.needsUpdate = true;
    }
  }
  return _markDecor(mesh);
}

/** Sculpted watchmaker's brass spectacles with optional fine glowing silk strands across one lens. */
export function buildBrassSpectacles(sb, { scale = 1.0, withSilk = true } = {}) {
  const g = new Group();
  g.name = 'StoryBrassSpectacles';

  const glassMat = new MeshStandardMaterial({
    color: 0xdff2ff,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.36,
    side: DoubleSide,
  });
  const silkMat = new MeshBasicMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.85,
  });

  for (const side of [-1, 1]) {
    const rim = new Mesh(new TorusGeometry(0.24, 0.028, 8, 20), sb.agedBrass);
    rim.position.set(side * 0.32, 0.24, 0);
    const lens = new Mesh(new CylinderGeometry(0.22, 0.22, 0.02, 16), glassMat);
    lens.rotation.x = Math.PI * 0.5;
    lens.position.set(side * 0.32, 0.24, 0);

    // Folded/open temple arm resting backward
    const arm = new Mesh(new CylinderGeometry(0.018, 0.014, 0.72, 6), sb.agedBrass);
    arm.rotation.x = Math.PI * 0.5;
    arm.rotation.z = side * 0.16;
    arm.position.set(side * 0.58, 0.12, -0.34);

    g.add(rim, lens, arm);
  }
  // Curved nose bridge
  const bridge = new Mesh(new TorusGeometry(0.095, 0.022, 6, 12, Math.PI), sb.agedBrass);
  bridge.position.set(0, 0.26, 0);
  g.add(bridge);

  if (withSilk) {
    // Delicate silk cobweb strands tangled across the right lens
    for (let i = 0; i < 4; i++) {
      const strand = new Mesh(new CylinderGeometry(0.006, 0.006, 0.42, 4), silkMat);
      strand.position.set(0.32, 0.24 + (i - 1.5) * 0.055, 0.022);
      strand.rotation.z = Math.PI * 0.5 + (i - 1.5) * 0.32;
      g.add(strand);
    }
  }

  g.scale.setScalar(scale);
  return _markDecor(g);
}

/**
 * Oversized antique brass spanner wrench visibly jammed between a mounted brake gear wheel
 * and the oak housing, paired with a taut belfry cable rising upward.
 */
export function buildJammedWrenchBrakeProp(sb) {
  const g = new Group();
  g.name = 'StoryJammedWrenchBrake';

  // Mounted iron/oak brake gear wheel seated on the gallery floor
  const gearWheel = new Mesh(new TorusGeometry(1.15, 0.18, 8, 18), sb.darkIron);
  gearWheel.position.set(0, 1.15, 0);
  const hub = new Mesh(new CylinderGeometry(0.28, 0.28, 0.46, 10), sb.agedBrass);
  hub.rotation.x = Math.PI * 0.5;
  hub.position.set(0, 1.15, 0);
  g.add(gearWheel, hub);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tooth = new Mesh(new BoxGeometry(0.32, 0.28, 0.36), sb.darkIron);
    tooth.position.set(Math.cos(a) * 1.28, 1.15 + Math.sin(a) * 1.28, 0);
    tooth.rotation.z = a;
    g.add(tooth);
  }
  const spokeA = new Mesh(new BoxGeometry(2.1, 0.16, 0.18), sb.darkIron);
  spokeA.position.set(0, 1.15, 0);
  const spokeB = new Mesh(new BoxGeometry(0.16, 2.1, 0.18), sb.darkIron);
  spokeB.position.set(0, 1.15, 0);
  const plinth = new Mesh(new BoxGeometry(2.6, 0.36, 0.9), sb.oakWood);
  plinth.position.set(0, 0.18, 0);
  g.add(spokeA, spokeB, plinth);

  // Heavy antique BRASS WRENCH wedged diagonally straight between two upper-front teeth!
  const wrench = new Group();
  wrench.position.set(0.75, 1.65, 0.22);
  wrench.rotation.z = -0.62;
  wrench.rotation.y = 0.22;
  const shaft = new Mesh(new BoxGeometry(2.1, 0.2, 0.14), sb.agedBrass);
  shaft.position.set(0.65, 0, 0);
  const grip = new Mesh(new CylinderGeometry(0.14, 0.14, 0.85, 8), sb.leather || sb.cedarWood);
  grip.rotation.z = Math.PI * 0.5;
  grip.position.set(1.42, 0, 0);
  const jawTop = new Mesh(new BoxGeometry(0.56, 0.16, 0.16), sb.agedBrass);
  jawTop.position.set(-0.46, 0.18, 0);
  const jawBot = new Mesh(new BoxGeometry(0.56, 0.16, 0.16), sb.agedBrass);
  jawBot.position.set(-0.46, -0.18, 0);
  const jawBack = new Mesh(new BoxGeometry(0.24, 0.52, 0.16), sb.agedBrass);
  jawBack.position.set(-0.24, 0, 0);
  wrench.add(shaft, grip, jawTop, jawBot, jawBack);
  g.add(wrench);

  // Taut iron belfry cable anchored from the brake drum rising toward the belfry roof
  const cable = new Mesh(new CylinderGeometry(0.045, 0.045, 12.0, 6), sb.darkIron);
  cable.position.set(-0.95, 7.1, 0);
  g.add(cable);

  return _markDecor(g);
}

/** Corked copper & leather watchmaker's oil can (optional subtle dark oil puddle). */
export function buildOilCan(sb, { tipped = false, withPuddle = false } = {}) {
  const g = new Group();
  g.name = 'StoryOilCan';

  const can = new Group();
  const body = new Mesh(new CylinderGeometry(0.22, 0.34, 0.42, 12), sb.agedBrass);
  body.position.y = 0.21;
  const collar = new Mesh(new CylinderGeometry(0.1, 0.16, 0.14, 10), sb.darkIron);
  collar.position.y = 0.46;
  const spout = new Mesh(new CylinderGeometry(0.025, 0.08, 0.62, 8), sb.agedBrass);
  spout.position.set(0.1, 0.78, 0);
  spout.rotation.z = -0.22;
  can.add(body, collar, spout);

  if (tipped) {
    can.rotation.z = Math.PI * 0.44;
    can.position.set(0, 0.28, 0);
  }
  g.add(can);

  if (withPuddle) {
    const puddleMat = new MeshStandardMaterial({
      color: 0x1c140e,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
    });
    const puddle = new Mesh(new CylinderGeometry(0.55, 0.55, 0.02, 12), puddleMat);
    puddle.position.set(0.45, 0.015, 0.05);
    g.add(puddle);
  }

  return _markDecor(g);
}

/** Warm leather-wrapped brass tea flask with cup lid and gently rising animated steam wisps. */
export function buildTeaFlask(sb) {
  const g = new Group();
  g.name = 'StoryTeaFlask';

  const body = new Mesh(new CylinderGeometry(0.24, 0.26, 0.92, 14), sb.terracottaPot || sb.leather);
  body.position.y = 0.46;
  const bandBot = new Mesh(new CylinderGeometry(0.268, 0.268, 0.08, 14), sb.agedBrass);
  bandBot.position.y = 0.14;
  const bandTop = new Mesh(new CylinderGeometry(0.248, 0.248, 0.08, 14), sb.agedBrass);
  bandTop.position.y = 0.74;
  const neck = new Mesh(new CylinderGeometry(0.18, 0.24, 0.16, 12), sb.agedBrass);
  neck.position.y = 0.98;
  // Open cup lid resting right beside the flask with warm amber tea glow
  const cup = new Mesh(new CylinderGeometry(0.22, 0.18, 0.24, 12), sb.agedBrass);
  cup.position.set(0.5, 0.12, 0.12);
  const teaMat = new MeshBasicMaterial({ color: 0xd68932 });
  const teaTop = new Mesh(new CylinderGeometry(0.19, 0.19, 0.02, 12), teaMat);
  teaTop.position.set(0.5, 0.24, 0.12);
  g.add(body, bandBot, bandTop, neck, cup, teaTop);

  // Subtle animated rising steam wisps
  const wisps = [];
  const steamMat = new MeshBasicMaterial({
    color: 0xfff8ea,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const wisp = new Mesh(new SphereGeometry(0.09 + i * 0.025, 8, 6), steamMat);
    wisp.position.set(0.5 + (i - 1) * 0.04, 0.38 + i * 0.28, 0.12);
    g.add(wisp);
    wisps.push({ mesh: wisp, baseY: 0.38, phase: i * 0.34 });
  }

  _markDecor(g);
  return {
    group: g,
    update(elapsedSec) {
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i];
        const t = (elapsedSec * 0.48 + w.phase) % 1;
        w.mesh.position.y = w.baseY + t * 0.95;
        w.mesh.position.x = 0.5 + Math.sin(elapsedSec * 2.2 + i * 1.9) * 0.07;
        const sc = 0.65 + t * 0.9;
        w.mesh.scale.setScalar(sc);
      }
    },
  };
}

/** Miniature brass 11:59 clock-face plaque reminding the player why the tower is silent. */
export function buildNoonDialPlaque(sb, { onStand = false } = {}) {
  const g = new Group();
  g.name = 'StoryNoonDialPlaque';

  const rim = new Mesh(new TorusGeometry(0.55, 0.07, 8, 22), sb.agedBrass);
  rim.position.set(0, onStand ? 1.05 : 0, 0);

  let faceMat;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f6eed8';
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#332418';
      ctx.lineWidth = 4;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46);
        ctx.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
        ctx.stroke();
      }
      // Hands frozen dramatically at 11:59
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(57, 30);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(59, 16);
      ctx.stroke();
      ctx.fillStyle = '#9e3828';
      ctx.beginPath();
      ctx.arc(64, 64, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    faceMat = new MeshBasicMaterial({ map: tex });
  } else {
    faceMat = new MeshBasicMaterial({ color: 0xf6eed8 });
  }
  const face = new Mesh(new CylinderGeometry(0.52, 0.52, 0.06, 20), faceMat);
  face.rotation.x = Math.PI * 0.5;
  face.position.set(0, onStand ? 1.05 : 0, 0);
  g.add(rim, face);

  if (onStand) {
    const post = new Mesh(new CylinderGeometry(0.055, 0.075, 0.55, 8), sb.darkIron);
    post.position.set(0, 0.3, 0);
    const foot = new Mesh(new CylinderGeometry(0.28, 0.34, 0.1, 12), sb.agedBrass);
    foot.position.set(0, 0.05, 0);
    g.add(post, foot);
  }
  return _markDecor(g);
}

/** Soft dusty boot-print trail decals curving across stones toward the next zone exit. */
export function buildFootprintTrail(points = []) {
  const g = new Group();
  g.name = 'StoryFootprintTrail';
  const printMat = new MeshBasicMaterial({
    color: 0x3b2c1f,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: DoubleSide,
  });
  for (let i = 0; i < points.length; i++) {
    const [x, y, z, yaw = 0] = points[i];
    const side = i % 2 === 0 ? -0.18 : 0.18;
    const sole = new Mesh(new CylinderGeometry(0.18, 0.16, 0.015, 10), printMat);
    sole.scale.set(1.55, 1, 0.85);
    sole.position.set(x, y + 0.018, z + side);
    sole.rotation.y = yaw;
    g.add(sole);
  }
  return _markDecor(g);
}

/** Small brass tapping mallet + broken escapement tooth wedge beside the Giant Dial gallery lever. */
export function buildClockToothMallet(sb) {
  const g = new Group();
  g.name = 'StoryClockToothMallet';

  const handle = new Mesh(new CylinderGeometry(0.05, 0.06, 1.35, 8), sb.oakWood);
  handle.rotation.z = Math.PI * 0.5;
  handle.position.set(0, 0.14, 0);
  const head = new Mesh(new CylinderGeometry(0.18, 0.18, 0.55, 12), sb.agedBrass);
  head.rotation.x = Math.PI * 0.5;
  head.position.set(-0.52, 0.18, 0);

  // Frozen broken escapement tooth resting beside it
  const tooth = new Mesh(new BoxGeometry(0.68, 0.28, 0.42), sb.darkIron);
  tooth.position.set(0.32, 0.14, 0.58);
  tooth.rotation.y = 0.42;
  g.add(handle, head, tooth);
  return _markDecor(g);
}

/** Cozy folded cloth cushion & curled silk nest tucked inside Zone I's open drawer. */
export function buildSilkNestCushion(sb) {
  const g = new Group();
  g.name = 'StorySilkNest';
  const cloth = new Mesh(new BoxGeometry(0.95, 0.14, 0.82), sb.velvetFelt || sb.cedarWood);
  cloth.position.y = 0.07;
  const silkMat = new MeshBasicMaterial({ color: 0xf4f9ff, transparent: true, opacity: 0.72 });
  const nest = new Mesh(new TorusGeometry(0.24, 0.045, 7, 16), silkMat);
  nest.rotation.x = Math.PI * 0.5;
  nest.position.y = 0.16;
  const thimble = new Mesh(new CylinderGeometry(0.12, 0.15, 0.22, 10), sb.agedBrass);
  thimble.position.set(0.62, 0.11, -0.18);
  g.add(cloth, nest, thimble);
  return _markDecor(g);
}

/** Subtle spilled glistening water puddle beside Zone II's tipped copper watering can. */
export function buildWaterSpillPuddle() {
  const mat = new MeshStandardMaterial({
    color: 0x6cb8cf,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const mesh = new Mesh(new CylinderGeometry(1.15, 1.15, 0.025, 16), mat);
  mesh.scale.set(1.25, 1, 0.85);
  return _markDecor(mesh);
}

/** Coiled belfry bell-rope & glowing silk guide cord for Zone IV's final ring lever. */
export function buildBellRopeCoil(sb) {
  const g = new Group();
  g.name = 'StoryBellRopeCoil';
  for (let i = 0; i < 3; i++) {
    const loop = new Mesh(new TorusGeometry(0.45 - i * 0.06, 0.055, 7, 16), sb.oakWood);
    loop.rotation.x = Math.PI * 0.5;
    loop.position.y = 0.06 + i * 0.085;
    g.add(loop);
  }
  const silkThread = new Mesh(
    new CylinderGeometry(0.018, 0.018, 3.8, 5),
    new MeshBasicMaterial({ color: 0xeefbff, transparent: true, opacity: 0.85 }),
  );
  silkThread.rotation.z = Math.PI * 0.5;
  silkThread.position.set(1.85, 0.65, -0.4);
  g.add(silkThread);
  return _markDecor(g);
}
