import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import {
  addInkEdges,
  applyWorldBoxUVs,
  applyWorldCylUVs,
  getWatercolorTextures,
  seatOnSurface,
} from '../render/watercolorToolkit.js';

export const DEFAULT_TILE_SCALES = Object.freeze({
  oakWood: 5.8,
  cedarWood: 4.4,
  paintedPlaster: 11.5,
  agedBrass: 3.8,
  darkIron: 4.0,
  leather: 4.8,
  velvetFelt: 3.4,
  porcelain: 4.2,
  terracottaPot: 3.6,
  terracottaShingle: 4.2,
  sageTimber: 4.6,
  weatheredStone: 5.2,
  parchment: 4.4,
});

/**
 * Shared builder helpers for Zones II–IV so every zone follows the exact same
 * world-UV tiling, ink-edge styling, collision registration, seating, and
 * camera-occlusion discipline as Zone I.
 */
export function createZoneBuilder({ root, decorGroup, collisionWorld, sb, tileScales = DEFAULT_TILE_SCALES }) {
  const walkables = [];
  const movingParts = [];
  const rotatingPivots = [];
  const seatedProps = [];
  const meshColliders = new Map();
  const _tmpBox3 = new Box3();

  function markNoOcclude(obj) {
    if (obj) {
      obj.userData = obj.userData || {};
      obj.userData.noCameraOcclude = true;
    }
    return obj;
  }

  function addBox(x, y, z, w, h, d, matKey = 'oakWood', walkable = true, boxOpts = null, ink = true) {
    const mat = sb[matKey] || sb.oakWood;
    const geo = new BoxGeometry(w, h, d);
    if (matKey !== 'parchmentBlueprint' && matKey !== 'windowGlass' && matKey !== 'oilGlass') {
      applyWorldBoxUVs(geo, w, h, d, tileScales[matKey] || 4.8);
    }
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    const noOcc = Boolean(boxOpts && boxOpts.noCameraOcclude);
    if (noOcc) markNoOcclude(mesh);
    if (ink && walkable && Math.max(w, d) < 42 && !(boxOpts && boxOpts.noEdgeWrap)) {
      markNoOcclude(addInkEdges(mesh, 32, 0.32));
    }
    (walkable ? root : decorGroup).add(mesh);
    if (walkable) {
      const surfaceMaterial =
        matKey === 'agedBrass' || matKey === 'darkIron'
          ? 'brass'
          : matKey === 'weatheredStone'
            ? 'stone'
            : 'wood';
      const col = collisionWorld.addBox({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        climbable: true,
        surfaceMaterial,
        mesh,
        ...(boxOpts || {}),
      });
      meshColliders.set(mesh, [col]);
      if (!noOcc) collisionWorld.cameraOccluders.push(mesh);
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
      applyWorldCylUVs(geo, Math.max(rTop, rBot), h, tileScales[matKey] || 3.8, matKey === 'porcelain');
    }
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (noCameraOcclude) markNoOcclude(mesh);
    (walkable ? root : decorGroup).add(mesh);
    if (walkable) {
      const matName =
        matKey === 'agedBrass' || matKey === 'darkIron'
          ? 'brass'
          : matKey === 'weatheredStone'
            ? 'stone'
            : 'wood';
      const isTapered = Math.abs(rTop - rBot) > 0.22;
      const tiers = isTapered ? Math.max(3, Math.min(7, Math.round(h * 1.4))) : 1;
      const tierH = h / tiers;
      const yStart = y - h * 0.5;
      const cols = [];
      for (let t = 0; t < tiers; t++) {
        const frac = tiers === 1 ? 0.5 : (t + 0.5) / tiers;
        const r = rBot + (rTop - rBot) * frac;
        if (r < 0.14) continue;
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
      if (!noCameraOcclude) collisionWorld.cameraOccluders.push(mesh);
      walkables.push(mesh);
    }
    return mesh;
  }

  function addMovingBox(parent, x, y, z, w, h, d, matKey = 'agedBrass') {
    const mat = sb[matKey] || sb.agedBrass;
    const geo = new BoxGeometry(w, h, d);
    applyWorldBoxUVs(geo, w, h, d, tileScales[matKey] || 4.0);
    const mesh = new Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.userData.isMovingSurface = true;
    mesh.userData.prevMatrixWorld = mesh.matrixWorld.clone();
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
      surfaceMaterial: matKey === 'agedBrass' || matKey === 'darkIron' ? 'brass' : 'wood',
      isMovingSurface: true,
      mesh,
    });
    movingParts.push({ mesh, colBox });
    walkables.push(mesh);
    return mesh;
  }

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
    if (name) seatedProps.push({ name, mesh, expectedSupportY: surfaceY });
    return mesh;
  }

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

  function addWalkableGear(gx, gy, gz, radius, teethCount, speed, { axis = 'z', matKey = 'agedBrass', rimMatKey = null, thickness = 0.72 } = {}) {
    const gPivot = new Group();
    gPivot.position.set(gx, gy, gz);
    root.add(gPivot);

    const rMat = sb[rimMatKey || matKey] || sb.agedBrass;
    const hub = new Mesh(new CylinderGeometry(radius * 0.24, radius * 0.24, thickness * 1.15, 14), sb.darkIron);
    const rim = new Mesh(new TorusGeometry(radius, Math.max(0.18, radius * 0.085), 8, 22), rMat);
    const spokeA = new Mesh(new BoxGeometry(radius * 1.9, Math.max(0.24, radius * 0.09), thickness * 0.42), rMat);
    const spokeB = new Mesh(new BoxGeometry(Math.max(0.24, radius * 0.09), radius * 1.9, thickness * 0.42), rMat);

    if (axis === 'y') {
      rim.rotation.x = Math.PI * 0.5;
      spokeA.rotation.x = Math.PI * 0.5;
      spokeB.rotation.x = Math.PI * 0.5;
      const deck = addMovingBox(gPivot, 0, 0, 0, radius * 1.5, thickness * 0.5, radius * 1.5, matKey);
      deck.visible = false;
    } else if (axis === 'x') {
      hub.rotation.z = Math.PI * 0.5;
      rim.rotation.y = Math.PI * 0.5;
      spokeA.rotation.y = Math.PI * 0.5;
      spokeB.rotation.y = Math.PI * 0.5;
    } else {
      hub.rotation.x = Math.PI * 0.5;
    }
    gPivot.add(hub, rim, spokeA, spokeB);

    for (let i = 0; i < teethCount; i++) {
      const ang = (i / teethCount) * Math.PI * 2;
      if (axis === 'y') {
        const tooth = addMovingBox(
          gPivot,
          Math.cos(ang) * radius,
          0,
          Math.sin(ang) * radius,
          0.95,
          thickness * 0.72,
          1.35,
          matKey,
        );
        tooth.rotation.y = -ang;
      } else if (axis === 'x') {
        const tooth = addMovingBox(
          gPivot,
          0,
          Math.sin(ang) * radius,
          Math.cos(ang) * radius,
          thickness,
          0.62,
          1.05,
          matKey,
        );
        tooth.rotation.x = -ang;
      } else {
        const tooth = addMovingBox(
          gPivot,
          Math.cos(ang) * radius,
          Math.sin(ang) * radius,
          0,
          Math.min(1.3, radius * 0.36),
          0.62,
          thickness * 1.25,
          matKey,
        );
        tooth.rotation.z = ang;
      }
    }
    rotatingPivots.push({ pivot: gPivot, axis, speed });
    return gPivot;
  }

  function stepMovingParts(dt) {
    for (let i = 0; i < movingParts.length; i++) {
      movingParts[i].mesh.userData.prevMatrixWorld.copy(movingParts[i].mesh.matrixWorld);
    }
    for (let i = 0; i < rotatingPivots.length; i++) {
      const rp = rotatingPivots[i];
      rp.pivot.rotation[rp.axis] += (rp.speedMult !== undefined ? rp.speed * rp.speedMult : rp.speed) * dt;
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
  }

  return {
    walkables,
    movingParts,
    rotatingPivots,
    seatedProps,
    meshColliders,
    markNoOcclude,
    addBox,
    addCyl,
    addMovingBox,
    addInvisibleBox,
    addInvisibleCyl,
    seatProp,
    placeSculptedProp,
    addWalkableGear,
    stepMovingParts,
  };
}

