import { Matrix3, Vector3 } from 'three';
const _vec1 = new Vector3();
const _vec2 = new Vector3();
const _vec3 = new Vector3();
const _vec4 = new Vector3();
const _vec5 = new Vector3();
const _obbOrig = new Vector3();
const _obbDir = new Vector3();
const _obbLocal = new Vector3();
const _obbNrm = new Vector3();
const _obbDown = new Vector3(0, -1, 0);
export class CollisionWorld {
  constructor() {
    this.boxes = [];
    this.orientedBoxes = [];
    this.gears = [];
    this.silkBridges = [];
    this.anchorPins = [];
    this.grappleHooks = [];
    this.checkpoints = [];
    this.cameraOccluders = [];
    this.pendulumHazard = {
      active: false,
      pivot: new Vector3(0, 39.5, -5.8),
      bob: new Vector3(0, 10.3, -5.8),
      bobVel: new Vector3(),
      bobRadiusXY: 2.62,
      bobHalfDepthZ: 1.12,
      rodRadius: 0.46,
    };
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
    this.towerUnlocked = false;
    this.tetherLevers = [];
    this.worldChunks = [];
    this.belfryNorthParapet = null;
  }
  addTetherLever(t) {
    this.tetherLevers.push(t);
    return t;
  }
  addChunk(t) {
    this.worldChunks.push(t);
    return t;
  }
  updateChunkCulling(t) {
    for (let e = 0; e < this.worldChunks.length; e++) {
      const n = this.worldChunks[e];
      const i = t.x - n.center.x;
      const r = t.y - n.center.y;
      const a = t.z - n.center.z;
      const o = Math.hypot(i, r, a);
      const c = o <= n.radius + 78;
      if (n.group && n.group.visible !== c) {
        n.group.visible = c;
      }
      const l = o <= n.radius + 38;
      if (n.boxes) {
        for (let h = 0; h < n.boxes.length; h++) {
          const u = n.boxes[h];
          u.chunkCulled = !l;
        }
      }
    }
  }
  setTowerUnlocked(t) {
    this.towerUnlocked = !!t;
    for (let e = 0; e < this.boxes.length; e++) {
      if (this.boxes[e].isTowerGate) {
        this.boxes[e].disabled = this.towerUnlocked;
      }
    }
  }
  isBlockedByBelfryParapet(t, e) {
    const n = this.belfryNorthParapet;
    return !(
      !n ||
      e < n.minY ||
      e > n.maxY ||
      t < n.minX ||
      t > n.maxX ||
      (this.towerUnlocked && t >= -3.35 && t <= 3.35)
    );
  }
  addBox(t) {
    const e = t.climbable !== false;
    t.climbable = e;
    t.surfaceMaterial = t.surfaceMaterial || (e ? 'timber' : 'oiled_iron');
    t.userData = {
      ...(t.userData || {}),
      climbable: e,
      surfaceMaterial: t.surfaceMaterial,
    };
    t._qStamp = 0;
    this.boxes.push(t);
    this._insertBoxToGrid(t);
    return t;
  }
  addOrientedBox(mesh, { halfW, halfH, halfD, climbable = true, surfaceMaterial = 'leather', ...rest } = {}) {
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
  _raycastOrientedBox(obb, origin, dir, maxDist) {
    _obbOrig.copy(origin).applyMatrix4(obb.invMatrixWorld);
    _obbDir.copy(dir).transformDirection(obb.invMatrixWorld);
    let tMin = 0;
    let tMax = maxDist;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    // X slab
    if (Math.abs(_obbDir.x) < 1e-8) {
      if (_obbOrig.x < -obb.halfW || _obbOrig.x > obb.halfW) return null;
    } else {
      const inv = 1 / _obbDir.x;
      let t1 = (-obb.halfW - _obbOrig.x) * inv;
      let t2 = (obb.halfW - _obbOrig.x) * inv;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tMin) { tMin = t1; nx = s; ny = 0; nz = 0; }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }
    // Y slab
    if (Math.abs(_obbDir.y) < 1e-8) {
      if (_obbOrig.y < -obb.halfH || _obbOrig.y > obb.halfH) return null;
    } else {
      const inv = 1 / _obbDir.y;
      let t1 = (-obb.halfH - _obbOrig.y) * inv;
      let t2 = (obb.halfH - _obbOrig.y) * inv;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tMin) { tMin = t1; nx = 0; ny = s; nz = 0; }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }
    // Z slab
    if (Math.abs(_obbDir.z) < 1e-8) {
      if (_obbOrig.z < -obb.halfD || _obbOrig.z > obb.halfD) return null;
    } else {
      const inv = 1 / _obbDir.z;
      let t1 = (-obb.halfD - _obbOrig.z) * inv;
      let t2 = (obb.halfD - _obbOrig.z) * inv;
      let s = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
      if (t1 > tMin) { tMin = t1; nx = 0; ny = 0; nz = s; }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if ((nx === 0 && ny === 0 && nz === 0) || tMin < 0 || tMin > maxDist) return null;
    _obbNrm.set(nx, ny, nz).applyMatrix3(obb.normalMatrix).normalize();
    return {
      distance: tMin,
      point: new Vector3(
        origin.x + dir.x * tMin,
        origin.y + dir.y * tMin,
        origin.z + dir.z * tMin,
      ),
      normal: _obbNrm.clone(),
      type: 'box',
      ref: obb,
      climbable: obb.climbable,
      surfaceMaterial: obb.surfaceMaterial,
      userData: obb.userData,
    };
  }
  _insertBoxToGrid(b) {
    const cs = this.cellSize;
    const x0 = Math.floor(b.minX / cs);
    const x1 = Math.floor(b.maxX / cs);
    const z0 = Math.floor(b.minZ / cs);
    const z1 = Math.floor(b.maxZ / cs);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = `${cx},${cz}`;
        let cell = this.spatialGrid.get(key);
        if (!cell) {
          cell = [];
          this.spatialGrid.set(key, cell);
        }
        cell.push(b);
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
          const b = cell[i];
          if (b._qStamp !== stamp) {
            b._qStamp = stamp;
            out.push(b);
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
  addGear(t) {
    this.gears.push(t);
    return t;
  }
  addAnchorPin(t) {
    this.anchorPins.push(t);
    return t;
  }
  addGrappleHook(t) {
    this.grappleHooks.push(t);
    return t;
  }
  addCheckpoint(t) {
    this.checkpoints.push(t);
    return t;
  }
  addCameraOccluder(t) {
    if (t && !this.cameraOccluders.includes(t)) {
      this.cameraOccluders.push(t);
    }
  }
  stepGears(t) {
    for (let e = 0; e < this.gears.length; e++) {
      const n = this.gears[e];
      n.angle += n.angularVelocity * t;
      if (n.mesh) {
        n.mesh.rotation.y = n.angle;
      }
    }
  }
  evaluateSilkPoint(t, e, n = new Vector3()) {
    const i = Math.max(0, Math.min(1, e));
    n.lerpVectors(t.start, t.end, i);
    const r = t.sag * 4 * i * (1 - i);
    n.y -= r;
    return n;
  }
  isPointOnGear(t, e, n, i = 0.14, r = t.angle) {
    const a = e - t.cx;
    const o = n - t.cz;
    const c = a * a + o * o;
    const l = t.tipRadius + i * 0.55;
    if (c > l * l) {
      return false;
    }
    const h = Math.sqrt(c);
    if (h <= t.hubRadius + i || (h >= t.innerRimRadius - i && h <= l)) {
      return true;
    }
    const u = Math.cos(r);
    const d = Math.sin(r);
    const f = a * u - o * d;
    const g = a * d + o * u;
    const v = (Math.PI * 2) / t.spokeCount;
    const m = Math.atan2(g, f);
    const S = Math.round(m / v) * v;
    const y = Math.cos(S);
    const _ = Math.sin(S);
    const C = f * y + g * _;
    return C >= 0 && C <= t.outerRadius + i && Math.abs(-f * _ + g * y) <= t.spokeHalfWidth + i;
  }
  raycastBoxes(t, e, n, i = 0) {
    let r = null;
    let a = n;
    const o = t.x;
    const c = t.y;
    const l = t.z;
    const h = e.x;
    const u = e.y;
    const d = e.z;
    const candidates = this._queryBoxesRay(t, e, n, i);
    for (let f = 0; f < candidates.length; f++) {
      const g = candidates[f];
      if (g.disabled || g.chunkCulled) {
        continue;
      }
      const v = g.minX - i;
      const m = g.maxX + i;
      const p = g.minY - i;
      const S = g.maxY + i;
      const y = g.minZ - i;
      const _ = g.maxZ + i;
      let C = 0;
      let E = a;
      let R = 0;
      let D = 0;
      let b = 0;
      if (Math.abs(h) < 1e-8) {
        if (o < v || o > m) {
          continue;
        }
      } else {
        const x = 1 / h;
        let P = (v - o) * x;
        let F = (m - o) * x;
        let N = -1;
        if (P > F) {
          const q = P;
          P = F;
          F = q;
          N = 1;
        }
        if (P > C) {
          C = P;
          R = N;
          D = 0;
          b = 0;
        }
        if (F < E) {
          E = F;
        }
        if (C > E) {
          continue;
        }
      }
      if (Math.abs(u) < 1e-8) {
        if (c < p || c > S) {
          continue;
        }
      } else {
        const x = 1 / u;
        let P = (p - c) * x;
        let F = (S - c) * x;
        let N = -1;
        if (P > F) {
          const q = P;
          P = F;
          F = q;
          N = 1;
        }
        if (P > C) {
          C = P;
          R = 0;
          D = N;
          b = 0;
        }
        if (F < E) {
          E = F;
        }
        if (C > E) {
          continue;
        }
      }
      if (Math.abs(d) < 1e-8) {
        if (l < y || l > _) {
          continue;
        }
      } else {
        const x = 1 / d;
        let P = (y - l) * x;
        let F = (_ - l) * x;
        let N = -1;
        if (P > F) {
          const q = P;
          P = F;
          F = q;
          N = 1;
        }
        if (P > C) {
          C = P;
          R = 0;
          D = 0;
          b = N;
        }
        if (F < E) {
          E = F;
        }
        if (C > E) {
          continue;
        }
      }
      if (!(R === 0 && D === 0 && b === 0)) {
        if (C >= 0 && C <= a) {
          a = C;
          r = {
            distance: C,
            point: new Vector3(o + h * C, c + u * C, l + d * C),
            normal: new Vector3(R, D, b),
            type: 'box',
            ref: g,
            climbable: g.climbable !== false,
            surfaceMaterial: g.surfaceMaterial || 'timber',
            userData: g.userData,
          };
        }
      }
    }
    for (let f = 0; f < this.orientedBoxes.length; f++) {
      const obb = this.orientedBoxes[f];
      if (obb.disabled) continue;
      const hit = this._raycastOrientedBox(obb, t, e, a);
      if (hit && hit.distance <= a) {
        a = hit.distance;
        r = hit;
      }
    }
    return r;
  }
  raycastSurface(t, e, n, i = 0.12, r = 0, a = 0) {
    let o = this.raycastBoxes(t, e, n, 0);
    let c = o ? o.distance : n;
    if (e.y < -0.05) {
      for (let l = 0; l < this.gears.length; l++) {
        const h = this.gears[l];
        const u = (h.topY - t.y) / e.y;
        if (u >= 0 && u <= c) {
          const d = t.x + e.x * u;
          const f = t.z + e.z * u;
          const g = a > 0 ? r + u * a : r;
          const v = h.angle + h.angularVelocity * g;
          if (this.isPointOnGear(h, d, f, i, v)) {
            c = u;
            o = {
              distance: u,
              point: new Vector3(d, h.topY, f),
              normal: new Vector3(0, 1, 0),
              type: 'gear',
              ref: h,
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
    if (e.y < 0.1) {
      for (let l = 0; l < this.silkBridges.length; l++) {
        const h = this.silkBridges[l];
        if (!h.active || h.progress < 0.85) {
          continue;
        }
        const u = h.end.x - h.start.x;
        const d = h.end.z - h.start.z;
        const f = u * u + d * d;
        if (f < 0.001) {
          continue;
        }
        const g = Math.min(c, n) * 0.5;
        const v = t.x + e.x * g;
        const m = t.z + e.z * g;
        const p = Math.max(0, Math.min(1, ((v - h.start.x) * u + (m - h.start.z) * d) / f));
        const S = this.evaluateSilkPoint(h, p, _vec1);
        const y = Math.abs(e.y) > 0.05 ? (S.y - t.y) / e.y : g;
        if (y >= 0 && y <= c) {
          const _ = t.x + e.x * y;
          const C = t.y + e.y * y;
          const E = t.z + e.z * y;
          const R = Math.max(0, Math.min(1, ((_ - h.start.x) * u + (E - h.start.z) * d) / f));
          const D = this.evaluateSilkPoint(h, R, _vec2);
          if (Math.hypot(_ - D.x, E - D.z) <= 0.48 && Math.abs(C - D.y) <= 0.32) {
            c = y;
            o = {
              distance: y,
              point: new Vector3(_, D.y, E),
              normal: new Vector3(0, 1, 0),
              type: 'silk',
              ref: h,
              silkT: R,
              snapX: D.x,
              snapZ: D.z,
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
    return o;
  }
  checkPendulumHit(t, e = 0.22) {
    const n = this.pendulumHazard;
    if (!n.active) {
      return null;
    }
    const i = t.x - n.bob.x;
    const r = t.y - n.bob.y;
    const a = t.z - n.bob.z;
    const o = n.bobRadiusXY + e;
    const c = n.bobHalfDepthZ + e;
    if ((i * i + r * r) / (o * o) + (a * a) / (c * c) <= 1) {
      const u = new Vector3(i, Math.max(0.35, r * 0.4 + 0.5), a + 0.65);
      if (n.bobVel.lengthSq() > 0.1) {
        u.addScaledVector(n.bobVel, 0.22);
      }
      if (u.lengthSq() < 0.01) {
        u.set(0, 0.6, 1);
      }
      u.normalize();
      return {
        hit: true,
        knockDir: u,
        isBob: true,
      };
    }
    _vec3.subVectors(n.bob, n.pivot);
    const h = _vec3.lengthSq();
    if (h > 0.01) {
      _vec4.subVectors(t, n.pivot);
      const u = Math.max(0, Math.min(1, _vec4.dot(_vec3) / h));
      _vec5.copy(n.pivot).addScaledVector(_vec3, u);
      if (t.distanceTo(_vec5) <= n.rodRadius + e) {
        const f = new Vector3().subVectors(t, _vec5);
        f.y = Math.max(0.35, f.y + 0.4);
        f.z += 0.5;
        if (n.bobVel.lengthSq() > 0.1) {
          f.addScaledVector(n.bobVel, 0.18 * u);
        }
        if (f.lengthSq() < 0.01) {
          f.set(0, 0.6, 1);
        }
        f.normalize();
        return {
          hit: true,
          knockDir: f,
          isBob: false,
        };
      }
    }
    return null;
  }
  findSupport(t, e, n, i = 0.14, r = 0.45, a = 0.65) {
    let o = null;
    const c = e + r;
    const l = e - a;
    const boxCandidates = this._queryBoxesAABB(t - i, t + i, n - i, n + i);
    for (let h = 0; h < boxCandidates.length; h++) {
      const u = boxCandidates[h];
      if (!(u.disabled || u.chunkCulled || !u.climbable)) {
        if (
          t >= u.minX - i &&
          t <= u.maxX + i &&
          n >= u.minZ - i &&
          n <= u.maxZ + i &&
          u.maxY <= c &&
          u.maxY >= l &&
          (!o || u.maxY > o.y)
        ) {
          o = {
            type: 'box',
            y: u.maxY,
            ref: u,
            normal: new Vector3(0, 1, 0),
            climbable: true,
            surfaceMaterial: u.surfaceMaterial || 'timber',
          };
        }
      }
    }
    for (let h = 0; h < this.orientedBoxes.length; h++) {
      const obb = this.orientedBoxes[h];
      if (obb.disabled || !obb.climbable) continue;
      _vec1.set(t, c, n);
      const hit = this._raycastOrientedBox(obb, _vec1, _obbDown, c - l);
      if (hit && hit.normal.y > 0.2 && hit.point.y <= c && hit.point.y >= l && (!o || hit.point.y > o.y)) {
        o = {
          type: 'box',
          y: hit.point.y,
          ref: obb,
          normal: hit.normal,
          climbable: true,
          surfaceMaterial: obb.surfaceMaterial,
        };
      }
    }
    for (let h = 0; h < this.gears.length; h++) {
      const u = this.gears[h];
      if (u.topY <= c && u.topY >= l && this.isPointOnGear(u, t, n, i) && (!o || u.topY > o.y)) {
        o = {
          type: 'gear',
          y: u.topY,
          ref: u,
          normal: new Vector3(0, 1, 0),
          climbable: true,
          surfaceMaterial: 'brass',
        };
      }
    }
    for (let h = 0; h < this.silkBridges.length; h++) {
      const u = this.silkBridges[h];
      if (!u.active || u.progress < 0.85) {
        continue;
      }
      const d = u.start.x;
      const f = u.start.z;
      const g = u.end.x;
      const v = u.end.z;
      const m = g - d;
      const p = v - f;
      const S = m * m + p * p;
      if (S < 0.001) {
        continue;
      }
      const y = Math.max(0, Math.min(1, ((t - d) * m + (n - f) * p) / S));
      const _ = d + m * y;
      const C = f + p * y;
      if (Math.hypot(t - _, n - C) <= 0.48) {
        const R = this.evaluateSilkPoint(u, y, _vec1);
        if (R.y <= c + 0.15 && R.y >= l - 0.15 && (!o || R.y > o.y)) {
          o = {
            type: 'silk',
            y: R.y,
            ref: u,
            silkT: y,
            snapX: _,
            snapZ: C,
            normal: new Vector3(0, 1, 0),
            climbable: true,
            surfaceMaterial: 'silk',
          };
        }
      }
    }
    return o;
  }
  sampleSurfaceBelow(t, e, n, i = 0.14) {
    let r = null;
    const boxCandidates = this._queryBoxesAABB(t - i, t + i, n - i, n + i);
    for (let a = 0; a < boxCandidates.length; a++) {
      const o = boxCandidates[a];
      if (!(o.disabled || o.chunkCulled)) {
        if (
          t >= o.minX - i &&
          t <= o.maxX + i &&
          n >= o.minZ - i &&
          n <= o.maxZ + i &&
          o.maxY <= e + 0.12 &&
          (!r || o.maxY > r.y)
        ) {
          r = {
            type: 'box',
            y: o.maxY,
            ref: o,
            climbable: o.climbable !== false,
            surfaceMaterial: o.surfaceMaterial || 'timber',
          };
        }
      }
    }
    for (let a = 0; a < this.orientedBoxes.length; a++) {
      const obb = this.orientedBoxes[a];
      if (obb.disabled) continue;
      _vec1.set(t, e + 0.12, n);
      const hit = this._raycastOrientedBox(obb, _vec1, _obbDown, 16);
      if (hit && hit.normal.y > 0.2 && hit.point.y <= e + 0.12 && (!r || hit.point.y > r.y)) {
        r = {
          type: 'box',
          y: hit.point.y,
          ref: obb,
          climbable: obb.climbable,
          surfaceMaterial: obb.surfaceMaterial,
        };
      }
    }
    for (let a = 0; a < this.gears.length; a++) {
      const o = this.gears[a];
      if (o.topY <= e + 0.12 && this.isPointOnGear(o, t, n, i) && (!r || o.topY > r.y)) {
        r = {
          type: 'gear',
          y: o.topY,
          ref: o,
          climbable: true,
          surfaceMaterial: 'brass',
        };
      }
    }
    for (let a = 0; a < this.silkBridges.length; a++) {
      const o = this.silkBridges[a];
      if (!o.active || o.progress < 0.85) {
        continue;
      }
      const c = o.end.x - o.start.x;
      const l = o.end.z - o.start.z;
      const h = c * c + l * l;
      if (h < 0.001) {
        continue;
      }
      const u = Math.max(0, Math.min(1, ((t - o.start.x) * c + (n - o.start.z) * l) / h));
      const d = o.start.x + c * u;
      const f = o.start.z + l * u;
      if (Math.hypot(t - d, n - f) <= 0.45) {
        const g = this.evaluateSilkPoint(o, u, _vec1);
        if (g.y <= e + 0.16 && (!r || g.y > r.y)) {
          r = {
            type: 'silk',
            y: g.y,
            ref: o,
            climbable: true,
            surfaceMaterial: 'silk',
          };
        }
      }
    }
    return r;
  }
  resolveHorizontalCollisions(t, e = 0.18, n = 0.26) {
    t.x = Math.max(this.shaftBounds.minX, Math.min(this.shaftBounds.maxX, t.x));
    t.z = Math.max(this.shaftBounds.minZ, Math.min(this.shaftBounds.maxZ, t.z));
    if (this.isBlockedByBelfryParapet(t.x, t.y) && t.z < this.belfryNorthParapet.minZ) {
      t.z = this.belfryNorthParapet.minZ;
    }
    const boxCandidates = this._queryBoxesAABB(t.x - e, t.x + e, t.z - e, t.z + e);
    for (let i = 0; i < boxCandidates.length; i++) {
      const r = boxCandidates[i];
      if (r.disabled || r.chunkCulled || t.y + 0.05 <= r.minY || t.y >= r.maxY - 0.02) {
        continue;
      }
      const a = Math.max(r.minX, Math.min(t.x, r.maxX));
      const o = Math.max(r.minZ, Math.min(t.z, r.maxZ));
      const c = t.x - a;
      const l = t.z - o;
      const h = c * c + l * l;
      if (h < e * e) {
        if (
          t.x >= r.minX + e &&
          t.x <= r.maxX - e &&
          t.z >= r.minZ + e &&
          t.z <= r.maxZ - e &&
          r.maxY - t.y < 0.25 &&
          (r.maxY - r.minY >= 0.6 || r.minY < 0)
        ) {
          t.y = r.maxY;
          continue;
        }
        if (h > 1e-6) {
          const u = Math.sqrt(h);
          const d = e - u;
          t.x += (c / u) * d;
          t.z += (l / u) * d;
        } else {
          const u = Math.abs(t.x - r.minX);
          const d = Math.abs(r.maxX - t.x);
          const f = Math.abs(t.z - r.minZ);
          const g = Math.abs(r.maxZ - t.z);
          const v = Math.min(u, d, f, g);
          if (v === u) {
            t.x = r.minX - e;
          } else if (v === d) {
            t.x = r.maxX + e;
          } else if (v === f) {
            t.z = r.minZ - e;
          } else {
            t.z = r.maxZ + e;
          }
        }
      }
    }
    for (let i = 0; i < this.orientedBoxes.length; i++) {
      const obb = this.orientedBoxes[i];
      if (obb.disabled) continue;
      _obbLocal.copy(t).applyMatrix4(obb.invMatrixWorld);
      if (
        Math.abs(_obbLocal.x) < obb.halfW + e &&
        Math.abs(_obbLocal.z) < obb.halfD + e &&
        _obbLocal.y > -obb.halfH &&
        _obbLocal.y < obb.halfH + 0.12
      ) {
        const penTop = obb.halfH + 0.12 - _obbLocal.y;
        const penX = obb.halfW + e - Math.abs(_obbLocal.x);
        const penZ = obb.halfD + e - Math.abs(_obbLocal.z);
        if (penTop <= penX && penTop <= penZ && _obbLocal.y > -obb.halfH * 0.25) {
          _obbLocal.y = obb.halfH + 0.12;
        } else if (penX <= penZ) {
          _obbLocal.x = (_obbLocal.x >= 0 ? 1 : -1) * (obb.halfW + e);
        } else {
          _obbLocal.z = (_obbLocal.z >= 0 ? 1 : -1) * (obb.halfD + e);
        }
        t.copy(_obbLocal).applyMatrix4(obb.matrixWorld);
      }
    }
  }
}
