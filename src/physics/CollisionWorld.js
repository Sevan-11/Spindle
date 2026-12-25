import { Box3, Matrix3, Mesh, Raycaster, Vector3 } from 'three';

const _silkSampleA = new Vector3();
const _silkSampleB = new Vector3();
const _obbOrig = new Vector3();
const _obbDir = new Vector3();
const _obbLocal = new Vector3();
const _obbNormal = new Vector3();
const _obbDown = new Vector3(0, -1, 0);
const _meshRayOrigin = new Vector3();
const _meshBroadBox = new Box3();
const _meshNormMat = new Matrix3();
const _meshWorldNormal = new Vector3();
const _meshRaycaster = new Raycaster();
const _meshHits = [];
const _horizDirs = [
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
  new Vector3(Math.SQRT1_2, 0, Math.SQRT1_2),
  new Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2),
  new Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2),
  new Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2),
];

/**
 * Spatial-hash accelerated collision world supporting exact AABBs, oriented boxes (OBBs),
 * analytical tapered cylinders/frustums, triangle-exact mesh colliders, rotating clockwork
 * gears, and catenary silk bridges.
 */
export class CollisionWorld {
  constructor() {
    this.boxes = [];
    this.orientedBoxes = [];
    this.cylinders = [];
    this.meshColliders = [];
    this.gears = [];
    this.silkBridges = [];
    this.anchorPins = [];
    this.grappleHooks = [];
    this.checkpoints = [];
    this.cameraOccluders = [];
    this.shaftBounds = {
      minX: -140,
      maxX: 140,
      minZ: -140,
      maxZ: 140,
      abyssY: -24,
    };
    this.cellSize = 12;
    this.spatialGrid = new Map();
    this._queryStamp = 0;
    this._queryResult = [];
    this.tetherLevers = [];
    this.worldChunks = [];
  }

  addTetherLever(lever) {
    this.tetherLevers.push(lever);
    return lever;
  }

  addChunk(chunk) {
    this.worldChunks.push(chunk);
    return chunk;
  }

  updateChunkCulling(playerPos) {
    for (let idx = 0; idx < this.worldChunks.length; idx++) {
      const chunk = this.worldChunks[idx];
      const dx = playerPos.x - chunk.center.x;
      const dy = playerPos.y - chunk.center.y;
      const dz = playerPos.z - chunk.center.z;
      const dist = Math.hypot(dx, dy, dz);
      const shouldShow = dist <= chunk.radius + 78;
      if (chunk.group && chunk.group.visible !== shouldShow) {
        chunk.group.visible = shouldShow;
      }
      const colliderActive = dist <= chunk.radius + 38;
      if (chunk.boxes) {
        for (let b = 0; b < chunk.boxes.length; b++) {
          chunk.boxes[b].chunkCulled = !colliderActive;
        }
      }
    }
  }

  addBox(box) {
    const isClimbable = box.climbable !== false;
    box.climbable = isClimbable;
    box.surfaceMaterial = box.surfaceMaterial || (isClimbable ? 'timber' : 'oiled_iron');
    box.userData = {
      ...(box.userData || {}),
      climbable: isClimbable,
      surfaceMaterial: box.surfaceMaterial,
    };
    box._qStamp = 0;
    this.boxes.push(box);
    this._insertBoxToGrid(box);
    return box;
  }

  addOrientedBox(
    mesh,
    { halfW, halfH, halfD, climbable = true, surfaceMaterial = 'leather', ...rest } = {},
  ) {
    mesh.updateMatrixWorld(true);
    const invMatrixWorld = mesh.matrixWorld.clone().invert();
    const normalMatrix = new Matrix3().getNormalMatrix(mesh.matrixWorld);
    const obb = {
      mesh,
      halfW,
      halfH,
      halfD,
      matrixWorld: mesh.matrixWorld.clone(),
      invMatrixWorld,
      normalMatrix,
      climbable: climbable !== false,
      surfaceMaterial,
      userData: {
        climbable: climbable !== false,
        surfaceMaterial,
      },
      ...rest,
    };
    this.orientedBoxes.push(obb);
    return obb;
  }

  /**
   * Registers an exact analytical vertical cylinder or tapered cone-frustum collider.
   * Zero square corners, zero stepped tiers — smooth circular collision at every height.
   */
  addCylinder({
    cx,
    cz,
    minY,
    maxY,
    rBot,
    rTop = rBot,
    climbable = true,
    surfaceMaterial = 'brass',
    mesh = null,
    noCameraOcclude = false,
    ...rest
  }) {
    const cyl = {
      cx,
      cz,
      minY,
      maxY,
      rBot: Math.max(0.01, rBot),
      rTop: Math.max(0.01, rTop),
      climbable: climbable !== false,
      surfaceMaterial,
      mesh,
      noCameraOcclude: Boolean(noCameraOcclude),
      userData: {
        climbable: climbable !== false,
        surfaceMaterial,
      },
      ...rest,
    };
    this.cylinders.push(cyl);
    return cyl;
  }