/**
 * Pure airtight room enclosure helper reusable across every zone.
 * Allows passing past the exit face ONLY when `isExitOpen` and `isInsidePortal(pos)` hold.
 */
export function enforceBoxEnclosure({
  spider,
  grappleSystem,
  bounds,
  exitFace = 'maxX',
  exitOpen = false,
  isInsidePortal = null,
}) {
  if (!spider || !spider.pos || !bounds) return false;
  const sp = spider.pos;
  let clamped = false;
  const allowExit = Boolean(exitOpen && typeof isInsidePortal === 'function' && isInsidePortal(sp));

  if (sp.x < bounds.minX && !(exitFace === 'minX' && allowExit)) {
    sp.x = bounds.minX;
    if (spider.vel && spider.vel.x < 0) spider.vel.x = 0;
    clamped = true;
  } else if (sp.x > bounds.maxX && !(exitFace === 'maxX' && allowExit)) {
    sp.x = bounds.maxX;
    if (spider.vel && spider.vel.x > 0) spider.vel.x = 0;
    clamped = true;
  }

  if (sp.z < bounds.minZ && !(exitFace === 'minZ' && allowExit)) {
    sp.z = bounds.minZ;
    if (spider.vel && spider.vel.z < 0) spider.vel.z = 0;
    clamped = true;
  } else if (sp.z > bounds.maxZ && !(exitFace === 'maxZ' && allowExit)) {
    sp.z = bounds.maxZ;
    if (spider.vel && spider.vel.z > 0) spider.vel.z = 0;
    clamped = true;
  }

  if (sp.y < bounds.minY && !(exitFace === 'minY' && allowExit)) {
    sp.y = bounds.minY;
    if (spider.vel && spider.vel.y < 0) spider.vel.y = 0;
    clamped = true;
  } else if (sp.y > bounds.maxY && !(exitFace === 'maxY' && allowExit)) {
    sp.y = bounds.maxY;
    if (spider.vel && spider.vel.y > 0) spider.vel.y = 0;
    clamped = true;
  }

  if (clamped && spider.isSwinging && grappleSystem && typeof grappleSystem.detach === 'function') {
    grappleSystem.detach();
  }
  return clamped;
}

