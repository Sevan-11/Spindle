import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function createGearGeometry({
  outerRadius: s = 6,
  innerRimRadius: t = 4.2,
  hubRadius: e = 1.65,
  toothCount: n = 22,
  toothDepth: i = 0.72,
  thickness: r = 1.15,
  spokeCount: a = 6,
  spokeHalfWidth: o = 0.56,
  orientation: c = 'horizontal',
  axleLength: l = 8,
  axleOffset: h = 0,
  brassMaterial: u,
  accentMaterial: d,
  ironMaterial: f,
}) {
  const g = new Group();
  const v = [];
  const m = r * 0.5;
  const p = Math.max(20, n);
  v.push(buildToothPrism(t, s, r, p));
  const S = (Math.PI * 2 * s) / n;
  const y = S * 0.48;
  const _ = S * 0.28;
  const C = buildToothWedge(y, _, i + 0.14, r * 0.96);
  const E = new Matrix4();
  const R = new Matrix4();
  const D = new Matrix4();
  for (let I = 0; I < n; I++) {
    const O = (I / n) * Math.PI * 2;
    const rt = C.clone();
    D.makeTranslation(s - 0.12, 0, 0);
    R.makeRotationY(-O);
    E.multiplyMatrices(R, D);
    rt.applyMatrix4(E);
    v.push(rt);
  }
  C.dispose();
  const b = e * 0.45;
  const x = t + 0.22;
  const P = Math.max(0.4, x - b);
  const F = (b + x) * 0.5;
  const N = o * 2;
  const q = r * 0.88;
  for (let I = 0; I < a; I++) {
    const O = (I / a) * Math.PI * 2;
    const rt = new BoxGeometry(P, q, N);
    D.makeTranslation(F, 0, 0);
    R.makeRotationY(-O);
    E.multiplyMatrices(R, D);
    rt.applyMatrix4(E);
    v.push(rt);
  }
  const $ = new CylinderGeometry(e, e * 1.03, r * 0.98, 12);
  v.push($);
  const U = v.map((I) => {
    const O = I.index ? I.toNonIndexed() : I;
    O.deleteAttribute('uv');
    return O;
  });
  const Y = mergeGeometries(U, false);
  for (const I of U) {
    I.dispose();
  }
  orientGearGeometry(Y, c);
  Y.computeVertexNormals();
  const B = new Mesh(Y, u);
  B.name = 'gear-body';
  g.add(B);
  const tt = new TorusGeometry(
    (t + s) * 0.5,
    Math.min(0.12, r * 0.12),
    4,
    Math.max(16, Math.min(24, n)),
  );
  tt.rotateX(Math.PI / 2);
  tt.translate(0, m * 0.96, 0);
  orientGearGeometry(tt, c);
  g.add(new Mesh(tt, d || u));
  const nt = [];
  const X = new CylinderGeometry(e * 0.58, e * 0.66, r * 1.32, 8);
  nt.push(X);
  if (l > 0.1) {
    const I = Math.max(0.42, e * 0.32);
    const O = new CylinderGeometry(I, I, l, 8);
    O.translate(0, h, 0);
    nt.push(O);
  }
  const Z = nt.map((I) => {
    const O = I.index ? I.toNonIndexed() : I;
    O.deleteAttribute('uv');
    return O;
  });
  const ot = mergeGeometries(Z, false);
  for (const I of Z) {
    I.dispose();
  }
  orientGearGeometry(ot, c);
  ot.computeVertexNormals();
  g.add(new Mesh(ot, f));
  return g;
}
function orientGearGeometry(s, t) {
  if (t === 'vertical') {
    s.rotateX(Math.PI / 2);
  } else if (t === 'verticalX') {
    s.rotateZ(-Math.PI / 2);
  }
}
function buildToothPrism(s, t, e, n) {
  const i = e * 0.5;
  const r = [];
  const a = (c, l, h, u) => {
    r.push(
      c[0],
      c[1],
      c[2],
      l[0],
      l[1],
      l[2],
      h[0],
      h[1],
      h[2],
      c[0],
      c[1],
      c[2],
      h[0],
      h[1],
      h[2],
      u[0],
      u[1],
      u[2],
    );
  };
  for (let c = 0; c < n; c++) {
    const l = (c / n) * Math.PI * 2;
    const h = ((c + 1) / n) * Math.PI * 2;
    const u = Math.cos(l);
    const d = Math.sin(l);
    const f = Math.cos(h);
    const g = Math.sin(h);
    const v = [u * s, i, d * s];
    const m = [f * s, i, g * s];
    const p = [u * t, i, d * t];
    const S = [f * t, i, g * t];
    const y = [u * s, -i, d * s];
    const _ = [f * s, -i, g * s];
    const C = [u * t, -i, d * t];
    const E = [f * t, -i, g * t];
    a(p, v, m, S);
    a(y, C, E, _);
    a(C, p, S, E);
    a(v, y, _, m);
  }
  const o = new BufferGeometry();
  o.setAttribute('position', new Float32BufferAttribute(r, 3));
  o.computeVertexNormals();
  return o;
}
function buildToothWedge(s, t, e, n) {
  const i = s * 0.5;
  const r = t * 0.5;
  const a = n * 0.5;
  const o = [0, -a, -i];
  const c = [0, -a, i];
  const l = [0, a, -i];
  const h = [0, a, i];
  const u = [e, -a, -r];
  const d = [e, -a, r];
  const f = [e, a, -r];
  const g = [e, a, r];
  const v = [];
  const m = (S, y, _, C) => {
    v.push(
      S[0],
      S[1],
      S[2],
      y[0],
      y[1],
      y[2],
      _[0],
      _[1],
      _[2],
      S[0],
      S[1],
      S[2],
      _[0],
      _[1],
      _[2],
      C[0],
      C[1],
      C[2],
    );
  };
  m(l, h, g, f);
  m(c, o, u, d);
  m(g, d, u, f);
  m(l, o, c, h);
  m(h, c, d, g);
  m(f, u, o, l);
  const p = new BufferGeometry();
  p.setAttribute('position', new Float32BufferAttribute(v, 3));
  p.computeVertexNormals();
  return p;
}