  _cylinderRadiusAtY(cyl, y) {
    const h = Math.max(1e-6, cyl.maxY - cyl.minY);
    const t = Math.max(0, Math.min(1, (y - cyl.minY) / h));
    return cyl.rBot + (cyl.rTop - cyl.rBot) * t;
  }

  _raycastCylinder(cyl, origin, dir, maxDist, padding = 0) {
    const h = cyl.maxY - cyl.minY;
    if (h <= 1e-6) return null;
    const rBot = cyl.rBot + padding;
    const rTop = cyl.rTop + padding;
    const maxR = Math.max(rBot, rTop);
    const minY = cyl.minY - padding;
    const maxY = cyl.maxY + padding;
    const effH = Math.max(1e-6, maxY - minY);

    // Quick AABB rejection
    const ox = origin.x - cyl.cx;
    const oz = origin.z - cyl.cz;
    if (
      !this._intersectSlabs(
        ox,
        origin.y,
        oz,
        dir.x,
        dir.y,
        dir.z,
        -maxR,
        maxR,
        minY,
        maxY,
        -maxR,
        maxR,
        maxDist,
      )
    ) {
      return null;
    }

    let bestT = maxDist + 1e-9;
    let bestNx = 0;
    let bestNy = 0;
    let bestNz = 0;
    let found = false;

    // 1. Top circular cap (y = maxY)
    if (Math.abs(dir.y) > 1e-8) {
      const tTop = (maxY - origin.y) / dir.y;
      if (tTop >= 0 && tTop < bestT) {
        const hx = ox + dir.x * tTop;
        const hz = oz + dir.z * tTop;
        if (hx * hx + hz * hz <= rTop * rTop) {
          bestT = tTop;
          bestNx = 0;
          bestNy = 1;
          bestNz = 0;
          found = true;
        }
      }
      // 2. Bottom circular cap (y = minY)
      const tBot = (minY - origin.y) / dir.y;
      if (tBot >= 0 && tBot < bestT) {
        const hx = ox + dir.x * tBot;
        const hz = oz + dir.z * tBot;
        if (hx * hx + hz * hz <= rBot * rBot) {
          bestT = tBot;
          bestNx = 0;
          bestNy = -1;
          bestNz = 0;
          found = true;
        }
      }
    }

    // 3. Exact curved lateral surface: (ox + t*dx)^2 + (oz + t*dz)^2 = (rBot + k*(oy + t*dy - minY))^2
    const k = (rTop - rBot) / effH;
    const r0 = rBot + k * (origin.y - minY);
    const dr = k * dir.y;
    const a = dir.x * dir.x + dir.z * dir.z - dr * dr;
    const b = 2 * (ox * dir.x + oz * dir.z - r0 * dr);
    const c = ox * ox + oz * oz - r0 * r0;

    const trySideT = (tSide) => {
      if (tSide < 0 || tSide >= bestT) return;
      const hy = origin.y + dir.y * tSide;
      if (hy < minY || hy > maxY) return;
      const hx = ox + dir.x * tSide;
      const hz = oz + dir.z * tSide;
      const rAtH = Math.max(1e-5, rBot + k * (hy - minY));
      let nx = hx / rAtH;
      let ny = -k;
      let nz = hz / rAtH;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
      bestT = tSide;
      bestNx = nx;
      bestNy = ny;
      bestNz = nz;
      found = true;
    };

    if (Math.abs(a) < 1e-8) {
      if (Math.abs(b) > 1e-8) {
        trySideT(-c / b);
      }
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sqrtD = Math.sqrt(disc);
        const inv2a = 0.5 / a;
        trySideT((-b - sqrtD) * inv2a);
        trySideT((-b + sqrtD) * inv2a);
      }
    }

