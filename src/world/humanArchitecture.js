import { BoxGeometry, CylinderGeometry, Group, Mesh, Vector3 } from 'three';

const _braceUp = new Vector3(0, 1, 0);
const _braceDir = new Vector3();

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
 * Heavy timber maintenance ladder grounded from `yBot` up to `yTop` with twin side rails
 * and evenly spaced rungs so every upper shelf/gallery has believable human access.
 */
export function addTimberLadder(
  decorGroup,
  sb,
  { x, z, yBot, yTop, facing = 'z', width = 2.2, matKey = 'oakWood', rungMatKey = 'agedBrass', rotY = 0 } = {},
) {
  const height = Math.max(0.5, yTop - yBot);
  const g = new Group();
  g.name = 'HumanTimberLadder';
  const railMat = sb[matKey] || sb.oakWood;
  const rungMat = sb[rungMatKey] || sb.agedBrass;

  const railGeo = new BoxGeometry(0.24, height + 1.2, 0.24);
  for (const side of [-1, 1]) {
    const rail = new Mesh(railGeo, railMat);
    rail.position.set(side * (width * 0.5), height * 0.5 + 0.55, 0);
    g.add(rail);
  }
  const rungCount = Math.max(3, Math.floor(height / 1.15));
  const rungGeo = new CylinderGeometry(0.085, 0.085, width, 8);
  for (let i = 0; i < rungCount; i++) {
    const ry = ((i + 0.65) / (rungCount + 0.3)) * height;
    const rung = new Mesh(rungGeo, rungMat);
    rung.rotation.z = Math.PI * 0.5;
    rung.position.set(0, ry, 0);
    g.add(rung);
  }
  g.position.set(x, yBot, z);
  g.rotation.y = rotY !== 0 ? rotY : facing === 'x' ? Math.PI * 0.5 : 0;
  decorGroup.add(_markDecor(g));
  return g;
}

/**
 * Stepped human-scale wooden staircase with side stringers, vertical support posts,
 * flat treads (optionally registered as walkable colliders!), and a side handrail.
 */
export function addTimberStaircase(
  builder,
  decorGroup,
  sb,
  {
    xStart,
    zStart,
    yBot,
    yTop,
    dir = 'x',
    length = 8.0,
    width = 3.2,
    steps = 7,
    matKey = 'oakWood',
    withRail = true,
  } = {},
) {
  const mat = sb[matKey] || sb.oakWood;
  const rise = yTop - yBot;
  const stepRise = rise / steps;
  const stepRun = length / steps;

  const g = new Group();
  g.name = 'HumanTimberStaircase';

  for (let i = 0; i < steps; i++) {
    const t = i + 0.5;
    const ty = yBot + (i + 1) * stepRise - stepRise * 0.5;
    const offset = t * stepRun;
    const sx = dir === 'x' ? xStart + offset : dir === '-x' ? xStart - offset : xStart;
    const sz = dir === 'z' ? zStart + offset : dir === '-z' ? zStart - offset : zStart;
    const bw = dir === 'x' || dir === '-x' ? stepRun + 0.16 : width;
    const bd = dir === 'z' || dir === '-z' ? stepRun + 0.16 : width;

    // Register each tread as a genuine walkable step (matching exact visible box!)
    builder.addBox(sx, ty, sz, bw, stepRise * 0.92, bd, matKey, true, { noEdgeWrap: true }, false);
  }

  // Twin sloped decorative side stringers & vertical under-posts grounding the flight cleanly
  const slopeLen = Math.hypot(length, rise);
  const slopeAng = Math.atan2(rise, length);
  const midOff = length * 0.5;
  const midY = (yBot + yTop) * 0.5 - 0.18;

  for (const side of [-1, 1]) {
    const stringer = new Mesh(new BoxGeometry(slopeLen, 0.36, 0.22), mat);
    if (dir === 'x' || dir === '-x') {
      stringer.position.set(xStart + (dir === 'x' ? midOff : -midOff), midY, zStart + side * (width * 0.5 + 0.1));
      stringer.rotation.z = dir === 'x' ? slopeAng : -slopeAng;
    } else {
      stringer.position.set(xStart + side * (width * 0.5 + 0.1), midY, zStart + (dir === 'z' ? midOff : -midOff));
      stringer.rotation.y = Math.PI * 0.5;
      stringer.rotation.z = dir === 'z' ? -slopeAng : slopeAng;
    }
    g.add(stringer);
  }

  if (withRail) {
    const rail = new Mesh(new BoxGeometry(slopeLen, 0.16, 0.16), sb.agedBrass || mat);
    const rx = dir === 'x' || dir === '-x' ? xStart + (dir === 'x' ? midOff : -midOff) : xStart + width * 0.5 + 0.1;
    const rz = dir === 'z' || dir === '-z' ? zStart + (dir === 'z' ? midOff : -midOff) : zStart + width * 0.5 + 0.1;
    rail.position.set(rx, midY + 1.85, rz);
    if (dir === 'x' || dir === '-x') {
      rail.rotation.z = dir === 'x' ? slopeAng : -slopeAng;
    } else {
      rail.rotation.y = Math.PI * 0.5;
      rail.rotation.z = dir === 'z' ? -slopeAng : slopeAng;
    }
    g.add(rail);

    for (const frac of [0.1, 0.5, 0.9]) {
      const post = new Mesh(new BoxGeometry(0.18, 1.9, 0.18), mat);
      const pOff = frac * length;
      const py = yBot + frac * rise + 0.9;
      if (dir === 'x' || dir === '-x') {
        post.position.set(xStart + (dir === 'x' ? pOff : -pOff), py, zStart + width * 0.5 + 0.1);
      } else {
        post.position.set(xStart + width * 0.5 + 0.1, py, zStart + (dir === 'z' ? pOff : -pOff));
      }
      g.add(post);
    }
  }

  decorGroup.add(_markDecor(g));
  return g;
}

