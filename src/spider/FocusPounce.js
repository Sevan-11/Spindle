import {
  CircleGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { GRAVITY } from '../config/constants.js';
const _vec7 = new Vector3(0, 1, 0);
const _obj1 = new Object3D();
const _vec8 = new Vector3();
const _vec9 = new Vector3();
const _vec10 = new Vector3();
const _vec11 = new Vector3();
const _vec12 = new Vector3();
const _vec13 = new Vector3();
const _vec14 = new Vector3();
const _vec15 = new Vector3();
const _vec16 = new Vector3();
const _vec17 = new Vector3();
export class FocusPounce {
  constructor(t, e) {
    this.collisionWorld = e;
    this.isActive = false;
    this.timeScale = 1;
    this.launchVel = new Vector3();
    this.hasLanding = false;
    this.landingPos = new Vector3();
    this.landingNormal = new Vector3(0, 1, 0);
    this.dotCount = 26;
    const n = new OctahedronGeometry(0.056, 0);
    this.dotMatValid = new MeshBasicMaterial({
      color: 0x7effdc,
      transparent: true,
      opacity: 0.96,
      fog: false,
    });
    this.dotMatWarn = new MeshBasicMaterial({
      color: 0xf7d77c,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    this.dotsMesh = new InstancedMesh(n, this.dotMatValid, this.dotCount);
    this.dotsMesh.visible = false;
    this.dotsMesh.frustumCulled = false;
    this.dotsMesh.renderOrder = 10;
    t.add(this.dotsMesh);
    this.reticleGroup = new Group();
    this.reticleGroup.visible = false;
    this.reticleGroup.renderOrder = 11;
    const i = new Mesh(
      new RingGeometry(0.32, 0.44, 24),
      new MeshBasicMaterial({
        color: 0x62f2c5,
        transparent: true,
        opacity: 0.92,
        side: DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    );
    i.rotation.x = -Math.PI / 2;
    const r = new Mesh(
      new CircleGeometry(0.11, 14),
      new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        side: DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    );
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.01;
    this.reticleOuterMat = i.material;
    this.reticleGroup.add(i, r);
    t.add(this.reticleGroup);
    this.pulse = 0;
  }
  begin() {
    this.isActive = true;
  }
  cancel() {
    this.isActive = false;
    this.timeScale = 1;
    this.dotsMesh.visible = false;
    this.reticleGroup.visible = false;
  }
  release(t = new Vector3()) {
    this.isActive = false;
    this.dotsMesh.visible = false;
    this.reticleGroup.visible = false;
    return t.copy(this.launchVel);
  }
  update(t, e, n, i, r, a) {
    this.pulse += t;
    const o = this.isActive && a ? 0.25 : 1;
    this.timeScale += (o - this.timeScale) * Math.min(1, t * 18);
    if (!this.isActive || !a) {
      this.dotsMesh.visible = false;
      this.reticleGroup.visible = false;
      return;
    }
    const c = e.pos;
    const l = e.surfaceNormal || _vec7;
    const h = e.forward;
    r.getBasisVectors(_vec13, _vec14, _vec15);
    const u = Math.min(1, Math.hypot(n, i));
    if (u > 0.12) {
      const _ = Math.max(-1, Math.min(1, _vec14.dot(l)));
      if (_ > 0.9995) {
        _vec16.copy(_vec15);
        _vec17.copy(_vec13);
      } else if (_ < -0.35) {
        _vec16.copy(_vec15).addScaledVector(l, -_vec15.dot(l));
        if (_vec16.lengthSq() < 1e-4) {
          _vec16.copy(h).addScaledVector(l, -h.dot(l));
        }
        if (_vec16.lengthSq() < 1e-4) {
          _vec16.set(0, 0, -1).addScaledVector(l, l.z);
        }
        _vec16.normalize();
        _vec17.copy(_vec13).addScaledVector(l, -_vec13.dot(l));
        if (_vec17.lengthSq() < 1e-4) {
          _vec17.crossVectors(l, _vec16);
        }
        _vec17.normalize();
      } else {
        const C = new Quaternion().setFromUnitVectors(_vec14, l);
        _vec16.copy(_vec15).applyQuaternion(C).normalize();
        _vec17.copy(_vec13).applyQuaternion(C).normalize();
      }
      _vec12.copy(_vec17).multiplyScalar(n).addScaledVector(_vec16, -i).normalize();
    } else {
      _vec12.copy(h).normalize();
    }
    const d = 0.55 + 0.45 * u;
    if (l.y > 0.7) {
      const _ = 4.6 + 4.4 * d;
      const C = 10.6 + 3.6 * d;
      this.launchVel.set(_vec12.x * _, C, _vec12.z * _);
      if (e.ridingGear) {
        const E = e.ridingGear;
        const R = c.x - E.cx;
        const D = c.z - E.cz;
        this.launchVel.x += E.angularVelocity * D;
        this.launchVel.z += -E.angularVelocity * R;
      }
    } else if (l.y < -0.7) {
      const _ = 5.4 + 4.2 * d;
      const C = 2.4 + 0.8 * d;
      this.launchVel.copy(_vec12).multiplyScalar(_).addScaledVector(l, C);
      this.launchVel.y = Math.min(this.launchVel.y, -1.8);
    } else {
      const _ = 5.8 + 2.8 * d;
      const C = 3.8 + 3.2 * d;
      this.launchVel.copy(l).multiplyScalar(_).addScaledVector(_vec12, C);
      this.launchVel.y = Math.max(4.5, Math.min(10.5, this.launchVel.y + 6.2));
    }
    const f = c.x + l.x * 0.14;
    const g = c.y + l.y * 0.14;
    const v = c.z + l.z * 0.14;
    const m = 1.55;
    const p = 56;
    const S = m / p;
    let y = m;
    this.hasLanding = false;
    this.landingNormal.copy(_vec7);
    _vec9.set(f, g, v);
    for (let _ = 1; _ <= p; _++) {
      const C = (_ - 1) * S;
      const E = _ * S;
      const R = f + this.launchVel.x * E;
      const D = g + this.launchVel.y * E + 0.5 * GRAVITY * E * E;
      const b = v + this.launchVel.z * E;
      _vec8.set(R, D, b);
      if (E > 0.09) {
        _vec10.subVectors(_vec8, _vec9);
        const P = _vec10.length();
        if (P > 1e-4) {
          _vec11.copy(_vec10).divideScalar(P);
          const F = S / P;
          const N = this.collisionWorld.raycastSurface(_vec9, _vec11, P + 0.08, 0.14, C, F);
          if (N) {
            if (N.climbable === false) {
              this.hasLanding = false;
              y = (_ - 1 + Math.min(1, N.distance / P)) * S;
              break;
            }
            this.hasLanding = true;
            this.landingPos.copy(N.point);
            this.landingNormal.copy(N.normal);
            y = (_ - 1 + Math.min(1, N.distance / P)) * S;
            break;
          }
        }
      }
      const x = this.collisionWorld.shaftBounds;
      if (R < x.minX || R > x.maxX || b < x.minZ || b > x.maxZ) {
        y = E;
        break;
      }
      _vec9.copy(_vec8);
    }
    this.dotsMesh.visible = true;
    this.dotsMesh.material = this.hasLanding ? this.dotMatValid : this.dotMatWarn;
    for (let _ = 0; _ < this.dotCount; _++) {
      const C = (_ + 1) / (this.dotCount + 1);
      const E = C * y;
      const R = f + this.launchVel.x * E;
      const D = g + this.launchVel.y * E + 0.5 * GRAVITY * E * E;
      const b = v + this.launchVel.z * E;
      const x = (1.15 - C * 0.45) * (0.92 + 0.14 * Math.sin(this.pulse * 8 - _ * 0.4));
      _obj1.position.set(R, D, b);
      _obj1.rotation.set(0, this.pulse * 2 + _ * 0.2, 0);
      _obj1.scale.setScalar(x);
      _obj1.updateMatrix();
      this.dotsMesh.setMatrixAt(_, _obj1.matrix);
    }
    this.dotsMesh.instanceMatrix.needsUpdate = true;
    if (this.hasLanding) {
      this.reticleGroup.visible = true;
      this.reticleGroup.position.copy(this.landingPos).addScaledVector(this.landingNormal, 0.04);
      if (this.landingNormal.y < -0.999) {
        this.reticleGroup.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
      } else {
        this.reticleGroup.quaternion.setFromUnitVectors(_vec7, this.landingNormal);
      }
      const _ = 0.94 + 0.1 * Math.sin(this.pulse * 7.5);
      this.reticleGroup.scale.setScalar(_);
      this.reticleOuterMat.color.setHex(0x62f2c5);
    } else {
      const _ = y;
      this.reticleGroup.visible = true;
      this.reticleGroup.position.set(
        f + this.launchVel.x * _,
        g + this.launchVel.y * _ + 0.5 * GRAVITY * _ * _,
        v + this.launchVel.z * _,
      );
      this.reticleGroup.quaternion.identity();
      this.reticleGroup.scale.setScalar(0.75);
      this.reticleOuterMat.color.setHex(0xf2cf78);
    }
  }
}
