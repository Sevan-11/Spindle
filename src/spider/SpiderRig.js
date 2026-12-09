import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  Mesh,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
const _vec6 = new Vector3(0, 0, 1);
const _tmp1 = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const _tmp2 = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
export class SpiderRig {
  constructor(t) {
    this.root = new Group();
    this.root.name = 'SpiderRoot';
    this.root.scale.setScalar(0.84);
    this.bodyGroup = new Group();
    this.bodyGroup.position.y = 0.13;
    this.root.add(this.bodyGroup);
    const e = new IcosahedronGeometry(0.115, 0);
    e.scale(1.06, 0.84, 1.15);
    const n = new Mesh(e, t.spiderCarapace);
    n.position.set(0, 0.01, -0.075);
    this.bodyGroup.add(n);
    const i = new Mesh(new BoxGeometry(0.16, 0.028, 0.08), t.spiderStripe);
    i.position.set(0, 0.075, -0.11);
    this.bodyGroup.add(i);
    const r = new SphereGeometry(0.036, 10, 8);
    const a = new SphereGeometry(0.023, 8, 6);
    const o = new SphereGeometry(0.0085, 5, 5);
    const c = [
      {
        x: -0.038,
        y: 0.028,
        z: -0.182,
        geom: r,
        glintOff: [-0.009, 0.012, -0.028],
      },
      {
        x: 0.038,
        y: 0.028,
        z: -0.182,
        geom: r,
        glintOff: [-0.009, 0.012, -0.028],
      },
      {
        x: -0.09,
        y: 0.026,
        z: -0.155,
        geom: a,
        glintOff: [-0.006, 0.008, -0.018],
      },
      {
        x: 0.09,
        y: 0.026,
        z: -0.155,
        geom: a,
        glintOff: [-0.006, 0.008, -0.018],
      },
    ];
    for (const p of c) {
      const S = new Mesh(p.geom, t.spiderEye);
      S.position.set(p.x, p.y, p.z);
      this.bodyGroup.add(S);
      const y = new Mesh(o, t.spiderEyeGlint);
      y.position.set(p.x + p.glintOff[0], p.y + p.glintOff[1], p.z + p.glintOff[2]);
      this.bodyGroup.add(y);
    }
    this.palps = [];
    const l = new ConeGeometry(0.018, 0.075, 5);
    l.rotateX(-Math.PI * 0.65);
    for (const p of [-1, 1]) {
      const S = new Mesh(l, t.spiderStripe);
      S.position.set(p * 0.05, -0.03, -0.185);
      this.bodyGroup.add(S);
      this.palps.push({
        mesh: S,
        side: p,
      });
    }
    this.abdomenGroup = new Group();
    this.abdomenGroup.position.set(0, 0.015, 0.13);
    this.bodyGroup.add(this.abdomenGroup);
    const h = new IcosahedronGeometry(0.135, 1);
    h.scale(0.95, 0.85, 1.28);
    const u = new Mesh(h, t.spiderAbdomen);
    this.abdomenGroup.add(u);
    const d = new Mesh(new BoxGeometry(0.16, 0.032, 0.052), t.spiderStripe);
    d.position.set(0, 0.098, -0.025);
    this.abdomenGroup.add(d);
    const f = new Mesh(new BoxGeometry(0.12, 0.028, 0.044), t.spiderStripe);
    f.position.set(0, 0.088, 0.06);
    this.abdomenGroup.add(f);
    this.spinneretLocal = new Vector3(0, 0, 0.175);
    this.legs = [];
    const g = new CylinderGeometry(0.014, 0.018, 0.155, 5);
    g.translate(0, 0.0775, 0);
    const v = new CylinderGeometry(0.008, 0.014, 0.215, 5);
    v.translate(0, -0.1075, 0);
    const m = [
      {
        z: -0.105,
        yaw: 0.62,
        femurLen: 1.05,
        tibiaLen: 1.02,
        phase: 0,
      },
      {
        z: -0.055,
        yaw: 0.18,
        femurLen: 0.96,
        tibiaLen: 0.96,
        phase: Math.PI,
      },
      {
        z: -0.005,
        yaw: -0.24,
        femurLen: 0.98,
        tibiaLen: 0.98,
        phase: 0,
      },
      {
        z: 0.045,
        yaw: -0.68,
        femurLen: 1.15,
        tibiaLen: 1.12,
        phase: Math.PI,
      },
    ];
    for (let p = 0; p < 4; p++) {
      const S = m[p];
      for (const y of [-1, 1]) {
        const _ = new Group();
        _.position.set(y * 0.085, -0.01, S.z);
        _.rotation.y = y * S.yaw;
        this.bodyGroup.add(_);
        const C = new Group();
        _.add(C);
        const E = new Mesh(g, t.spiderLeg);
        E.scale.set(1, S.femurLen, 1);
        E.rotation.z = -y * 1.02;
        C.add(E);
        const R = new Group();
        const D = 0.155 * S.femurLen;
        R.position.set(y * Math.sin(1.02) * D, Math.cos(1.02) * D, 0);
        C.add(R);
        const b = new Mesh(v, t.spiderLeg);
        b.scale.set(1, S.tibiaLen, 1);
        b.rotation.z = y * 0.34;
        R.add(b);
        const x = S.phase + (y > 0 ? Math.PI : 0);
        this.legs.push({
          hipPivot: _,
          femurPivot: C,
          kneePivot: R,
          side: y,
          pairIndex: p,
          baseYaw: y * S.yaw,
          phase: x,
        });
      }
    }
    this.shadowMesh = new Mesh(new PlaneGeometry(0.56, 0.56), t.contactShadow);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.renderOrder = 2;
    this.gaitPhase = 0;
    this.idleTime = 0;
    this.landSquash = 0;
  }
  triggerLandPulse(t = 1) {
    this.landSquash = Math.min(1, Math.max(this.landSquash, t));
  }
  getSpinneretWorldPos(t = new Vector3()) {
    this.root.updateMatrixWorld(true);
    t.copy(this.spinneretLocal);
    this.abdomenGroup.localToWorld(t);
    return t;
  }
  update(
    t,
    {
      speed: e = 0,
      grounded: n = true,
      isFocusing: i = false,
      isSwinging: r = false,
      isSprinting: s = false,
      velocityY: a = 0,
    },
  ) {
    this.idleTime += t;
    this.landSquash = Math.max(0, this.landSquash - t * 5.2);
    const o = n ? Math.min(1, e / 3.2) : 0;
    this.gaitPhase += t * (n ? e * 12.5 : 3);
    const c = i ? -0.048 : s && n ? -0.024 : 0;
    const l = -this.landSquash * 0.045;
    const h = n ? Math.sin(this.idleTime * 3.4) * 0.008 : 0;
    const u = o * Math.abs(Math.sin(this.gaitPhase)) * 0.015;
    this.bodyGroup.position.y = 0.13 + c + l + h + u;
    let d = 0;
    if (i) {
      d = 0.24;
    } else if (!n) {
      d = Math.max(-0.45, Math.min(0.45, a * 0.045));
    } else if (s) {
      d = -0.16;
    }
    this.bodyGroup.rotation.x += (d - this.bodyGroup.rotation.x) * Math.min(1, t * 14);
    const f = 1 + this.landSquash * 0.14;
    const g = 1 - this.landSquash * 0.16;
    this.bodyGroup.scale.set(f, g, f);
    for (let v = 0; v < this.palps.length; v++) {
      const m = this.palps[v];
      m.mesh.rotation.x = Math.sin(this.idleTime * 5.2 + m.side * 1.4) * 0.18;
    }
    const stride = s ? 1.25 : 1;
    for (let v = 0; v < this.legs.length; v++) {
      const m = this.legs[v];
      if (n) {
        const p = Math.sin(this.gaitPhase + m.phase);
        const S = Math.max(0, Math.cos(this.gaitPhase + m.phase));
        const y = p * 0.24 * o * stride;
        const _ = S * 0.34 * o * stride;
        const C = i ? (m.pairIndex === 3 ? 0.32 : 0.16) : 0;
        m.hipPivot.rotation.y = m.baseYaw + y;
        m.femurPivot.rotation.z = m.side * (_ + C);
        m.kneePivot.rotation.z = -m.side * (_ * 0.45 + C * 0.5);
      } else if (r) {
        const reach = m.pairIndex <= 1 ? 0.42 : -0.34;
        const p = Math.sin(this.idleTime * 7.5 + m.phase) * 0.1;
        m.hipPivot.rotation.y = m.baseYaw + m.side * reach + p;
        m.femurPivot.rotation.z = m.side * (m.pairIndex <= 1 ? 0.52 : 0.22);
        m.kneePivot.rotation.z = m.side * (m.pairIndex <= 1 ? -0.18 : 0.22);
      } else {
        const p = m.pairIndex <= 1 ? 0.36 : -0.28;
        m.hipPivot.rotation.y = m.baseYaw + m.side * p;
        m.femurPivot.rotation.z = m.side * (0.38 - a * 0.014);
        m.kneePivot.rotation.z = m.side * (m.pairIndex <= 1 ? -0.1 : 0.2);
      }
    }
  }
  updateShadow(t, e, n = true, i = null) {
    if (n && i) {
      this.shadowMesh.visible = true;
      this.shadowMesh.position.copy(t).addScaledVector(i, 0.012);
      if (i.z < -0.999) {
        this.shadowMesh.quaternion.copy(_tmp2);
      } else {
        this.shadowMesh.quaternion.setFromUnitVectors(_vec6, i);
      }
      this.shadowMesh.scale.setScalar(0.92);
      this.shadowMesh.material.opacity = 0.68;
      return;
    }
    if (!e) {
      this.shadowMesh.visible = false;
      return;
    }
    const r = Math.max(0, t.y - e.y);
    if (r > 16) {
      this.shadowMesh.visible = false;
      return;
    }
    this.shadowMesh.visible = true;
    this.shadowMesh.position.set(t.x, e.y + 0.012, t.z);
    this.shadowMesh.quaternion.copy(_tmp1);
    const a = Math.max(0.14, 1 - r / 16);
    const o = Math.max(0.42, 0.92 - r * 0.032);
    this.shadowMesh.scale.setScalar(o);
    this.shadowMesh.material.opacity = 0.68 * a;
  }
}