/** Structural vertical support column grounding a raised platform down to the floor/lower deck. */
export function addSupportPost(decorGroup, sb, { x, z, yBot, yTop, size = 0.72, matKey = 'oakWood' } = {}) {
  const h = Math.max(0.2, yTop - yBot);
  const mat = sb[matKey] || sb.oakWood;
  const g = new Group();
  const post = new Mesh(new BoxGeometry(size, h, size), mat);
  post.position.set(x, yBot + h * 0.5, z);
  const plinth = new Mesh(new BoxGeometry(size * 1.28, 0.36, size * 1.28), sb.darkIron || mat);
  plinth.position.set(x, yBot + 0.18, z);
  g.add(post, plinth);
  decorGroup.add(_markDecor(g));
  return g;
}

/** Diagonal knee-brace / corbel anchoring cantilevered catwalks, bridges, and shelves to walls or posts. */
export function addKneeBrace(decorGroup, sb, { x1, y1, z1, x2, y2, z2, thick = 0.42, matKey = 'oakWood' } = {}) {
  const mat = sb[matKey] || sb.oakWood;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const len = Math.max(0.2, Math.hypot(dx, dy, dz));
  const mesh = new Mesh(new BoxGeometry(thick, len, thick), mat);
  mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
  _braceDir.set(dx / len, dy / len, dz / len);
  mesh.quaternion.setFromUnitVectors(_braceUp, _braceDir);
  decorGroup.add(_markDecor(mesh));
  return mesh;
}