/**
 * Creates a shimmering rising updraft column visual (translucent air ribbon + rising motes)
 * paired with a physics volume `{ x, z, radius, minY, maxY, liftAccel, driftX, driftZ }`.
 */
export function createWindDraftColumn({
  x,
  z,
  radius = 3.2,
  minY = 0,
  maxY = 24,
  color = 0xfff3d4,
  particleCount = 34,
  liftAccel = 28,
  driftX = 0,
  driftZ = 0,
}) {
  const tex = getWatercolorTextures();
  const group = new Group();
  group.name = 'WindDraftColumn';
  group.position.set(x, 0, z);
  group.userData.noCameraOcclude = true;

  const h = maxY - minY;
  const tubeMat = new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.1,
    side: DoubleSide,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const shell = new Mesh(new CylinderGeometry(radius * 0.92, radius * 0.68, h, 16, 1, true), tubeMat);
  shell.position.y = minY + h * 0.5;
  shell.userData.noCameraOcclude = true;
  shell.raycast = () => {};
  group.add(shell);

  const positions = new Float32Array(particleCount * 3);
  const angles = new Float32Array(particleCount);
  const speeds = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    const a = (i / particleCount) * Math.PI * 2;
    angles[i] = a;
    speeds[i] = 4.2 + (i % 5) * 1.1;
    const r = radius * (0.35 + ((i * 37) % 100) / 160);
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = minY + (i / particleCount) * h;
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new BufferGeometry();
  const attr = new BufferAttribute(positions, 3);
  geo.setAttribute('position', attr);
  const pMat = new PointsMaterial({
    map: tex.mote,
    color,
    size: 0.55,
    transparent: true,
    opacity: 0.68,
    blending: AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new Points(geo, pMat);
  pts.userData.noCameraOcclude = true;
  pts.frustumCulled = false;
  group.add(pts);

  let active = true;
  let elapsed = 0;
  const volume = { x, z, radius, minY, maxY, liftAccel, driftX, driftZ, active: true };

  return {
    group,
    volume,
    setActive(flag) {
      active = Boolean(flag);
      volume.active = active;
      group.visible = active;
    },
    update(dt) {
      if (!active) return;
      elapsed += Math.min(dt, 0.05);
      tubeMat.opacity = 0.085 + Math.sin(elapsed * 2.4) * 0.025;
      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        let y = positions[i3 + 1] + speeds[i] * dt;
        if (y > maxY) y = minY + (y - maxY);
        const swirl = angles[i] + elapsed * 1.6 + y * 0.14;
        const r = radius * (0.35 + ((i * 37) % 100) / 160);
        positions[i3] = Math.cos(swirl) * r;
        positions[i3 + 1] = y;
        positions[i3 + 2] = Math.sin(swirl) * r;
      }
      attr.needsUpdate = true;
    },
  };
}

/**
 * Pure helper applying updraft wind forces to Spindle when airborne or swinging.
 */
export function applyWindDraftForces(spider, drafts, dt) {
  if (!spider || !spider.pos || !spider.vel || !Array.isArray(drafts) || drafts.length === 0) {
    return false;
  }
  if (spider.grounded && !spider.isSwinging) return false;
  let pushed = false;
  const p = spider.pos;
  for (let i = 0; i < drafts.length; i++) {
    const v = drafts[i].volume || drafts[i];
    if (!v || v.active === false) continue;
    if (p.y < v.minY || p.y > v.maxY) continue;
    const dx = p.x - v.x;
    const dz = p.z - v.z;
    const distSq = dx * dx + dz * dz;
    const r = v.radius || 3.0;
    if (distSq <= r * r) {
      const falloff = 1 - Math.sqrt(distSq) / (r * 1.25);
      spider.vel.y = Math.min(13.5, spider.vel.y + (v.liftAccel || 26) * falloff * dt);
      if (v.driftX) spider.vel.x += v.driftX * falloff * dt;
      if (v.driftZ) spider.vel.z += v.driftZ * falloff * dt;
      pushed = true;
    }
  }
  return pushed;
}

/** Cleanly disposes a world root group and removes it from the scene (preserving shared cached textures/materials). */
export function disposeWorldRoot(root, scene, sharedMaterials = null) {
  if (!root) return;
  const sharedSet = new Set();
  if (sharedMaterials) {
    for (const val of Object.values(sharedMaterials)) {
      if (val) sharedSet.add(val);
    }
  }
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material && !Array.isArray(obj.material) && !sharedSet.has(obj.material)) {
      if (obj.material.isShaderMaterial || obj.material.isPointsMaterial || obj.material.isMeshBasicMaterial) {
        if (typeof obj.material.dispose === 'function') obj.material.dispose();
      }
    }
  });
  if (scene) scene.remove(root);
}

/** Helper to tint a stone/timber/brass color lightly for distant atmospheric depth. */
export function makeTintedColor(hex, mixHex = 0xa8c2d8, amount = 0.25) {
  return new Color(hex).lerp(new Color(mixHex), amount);
}

export const SHARED_ZERO_VEC = new Vector3(0, 0, 0);
