import {
  Color,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  Vector3,
} from 'three';
const CONST_1 = 72;
const DATA_1 = {
  timber: 12751707,
  brass: 16767334,
  stone: 9348286,
  silk: 14219519,
  oiled_iron: 10074324,
};
export class ImpactParticles {
  constructor(t) {
    this.particles = [];
    this.cursor = 0;
    this.dummy = new Object3D();
    this.color = new Color();
    const e = new OctahedronGeometry(0.048, 0);
    const n = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.mesh = new InstancedMesh(e, n, CONST_1);
    this.mesh.instanceMatrix.setUsage(35048);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < CONST_1; i++) {
      this.particles.push({
        active: false,
        pos: new Vector3(0, -999, 0),
        vel: new Vector3(),
        age: 0,
        life: 0.4,
        scale: 1,
      });
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(1e-4);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
    t.add(this.mesh);
  }
  emitBurst(t, e = 'stone', n = 9, i = 2.6, r = null, radialOffset = 0) {
    const a = DATA_1[e] ?? 10400972;
    this.color.setHex(a);
    for (let o = 0; o < n; o++) {
      const c = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % CONST_1;
      const l = (o / n) * Math.PI * 2 + Math.random() * 0.5;
      const h = i * (0.45 + Math.random() * 0.75);
      c.active = true;
      c.age = 0;
      c.life = 0.28 + Math.random() * 0.24;
      c.scale = 0.65 + Math.random() * 0.65;
      c.pos.copy(t);
      if (radialOffset > 0) {
        c.pos.x += Math.cos(l) * radialOffset;
        c.pos.z += Math.sin(l) * radialOffset;
      }
      c.pos.y += 0.08;
      c.vel.set(
        Math.cos(l) * h,
        (r ? Math.max(0.25, r.y) : 0.75) * h * (0.65 + Math.random() * 0.6),
        Math.sin(l) * h,
      );
      this.mesh.setColorAt(this.cursor === 0 ? CONST_1 - 1 : this.cursor - 1, this.color);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }
  update(t) {
    let e = false;
    for (let n = 0; n < CONST_1; n++) {
      const i = this.particles[n];
      if (!i.active) {
        continue;
      }
      e = true;
      i.age += t;
      if (i.age >= i.life) {
        i.active = false;
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(1e-4);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(n, this.dummy.matrix);
        continue;
      }
      i.vel.y -= 9.5 * t;
      i.pos.addScaledVector(i.vel, t);
      const r = 1 - i.age / i.life;
      this.dummy.position.copy(i.pos);
      this.dummy.rotation.set(i.age * 6, i.age * 8, 0);
      this.dummy.scale.setScalar(i.scale * r);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(n, this.dummy.matrix);
    }
    if (e) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