/** Human waist-high wooden or iron safety guardrail along an open catwalk or platform edge. */
export function addGuardRail(
  decorGroup,
  sb,
  { x, y, z, length = 12, axis = 'x', height = 1.65, postSpacing = 4.2, matKey = 'oakWood' } = {},
) {
  const g = new Group();
  g.name = 'HumanGuardRail';
  const mat = sb[matKey] || sb.oakWood;
  const railGeo =
    axis === 'x' ? new BoxGeometry(length, 0.16, 0.18) : new BoxGeometry(0.18, 0.16, length);
  const topRail = new Mesh(railGeo, mat);
  topRail.position.set(x, y + height, z);
  const midRail = new Mesh(railGeo, mat);
  midRail.scale.set(1, 0.65, 1);
  midRail.position.set(x, y + height * 0.52, z);
  g.add(topRail, midRail);

  const count = Math.max(2, Math.round(length / postSpacing) + 1);
  const postGeo = new BoxGeometry(0.22, height + 0.1, 0.22);
  for (let i = 0; i < count; i++) {
    const off = -length * 0.5 + (i / (count - 1)) * length;
    const post = new Mesh(postGeo, mat);
    if (axis === 'x') post.position.set(x + off, y + height * 0.5, z);
    else post.position.set(x, y + height * 0.5, z + off);
    g.add(post);
  }
  decorGroup.add(_markDecor(g));
  return g;
}

/** Heavy oak & iron arched entrance doorway mounted flush on a room wall showing how the clockmaker entered. */
export function addHumanDoorway(
  decorGroup,
  sb,
  { x, y = 0, z, width = 5.4, height = 9.2, facing = 'x', matKey = 'oakWood' } = {},
) {
  const g = new Group();
  g.name = 'HumanEntranceDoorway';
  const door = new Mesh(new BoxGeometry(width, height, 0.36), sb[matKey] || sb.oakWood);
  door.position.set(0, height * 0.5, 0);
  const frameL = new Mesh(new BoxGeometry(0.65, height + 0.5, 0.68), sb.darkIron || sb.cedarWood);
  frameL.position.set(-width * 0.5 - 0.18, height * 0.5 + 0.1, 0.08);
  const frameR = new Mesh(new BoxGeometry(0.65, height + 0.5, 0.68), sb.darkIron || sb.cedarWood);
  frameR.position.set(width * 0.5 + 0.18, height * 0.5 + 0.1, 0.08);
  const lintel = new Mesh(new BoxGeometry(width + 1.4, 0.72, 0.76), sb.darkIron || sb.cedarWood);
  lintel.position.set(0, height + 0.32, 0.1);
  // Horizontal iron strap hinges & brass ring handle
  for (const hy of [height * 0.25, height * 0.72]) {
    const strap = new Mesh(new BoxGeometry(width * 0.88, 0.26, 0.44), sb.darkIron);
    strap.position.set(0, hy, 0.06);
    g.add(strap);
  }
  const handle = new Mesh(new CylinderGeometry(0.24, 0.24, 0.26, 12), sb.agedBrass);
  handle.rotation.x = Math.PI * 0.5;
  handle.position.set(width * 0.32, height * 0.42, 0.34);
  g.add(door, frameL, frameR, lintel, handle);

  g.position.set(x, y, z);
  g.rotation.y = facing === 'x' ? Math.PI * 0.5 : facing === '-x' ? -Math.PI * 0.5 : 0;
  decorGroup.add(_markDecor(g));
  return g;
}

/** Overhead beam & dual taut iron hoist ropes physically suspending a lift platform. */
export function addHoistRig(decorGroup, sb, { x, z, platformY, ceilingY, width = 4.6 } = {}) {
  const g = new Group();
  g.name = 'HumanHoistRig';
  const beam = new Mesh(new BoxGeometry(width + 2.4, 0.65, 0.65), sb.oakWood);
  beam.position.set(x, ceilingY - 0.32, z);
  g.add(beam);

  const ropeH = Math.max(0.5, ceilingY - platformY);
  const ropeGeo = new CylinderGeometry(0.06, 0.06, ropeH, 6);
  for (const side of [-1, 1]) {
    const rope = new Mesh(ropeGeo, sb.darkIron);
    rope.position.set(x + side * (width * 0.46), platformY + ropeH * 0.5, z);
    const sheave = new Mesh(new CylinderGeometry(0.38, 0.38, 0.26, 12), sb.agedBrass);
    sheave.rotation.x = Math.PI * 0.5;
    sheave.position.set(x + side * (width * 0.46), ceilingY - 0.68, z);
    g.add(rope, sheave);
  }
  decorGroup.add(_markDecor(g));
  return g;
}