    if (!found || bestT > maxDist) return null;
    return {
      distance: bestT,
      point: new Vector3(
        origin.x + dir.x * bestT,
        origin.y + dir.y * bestT,
        origin.z + dir.z * bestT,
      ),
      normal: new Vector3(bestNx, bestNy, bestNz),
      type: 'cylinder',
      ref: cyl,
      climbable: cyl.climbable,
      surfaceMaterial: cyl.surfaceMaterial,
      userData: cyl.userData,
    };
  }

  /**
   * Registers an exact triangle-mesh collider derived directly from a visible Object3D
   * (hero GLBs, sculpted props, curved arches). Broadphase Box3 skips distant queries in ~10ns.
   */
  addMeshCollider(
    rootObject,
    { climbable = true, surfaceMaterial = 'brass', noCameraOcclude = false, ...rest } = {},
  ) {
    const entry = {
      root: rootObject,
      meshes: [],
      bounds: new Box3(),
      climbable: climbable !== false,
      surfaceMaterial,
      noCameraOcclude: Boolean(noCameraOcclude),
      userData: {
        climbable: climbable !== false,
        surfaceMaterial,
      },
      ...rest,
    };
    this.refreshMeshCollider(entry);
    this.meshColliders.push(entry);
    return entry;
  }

  /** Re-collects visible meshes and recomputes world-space broadphase bounds after GLB swap/move. */
  refreshMeshCollider(entry) {
    if (!entry || !entry.root) return;
    entry.root.updateMatrixWorld(true);
    entry.meshes.length = 0;
    entry.bounds.makeEmpty();
    entry.root.traverse((child) => {
      if (!child || !child.isMesh || !child.geometry) return;
      if (child.userData && child.userData.noCollision) return;
      if (child.material && child.material.transparent && child.material.opacity < 0.25) return;
      entry.meshes.push(child);
      entry.bounds.expandByObject(child);
    });
  }

  _raycastMeshCollider(entry, origin, dir, maxDist, padding = 0) {
    if (entry.disabled || !entry.meshes.length || entry.bounds.isEmpty()) return null;
    const b = entry.bounds;
    const pad = padding + 0.05;
    _meshBroadBox.min.set(b.min.x - pad, b.min.y - pad, b.min.z - pad);
    _meshBroadBox.max.set(b.max.x + pad, b.max.y + pad, b.max.z + pad);

    _meshRaycaster.set(origin, dir);
    _meshRaycaster.near = 0;
    _meshRaycaster.far = maxDist + 1e-4;
    if (!_meshBroadBox.containsPoint(origin) && !_meshRaycaster.ray.intersectsBox(_meshBroadBox)) {
      return null;
    }

    _meshHits.length = 0;
    // Call Mesh.prototype.raycast directly so legacy raycast-muted visual props still collide accurately
    for (let m = 0; m < entry.meshes.length; m++) {
      const mesh = entry.meshes[m];
      if (!mesh.visible) continue;
      Mesh.prototype.raycast.call(mesh, _meshRaycaster, _meshHits);
    }
    if (_meshHits.length === 0) return null;

    let closest = _meshHits[0];
    for (let i = 1; i < _meshHits.length; i++) {
      if (_meshHits[i].distance < closest.distance) closest = _meshHits[i];
    }
    if (closest.distance > maxDist) return null;

    if (closest.face && closest.face.normal) {
      _meshNormMat.getNormalMatrix(closest.object.matrixWorld);
      _meshWorldNormal.copy(closest.face.normal).applyMatrix3(_meshNormMat).normalize();
      if (_meshWorldNormal.dot(dir) > 0) _meshWorldNormal.negate();
    } else {
      _meshWorldNormal.set(0, 1, 0);
    }

    return {
      distance: closest.distance,
      point: closest.point.clone(),
      normal: _meshWorldNormal.clone(),
      type: 'mesh',
      ref: entry,
      mesh: closest.object,
      climbable: entry.climbable,
      surfaceMaterial: entry.surfaceMaterial,
      userData: entry.userData,
    };
  }

  _intersectSlabs(origX, origY, origZ, dirX, dirY, dirZ, minX, maxX, minY, maxY, minZ, maxZ, maxDist) {
    let tMin = 0;
    let tMax = maxDist;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    // X slab
    if (Math.abs(dirX) < 1e-8) {
      if (origX < minX || origX > maxX) return null;
    } else {
      const inv = 1 / dirX;
      let t1 = (minX - origX) * inv;
      let t2 = (maxX - origX) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = sign;
        ny = 0;
        nz = 0;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    // Y slab
    if (Math.abs(dirY) < 1e-8) {
      if (origY < minY || origY > maxY) return null;
    } else {
      const inv = 1 / dirY;
      let t1 = (minY - origY) * inv;
      let t2 = (maxY - origY) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = 0;
        ny = sign;
        nz = 0;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    // Z slab
    if (Math.abs(dirZ) < 1e-8) {
      if (origZ < minZ || origZ > maxZ) return null;
    } else {
      const inv = 1 / dirZ;
      let t1 = (minZ - origZ) * inv;
      let t2 = (maxZ - origZ) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = 0;
        ny = 0;
        nz = sign;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if ((nx === 0 && ny === 0 && nz === 0) || tMin < 0 || tMin > maxDist) {
      return null;
    }
    return { tMin, nx, ny, nz };
  }

  _raycastOrientedBox(obb, origin, dir, maxDist) {
    _obbOrig.copy(origin).applyMatrix4(obb.invMatrixWorld);
    _obbDir.copy(dir).transformDirection(obb.invMatrixWorld);

    const slab = this._intersectSlabs(
      _obbOrig.x,
      _obbOrig.y,
      _obbOrig.z,
      _obbDir.x,
      _obbDir.y,
      _obbDir.z,
      -obb.halfW,
      obb.halfW,
      -obb.halfH,
      obb.halfH,
      -obb.halfD,
      obb.halfD,
      maxDist,
    );
    if (!slab) return null;

    _obbNormal.set(slab.nx, slab.ny, slab.nz).applyMatrix3(obb.normalMatrix).normalize();
    return {
      distance: slab.tMin,
      point: new Vector3(
        origin.x + dir.x * slab.tMin,
        origin.y + dir.y * slab.tMin,
        origin.z + dir.z * slab.tMin,
      ),
      normal: _obbNormal.clone(),
      type: 'box',
      ref: obb,
      climbable: obb.climbable,
      surfaceMaterial: obb.surfaceMaterial,
      userData: obb.userData,
    };
  }

  _insertBoxToGrid(box) {
    const cs = this.cellSize;
    const x0 = Math.floor(box.minX / cs);
    const x1 = Math.floor(box.maxX / cs);
    const z0 = Math.floor(box.minZ / cs);
    const z1 = Math.floor(box.maxZ / cs);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = `${cx},${cz}`;
        let cell = this.spatialGrid.get(key);
        if (!cell) {
          cell = [];
          this.spatialGrid.set(key, cell);
        }
        cell.push(box);
      }
    }
  }

  _queryBoxesAABB(minX, maxX, minZ, maxZ) {
    const cs = this.cellSize;
    const x0 = Math.floor(minX / cs);
    const x1 = Math.floor(maxX / cs);
    const z0 = Math.floor(minZ / cs);
    const z1 = Math.floor(maxZ / cs);
    const stamp = ++this._queryStamp;
    const out = this._queryResult;
    out.length = 0;
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const cell = this.spatialGrid.get(`${cx},${cz}`);
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) {
          const box = cell[i];
          if (box._qStamp !== stamp) {
            box._qStamp = stamp;
            out.push(box);
          }
        }
      }
    }
    return out;
  }

  _queryBoxesRay(origin, dir, maxDist, pad = 0) {
    const endX = origin.x + dir.x * maxDist;
    const endZ = origin.z + dir.z * maxDist;
    const minX = Math.min(origin.x, endX) - pad;
    const maxX = Math.max(origin.x, endX) + pad;
    const minZ = Math.min(origin.z, endZ) - pad;
    const maxZ = Math.max(origin.z, endZ) + pad;
    return this._queryBoxesAABB(minX, maxX, minZ, maxZ);
  }

  addGear(gear) {
    this.gears.push(gear);
    return gear;
  }

  addAnchorPin(pin) {
    this.anchorPins.push(pin);
    return pin;
  }

  addGrappleHook(hook) {
    this.grappleHooks.push(hook);
    return hook;
  }

  addCheckpoint(checkpoint) {
    this.checkpoints.push(checkpoint);
    return checkpoint;
  }

  addCameraOccluder(mesh) {
    if (mesh && !this.cameraOccluders.includes(mesh)) {
      this.cameraOccluders.push(mesh);
    }
  }

  stepGears(dt) {
    for (let idx = 0; idx < this.gears.length; idx++) {
      const gear = this.gears[idx];
      gear.angle += gear.angularVelocity * dt;
      if (gear.mesh) {
        gear.mesh.rotation.y = gear.angle;
      }
    }
  }

  evaluateSilkPoint(bridge, t, target = new Vector3()) {
    const clampedT = Math.max(0, Math.min(1, t));
    target.lerpVectors(bridge.start, bridge.end, clampedT);
    const sagOffset = bridge.sag * 4 * clampedT * (1 - clampedT);
    target.y -= sagOffset;
    return target;
  }

  isPointOnGear(gear, x, z, margin = 0.14, angle = gear.angle) {
    const dx = x - gear.cx;
    const dz = z - gear.cz;
    const distSq = dx * dx + dz * dz;
    const maxRadius = gear.tipRadius + margin * 0.55;
    if (distSq > maxRadius * maxRadius) {
      return false;
    }
    const dist = Math.sqrt(distSq);
    if (dist <= gear.hubRadius + margin || (dist >= gear.innerRimRadius - margin && dist <= maxRadius)) {
      return true;
    }
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const localX = dx * cosA - dz * sinA;
    const localZ = dx * sinA + dz * cosA;
    const spokeStep = (Math.PI * 2) / gear.spokeCount;
    const theta = Math.atan2(localZ, localX);
    const nearestSpokeAngle = Math.round(theta / spokeStep) * spokeStep;
    const spokeCos = Math.cos(nearestSpokeAngle);
    const spokeSin = Math.sin(nearestSpokeAngle);
    const alongSpoke = localX * spokeCos + localZ * spokeSin;
    const perpDist = Math.abs(-localX * spokeSin + localZ * spokeCos);
    return alongSpoke >= 0 && alongSpoke <= gear.outerRadius + margin && perpDist <= gear.spokeHalfWidth + margin;
  }

  raycastBoxes(origin, dir, maxDist, padding = 0) {
    let bestHit = null;
    let bestDist = maxDist;
    const candidates = this._queryBoxesRay(origin, dir, maxDist, padding);

    for (let idx = 0; idx < candidates.length; idx++) {
      const box = candidates[idx];
      if (box.disabled || box.chunkCulled) continue;

      const slab = this._intersectSlabs(
        origin.x,
        origin.y,
        origin.z,
        dir.x,
        dir.y,
        dir.z,
        box.minX - padding,
        box.maxX + padding,
        box.minY - padding,
        box.maxY + padding,
        box.minZ - padding,
        box.maxZ + padding,
        bestDist,
      );
      if (slab && slab.tMin <= bestDist) {
        bestDist = slab.tMin;
        bestHit = {
          distance: slab.tMin,
          point: new Vector3(
            origin.x + dir.x * slab.tMin,
            origin.y + dir.y * slab.tMin,
            origin.z + dir.z * slab.tMin,
          ),
          normal: new Vector3(slab.nx, slab.ny, slab.nz),
          type: 'box',
          ref: box,
          climbable: box.climbable !== false,
          surfaceMaterial: box.surfaceMaterial || 'timber',
          userData: box.userData,
        };
      }
    }

    for (let idx = 0; idx < this.orientedBoxes.length; idx++) {
      const obb = this.orientedBoxes[idx];
      if (obb.disabled) continue;
      const hit = this._raycastOrientedBox(obb, origin, dir, bestDist);
      if (hit && hit.distance <= bestDist) {
        bestDist = hit.distance;
        bestHit = hit;
      }
    }

    for (let idx = 0; idx < this.cylinders.length; idx++) {
      const cyl = this.cylinders[idx];
      if (cyl.disabled || cyl.chunkCulled) continue;
      const hit = this._raycastCylinder(cyl, origin, dir, bestDist, padding);
      if (hit && hit.distance <= bestDist) {
        bestDist = hit.distance;
        bestHit = hit;
      }
    }

    for (let idx = 0; idx < this.meshColliders.length; idx++) {
      const entry = this.meshColliders[idx];
      if (entry.disabled) continue;
      const hit = this._raycastMeshCollider(entry, origin, dir, bestDist, padding);
      if (hit && hit.distance <= bestDist) {
        bestDist = hit.distance;
        bestHit = hit;
      }
    }

    return bestHit;
  }

  raycastSurface(origin, dir, maxDist, gearMargin = 0.12, timeOffset = 0, timePerUnit = 0) {
    let bestHit = this.raycastBoxes(origin, dir, maxDist, 0);
    let bestDist = bestHit ? bestHit.distance : maxDist;

    if (dir.y < -0.05) {
      for (let idx = 0; idx < this.gears.length; idx++) {
        const gear = this.gears[idx];
        const hitT = (gear.topY - origin.y) / dir.y;
        if (hitT >= 0 && hitT <= bestDist) {
          const hitX = origin.x + dir.x * hitT;
          const hitZ = origin.z + dir.z * hitT;
          const predictTime = timePerUnit > 0 ? timeOffset + hitT * timePerUnit : timeOffset;
          const predictedAngle = gear.angle + gear.angularVelocity * predictTime;
          if (this.isPointOnGear(gear, hitX, hitZ, gearMargin, predictedAngle)) {
            bestDist = hitT;
            bestHit = {
              distance: hitT,
              point: new Vector3(hitX, gear.topY, hitZ),
              normal: new Vector3(0, 1, 0),
              type: 'gear',
              ref: gear,
              climbable: true,
              surfaceMaterial: 'brass',
              userData: {
                climbable: true,
                surfaceMaterial: 'brass',
              },
            };
          }
        }
      }
    }

    if (dir.y < 0.1) {
      for (let idx = 0; idx < this.silkBridges.length; idx++) {
        const bridge = this.silkBridges[idx];
        if (!bridge.active || bridge.progress < 0.85) continue;

        const spanX = bridge.end.x - bridge.start.x;
        const spanZ = bridge.end.z - bridge.start.z;
        const spanLenSq = spanX * spanX + spanZ * spanZ;
        if (spanLenSq < 0.001) continue;

        const midDist = Math.min(bestDist, maxDist) * 0.5;
        const midX = origin.x + dir.x * midDist;
        const midZ = origin.z + dir.z * midDist;
        const roughT = Math.max(
          0,
          Math.min(1, ((midX - bridge.start.x) * spanX + (midZ - bridge.start.z) * spanZ) / spanLenSq),
        );
        const approxPt = this.evaluateSilkPoint(bridge, roughT, _silkSampleA);
        const hitT = Math.abs(dir.y) > 0.05 ? (approxPt.y - origin.y) / dir.y : midDist;
        if (hitT >= 0 && hitT <= bestDist) {
          const hitX = origin.x + dir.x * hitT;
          const hitY = origin.y + dir.y * hitT;
          const hitZ = origin.z + dir.z * hitT;
          const refinedT = Math.max(
            0,
            Math.min(1, ((hitX - bridge.start.x) * spanX + (hitZ - bridge.start.z) * spanZ) / spanLenSq),
          );
          const silkPt = this.evaluateSilkPoint(bridge, refinedT, _silkSampleB);
          if (Math.hypot(hitX - silkPt.x, hitZ - silkPt.z) <= 0.48 && Math.abs(hitY - silkPt.y) <= 0.32) {
            bestDist = hitT;
            bestHit = {
              distance: hitT,
              point: new Vector3(hitX, silkPt.y, hitZ),
              normal: new Vector3(0, 1, 0),
              type: 'silk',
              ref: bridge,
              silkT: refinedT,
              snapX: silkPt.x,
              snapZ: silkPt.z,
              climbable: true,
              surfaceMaterial: 'silk',
              userData: {
                climbable: true,
                surfaceMaterial: 'silk',
              },
            };
          }
        }
      }
    }

    return bestHit;
  }

  findSupport(x, y, z, footprint = 0.14, maxStepUp = 0.45, maxStepDown = 0.65) {
    let best = null;
    const upperY = y + maxStepUp;
    const lowerY = y - maxStepDown;

    const boxCandidates = this._queryBoxesAABB(x - footprint, x + footprint, z - footprint, z + footprint);
    for (let idx = 0; idx < boxCandidates.length; idx++) {
      const box = boxCandidates[idx];
      if (box.disabled || box.chunkCulled || !box.climbable) continue;
      if (
        x >= box.minX - footprint &&
        x <= box.maxX + footprint &&
        z >= box.minZ - footprint &&
        z <= box.maxZ + footprint &&
        box.maxY <= upperY &&
        box.maxY >= lowerY &&
        (!best || box.maxY > best.y)
      ) {
        best = {
          type: 'box',
          y: box.maxY,
          ref: box,
          normal: new Vector3(0, 1, 0),
          climbable: true,
          surfaceMaterial: box.surfaceMaterial || 'timber',
        };
      }
    }

    for (let idx = 0; idx < this.orientedBoxes.length; idx++) {
      const obb = this.orientedBoxes[idx];
      if (obb.disabled || !obb.climbable) continue;
      _silkSampleA.set(x, upperY, z);
      const hit = this._raycastOrientedBox(obb, _silkSampleA, _obbDown, upperY - lowerY);
      if (hit && hit.normal.y > 0.2 && hit.point.y <= upperY && hit.point.y >= lowerY && (!best || hit.point.y > best.y)) {
        best = {
          type: 'box',
          y: hit.point.y,
          ref: obb,
          normal: hit.normal,
          climbable: true,
          surfaceMaterial: obb.surfaceMaterial,
        };
      }
    }

    for (let idx = 0; idx < this.cylinders.length; idx++) {
      const cyl = this.cylinders[idx];
      if (cyl.disabled || cyl.chunkCulled || !cyl.climbable) continue;
      if (cyl.maxY > upperY || cyl.maxY < lowerY) continue;
      const dx = x - cyl.cx;
      const dz = z - cyl.cz;
      const rEff = cyl.rTop + footprint;
      if (dx * dx + dz * dz <= rEff * rEff && (!best || cyl.maxY > best.y)) {
        best = {
          type: 'cylinder',
          y: cyl.maxY,
          ref: cyl,
          normal: new Vector3(0, 1, 0),
          climbable: true,
          surfaceMaterial: cyl.surfaceMaterial || 'brass',
        };
      }
    }

    for (let idx = 0; idx < this.meshColliders.length; idx++) {
      const entry = this.meshColliders[idx];
      if (entry.disabled || !entry.climbable) continue;
      _silkSampleA.set(x, upperY, z);
      const hit = this._raycastMeshCollider(entry, _silkSampleA, _obbDown, upperY - lowerY, 0);
      if (hit && hit.normal.y > 0.25 && hit.point.y <= upperY && hit.point.y >= lowerY && (!best || hit.point.y > best.y)) {
        best = {
          type: 'mesh',
          y: hit.point.y,
          ref: entry,
          normal: hit.normal,
          climbable: true,
          surfaceMaterial: entry.surfaceMaterial || 'brass',
        };
      }
    }

    for (let idx = 0; idx < this.gears.length; idx++) {
      const gear = this.gears[idx];
      if (gear.topY <= upperY && gear.topY >= lowerY && this.isPointOnGear(gear, x, z, footprint) && (!best || gear.topY > best.y)) {
        best = {
          type: 'gear',
          y: gear.topY,
          ref: gear,
          normal: new Vector3(0, 1, 0),
          climbable: true,
          surfaceMaterial: 'brass',
        };
      }
    }

    for (let idx = 0; idx < this.silkBridges.length; idx++) {
      const bridge = this.silkBridges[idx];
      if (!bridge.active || bridge.progress < 0.85) continue;

      const spanX = bridge.end.x - bridge.start.x;
      const spanZ = bridge.end.z - bridge.start.z;
      const spanLenSq = spanX * spanX + spanZ * spanZ;
      if (spanLenSq < 0.001) continue;

      const silkT = Math.max(
        0,
        Math.min(1, ((x - bridge.start.x) * spanX + (z - bridge.start.z) * spanZ) / spanLenSq),
      );
      const snapX = bridge.start.x + spanX * silkT;
      const snapZ = bridge.start.z + spanZ * silkT;
      if (Math.hypot(x - snapX, z - snapZ) <= 0.48) {
        const silkPt = this.evaluateSilkPoint(bridge, silkT, _silkSampleA);
        if (silkPt.y <= upperY + 0.15 && silkPt.y >= lowerY - 0.15 && (!best || silkPt.y > best.y)) {
          best = {
            type: 'silk',
            y: silkPt.y,
            ref: bridge,
            silkT,
            snapX,
            snapZ,
            normal: new Vector3(0, 1, 0),
            climbable: true,
            surfaceMaterial: 'silk',
          };
        }
      }
    }

    return best;
  }

  sampleSurfaceBelow(x, y, z, footprint = 0.14) {
    let best = null;
    const boxCandidates = this._queryBoxesAABB(x - footprint, x + footprint, z - footprint, z + footprint);

    for (let idx = 0; idx < boxCandidates.length; idx++) {
      const box = boxCandidates[idx];
      if (box.disabled || box.chunkCulled) continue;
      if (
        x >= box.minX - footprint &&
        x <= box.maxX + footprint &&
        z >= box.minZ - footprint &&
        z <= box.maxZ + footprint &&
        box.maxY <= y + 0.12 &&
        (!best || box.maxY > best.y)
      ) {
        best = {
          type: 'box',
          y: box.maxY,
          ref: box,
          climbable: box.climbable !== false,
          surfaceMaterial: box.surfaceMaterial || 'timber',
        };
      }
    }

    for (let idx = 0; idx < this.orientedBoxes.length; idx++) {
      const obb = this.orientedBoxes[idx];
      if (obb.disabled) continue;
      _silkSampleA.set(x, y + 0.12, z);
      const hit = this._raycastOrientedBox(obb, _silkSampleA, _obbDown, 16);
      if (hit && hit.normal.y > 0.2 && hit.point.y <= y + 0.12 && (!best || hit.point.y > best.y)) {
        best = {
          type: 'box',
          y: hit.point.y,
          ref: obb,
          climbable: obb.climbable,
          surfaceMaterial: obb.surfaceMaterial,
        };
      }
    }

    for (let idx = 0; idx < this.cylinders.length; idx++) {
      const cyl = this.cylinders[idx];
      if (cyl.disabled || cyl.chunkCulled) continue;
      if (cyl.maxY > y + 0.12) continue;
      const dx = x - cyl.cx;
      const dz = z - cyl.cz;
      const rEff = cyl.rTop + footprint;
      if (dx * dx + dz * dz <= rEff * rEff && (!best || cyl.maxY > best.y)) {
        best = {
          type: 'cylinder',
          y: cyl.maxY,
          ref: cyl,
          climbable: cyl.climbable,
          surfaceMaterial: cyl.surfaceMaterial || 'brass',
        };
      }
    }

    for (let idx = 0; idx < this.meshColliders.length; idx++) {
      const entry = this.meshColliders[idx];
      if (entry.disabled) continue;
      _silkSampleA.set(x, y + 0.12, z);
      const hit = this._raycastMeshCollider(entry, _silkSampleA, _obbDown, 16, 0);
      if (hit && hit.normal.y > 0.25 && hit.point.y <= y + 0.12 && (!best || hit.point.y > best.y)) {
        best = {
          type: 'mesh',
          y: hit.point.y,
          ref: entry,
          climbable: entry.climbable,
          surfaceMaterial: entry.surfaceMaterial || 'brass',
        };
      }
    }

    for (let idx = 0; idx < this.gears.length; idx++) {
      const gear = this.gears[idx];
      if (gear.topY <= y + 0.12 && this.isPointOnGear(gear, x, z, footprint) && (!best || gear.topY > best.y)) {
        best = {
          type: 'gear',
          y: gear.topY,
          ref: gear,
          climbable: true,
          surfaceMaterial: 'brass',
        };
      }
    }

    for (let idx = 0; idx < this.silkBridges.length; idx++) {
      const bridge = this.silkBridges[idx];
      if (!bridge.active || bridge.progress < 0.85) continue;

      const spanX = bridge.end.x - bridge.start.x;
      const spanZ = bridge.end.z - bridge.start.z;
      const spanLenSq = spanX * spanX + spanZ * spanZ;
      if (spanLenSq < 0.001) continue;

      const silkT = Math.max(
        0,
        Math.min(1, ((x - bridge.start.x) * spanX + (z - bridge.start.z) * spanZ) / spanLenSq),
      );
      const snapX = bridge.start.x + spanX * silkT;
      const snapZ = bridge.start.z + spanZ * silkT;
      if (Math.hypot(x - snapX, z - snapZ) <= 0.45) {
        const silkPt = this.evaluateSilkPoint(bridge, silkT, _silkSampleA);
        if (silkPt.y <= y + 0.16 && (!best || silkPt.y > best.y)) {
          best = {
            type: 'silk',
            y: silkPt.y,
            ref: bridge,
            climbable: true,
            surfaceMaterial: 'silk',
          };
        }
      }
    }

    return best;
  }

  resolveHorizontalCollisions(pos, radius = 0.18) {
    pos.x = Math.max(this.shaftBounds.minX, Math.min(this.shaftBounds.maxX, pos.x));
    pos.z = Math.max(this.shaftBounds.minZ, Math.min(this.shaftBounds.maxZ, pos.z));

    const boxCandidates = this._queryBoxesAABB(
      pos.x - radius,
      pos.x + radius,
      pos.z - radius,
      pos.z + radius,
    );
    for (let idx = 0; idx < boxCandidates.length; idx++) {
      const box = boxCandidates[idx];
      if (box.disabled || box.chunkCulled || pos.y + 0.05 <= box.minY || pos.y >= box.maxY - 0.02) {
        continue;
      }
      const clampedX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const clampedZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
      const dx = pos.x - clampedX;
      const dz = pos.z - clampedZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (
          pos.x >= box.minX + radius &&
          pos.x <= box.maxX - radius &&
          pos.z >= box.minZ + radius &&
          pos.z <= box.maxZ - radius &&
          box.maxY - pos.y < 0.25 &&
          (box.maxY - box.minY >= 0.6 || box.minY < 0)
        ) {
          pos.y = box.maxY;
          continue;
        }
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penMinX = Math.abs(pos.x - box.minX);
          const penMaxX = Math.abs(box.maxX - pos.x);
          const penMinZ = Math.abs(pos.z - box.minZ);
          const penMaxZ = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(penMinX, penMaxX, penMinZ, penMaxZ);
          if (minPen === penMinX) {
            pos.x = box.minX - radius;
          } else if (minPen === penMaxX) {
            pos.x = box.maxX + radius;
          } else if (minPen === penMinZ) {
            pos.z = box.minZ - radius;
          } else {
            pos.z = box.maxZ + radius;
          }
        }
      }
    }

    for (let idx = 0; idx < this.orientedBoxes.length; idx++) {
      const obb = this.orientedBoxes[idx];
      if (obb.disabled) continue;
      _obbLocal.copy(pos).applyMatrix4(obb.invMatrixWorld);
      if (
        Math.abs(_obbLocal.x) < obb.halfW + radius &&
        Math.abs(_obbLocal.z) < obb.halfD + radius &&
        _obbLocal.y > -obb.halfH &&
        _obbLocal.y < obb.halfH + 0.12
      ) {
        const penTop = obb.halfH + 0.12 - _obbLocal.y;
        const penX = obb.halfW + radius - Math.abs(_obbLocal.x);
        const penZ = obb.halfD + radius - Math.abs(_obbLocal.z);
        if (penTop <= penX && penTop <= penZ && _obbLocal.y > -obb.halfH * 0.25) {
          _obbLocal.y = obb.halfH + 0.12;
        } else if (penX <= penZ) {
          _obbLocal.x = (_obbLocal.x >= 0 ? 1 : -1) * (obb.halfW + radius);
        } else {
          _obbLocal.z = (_obbLocal.z >= 0 ? 1 : -1) * (obb.halfD + radius);
        }
        pos.copy(_obbLocal).applyMatrix4(obb.matrixWorld);
      }
    }

    for (let idx = 0; idx < this.cylinders.length; idx++) {
      const cyl = this.cylinders[idx];
      if (cyl.disabled || cyl.chunkCulled || pos.y + 0.05 <= cyl.minY || pos.y >= cyl.maxY - 0.02) {
        continue;
      }
      const rAtY = this._cylinderRadiusAtY(cyl, pos.y);
      const dx = pos.x - cyl.cx;
      const dz = pos.z - cyl.cz;
      const distSq = dx * dx + dz * dz;
      const minClear = rAtY + radius;
      if (distSq < minClear * minClear) {
        if (distSq < rAtY * rAtY && cyl.maxY - pos.y < 0.25 && (cyl.maxY - cyl.minY >= 0.6 || cyl.minY < 0)) {
          pos.y = cyl.maxY;
          continue;
        }
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = minClear - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          pos.x = cyl.cx + minClear;
        }
      }
    }

    for (let idx = 0; idx < this.meshColliders.length; idx++) {
      const entry = this.meshColliders[idx];
      if (entry.disabled || !entry.meshes.length || entry.bounds.isEmpty()) continue;
      const b = entry.bounds;
      if (
        pos.x < b.min.x - radius ||
        pos.x > b.max.x + radius ||
        pos.y < b.min.y - 0.08 ||
        pos.y > b.max.y + 0.08 ||
        pos.z < b.min.z - radius ||
        pos.z > b.max.z + radius
      ) {
        continue;
      }
      _meshRayOrigin.set(pos.x, pos.y + 0.14, pos.z);
      for (let d = 0; d < _horizDirs.length; d++) {
        const dir = _horizDirs[d];
        const hit = this._raycastMeshCollider(entry, _meshRayOrigin, dir, radius + 0.02, 0);
        if (hit && hit.distance < radius) {
          const push = radius - hit.distance;
          pos.x -= dir.x * push;
          pos.z -= dir.z * push;
          _meshRayOrigin.x = pos.x;
          _meshRayOrigin.z = pos.z;
        }
      }
    }
  }

  /** Clears all boxes, OBBs, cylinders, mesh colliders, gears, silk bridges, anchors, and camera occluders before loading another zone. */
  clear() {
    this.boxes.length = 0;
    this.orientedBoxes.length = 0;
    this.cylinders.length = 0;
    this.meshColliders.length = 0;
    this.gears.length = 0;
    this.silkBridges.length = 0;
    this.anchorPins.length = 0;
    this.grappleHooks.length = 0;
    this.checkpoints.length = 0;
    this.cameraOccluders.length = 0;
    this.tetherLevers.length = 0;
    this.worldChunks.length = 0;
    this.spatialGrid.clear();
    this._queryStamp = 0;
    this._queryResult.length = 0;
    this.shaftBounds = {
      minX: -140,
      maxX: 140,
      minZ: -140,
      maxZ: 140,
      abyssY: -24,
    };
  }
}
