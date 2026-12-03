import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
export function createClockFaceTexture() {
  const t = document.createElement('canvas');
  t.width = 1024;
  t.height = 1024;
  const e = t.getContext('2d');
  const n = 1024 / 2;
  const i = 1024 / 2;
  const r = 1024 * 0.48;
  e.clearRect(0, 0, 1024, 1024);
  e.save();
  e.beginPath();
  e.arc(n, i, r, 0, Math.PI * 2);
  e.clip();
  const a = e.createRadialGradient(n, i, r * 0.05, n, i, r);
  a.addColorStop(0, '#fffcf0');
  a.addColorStop(0.45, '#ffedb8');
  a.addColorStop(0.8, '#e8bc66');
  a.addColorStop(1, '#9c6f28');
  e.fillStyle = a;
  e.fillRect(0, 0, 1024, 1024);
  e.strokeStyle = 'rgba(42, 26, 12, 0.24)';
  e.lineWidth = 4;
  for (const l of [0.22, 0.44, 0.66, 0.92]) {
    e.beginPath();
    e.arc(n, i, r * l, 0, Math.PI * 2);
    e.stroke();
  }
  for (let l = 0; l < 24; l++) {
    const h = (l / 24) * Math.PI * 2;
    const u = l % 2 === 0;
    e.strokeStyle = u ? 'rgba(22, 18, 16, 0.45)' : 'rgba(22, 18, 16, 0.18)';
    e.lineWidth = u ? 5 : 2;
    e.beginPath();
    e.moveTo(n + Math.cos(h) * r * 0.14, i + Math.sin(h) * r * 0.14);
    e.lineTo(n + Math.cos(h) * r * 0.98, i + Math.sin(h) * r * 0.98);
    e.stroke();
  }
  e.strokeStyle = '#141720';
  e.lineWidth = 16;
  e.beginPath();
  e.arc(n, i, r * 0.96, 0, Math.PI * 2);
  e.stroke();
  e.lineWidth = 10;
  e.beginPath();
  e.arc(n, i, r * 0.68, 0, Math.PI * 2);
  e.stroke();
  e.lineWidth = 6;
  e.beginPath();
  e.arc(n, i, r * 0.9, 0, Math.PI * 2);
  e.stroke();
  for (let l = 0; l < 60; l++) {
    const h = (l / 60) * Math.PI * 2 - Math.PI / 2;
    const u = l % 5 === 0;
    e.strokeStyle = '#141720';
    e.lineWidth = u ? 7 : 3;
    e.beginPath();
    e.moveTo(n + Math.cos(h) * r * 0.9, i + Math.sin(h) * r * 0.9);
    e.lineTo(n + Math.cos(h) * r * 0.955, i + Math.sin(h) * r * 0.955);
    e.stroke();
  }
  const o = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  e.fillStyle = '#11141c';
  e.textAlign = 'center';
  e.textBaseline = 'middle';
  e.font = '700 84px Georgia, "Times New Roman", serif';
  for (let l = 0; l < 12; l++) {
    const h = (l / 12) * Math.PI * 2 - Math.PI / 2;
    const u = r * 0.79;
    const d = n + Math.cos(h) * u;
    const f = i + Math.sin(h) * u;
    e.save();
    e.translate(d, f);
    e.rotate(h + Math.PI / 2);
    e.fillText(o[l], 0, 2);
    e.restore();
  }
  e.strokeStyle = '#181c26';
  e.lineWidth = 8;
  e.beginPath();
  e.arc(n, i, r * 0.24, 0, Math.PI * 2);
  e.stroke();
  for (let l = 0; l < 12; l++) {
    const h = (l / 12) * Math.PI * 2;
    e.beginPath();
    e.arc(n + Math.cos(h) * r * 0.34, i + Math.sin(h) * r * 0.34, r * 0.1, 0, Math.PI * 2);
    e.strokeStyle = 'rgba(20, 24, 34, 0.45)';
    e.lineWidth = 4;
    e.stroke();
  }
  e.fillStyle = '#141720';
  e.beginPath();
  e.arc(n, i, r * 0.08, 0, Math.PI * 2);
  e.fill();
  e.restore();
  const c = new CanvasTexture(t);
  c.colorSpace = SRGBColorSpace;
  c.anisotropy = 4;
  return c;
}
export function createLightShaftTexture() {
  const s = document.createElement('canvas');
  s.width = 128;
  s.height = 256;
  const t = s.getContext('2d');
  const e = t.createLinearGradient(0, 0, 0, 256);
  e.addColorStop(0, 'rgba(255, 246, 212, 0.0)');
  e.addColorStop(0.14, 'rgba(255, 240, 194, 0.95)');
  e.addColorStop(0.58, 'rgba(255, 224, 152, 0.45)');
  e.addColorStop(1, 'rgba(130, 200, 180, 0.0)');
  t.fillStyle = e;
  t.fillRect(0, 0, 128, 256);
  t.globalCompositeOperation = 'destination-in';
  const n = t.createLinearGradient(0, 0, 128, 0);
  n.addColorStop(0, 'rgba(255,255,255,0)');
  n.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  n.addColorStop(0.5, 'rgba(255,255,255,1)');
  n.addColorStop(0.72, 'rgba(255,255,255,0.85)');
  n.addColorStop(1, 'rgba(255,255,255,0)');
  t.fillStyle = n;
  t.fillRect(0, 0, 128, 256);
  const i = new CanvasTexture(s);
  i.colorSpace = SRGBColorSpace;
  return i;
}
export function createContactShadowTexture() {
  const t = document.createElement('canvas');
  t.width = 64;
  t.height = 64;
  const e = t.getContext('2d');
  const n = e.createRadialGradient(64 / 2, 64 / 2, 2, 64 / 2, 64 / 2, 64 / 2);
  n.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
  n.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  n.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  e.fillStyle = n;
  e.fillRect(0, 0, 64, 64);
  return new CanvasTexture(t);
}
function createTiledCanvasTexture(s, t, e = 4, n = 4, i = false) {
  const r = document.createElement('canvas');
  r.width = s;
  r.height = s;
  t(r.getContext('2d'), s);
  const a = new CanvasTexture(r);
  a.wrapS = RepeatWrapping;
  a.wrapT = RepeatWrapping;
  a.repeat.set(e, n);
  if (i) {
    a.colorSpace = SRGBColorSpace;
  }
  return a;
}
export function createWoodGrainTexture() {
  return createTiledCanvasTexture(
    128,
    (s, t) => {
      s.fillStyle = '#808080';
      s.fillRect(0, 0, t, t);
      for (let e = 0; e < t; e += 2) {
        const n = 110 + Math.floor(Math.sin(e * 0.25) * 22 + ((e * 17) % 19));
        s.fillStyle = `rgb(${n},${n},${n})`;
        s.fillRect(0, e, t, 2);
      }
      s.strokeStyle = 'rgba(40,40,40,0.45)';
      s.lineWidth = 2;
      s.beginPath();
      s.moveTo(0, t * 0.5);
      s.lineTo(t, t * 0.5);
      s.stroke();
    },
    3,
    3,
    false,
  );
}
export function createCobblestoneTexture() {
  return createTiledCanvasTexture(
    256,
    (s, t) => {
      s.fillStyle = '#252b36';
      s.fillRect(0, 0, t, t);
      const e = 8;
      const n = 8;
      const i = t / e;
      const r = t / n;
      for (let a = 0; a < e; a++) {
        const o = (a % 2) * (r * 0.5);
        for (let c = -1; c <= n; c++) {
          const l = 74 + ((a * 37 + c * 53) % 42);
          const warm = ((a * 17 + c * 29) % 14) - 6;
          s.fillStyle = `rgb(${l + warm},${l + 4},${l + 12})`;
          s.beginPath();
          s.roundRect(c * r + o + 2, a * i + 2, r - 4, i - 4, 5);
          s.fill();
        }
      }
    },
    52,
    52,
    true,
  );
}
export function createSlateRoofTexture() {
  return createTiledCanvasTexture(
    128,
    (s, t) => {
      s.fillStyle = '#334054';
      s.fillRect(0, 0, t, t);
      for (let e = 0; e < 6; e++) {
        const n = (e * t) / 6;
        const i = (e % 2) * 16;
        for (let r = -16; r < t; r += 32) {
          const a = 70 + ((e * 23 + r * 7) % 34);
          s.fillStyle = `rgb(${a},${a + 12},${a + 26})`;
          s.fillRect(r + i + 1, n + 1, 30, t / 6 - 2);
        }
      }
    },
    6,
    4,
    true,
  );
}
export function createBrickTexture() {
  return createTiledCanvasTexture(
    128,
    (s, t) => {
      s.fillStyle = '#3a3438';
      s.fillRect(0, 0, t, t);
      const e = 8;
      const n = t / e;
      for (let i = 0; i < e; i++) {
        const r = (i % 2) * 16;
        for (let a = -16; a < t; a += 32) {
          const o = 128 + ((i * 29 + a * 13) % 48);
          s.fillStyle = `rgb(${o},${Math.round(o * 0.92)},${Math.round(o * 0.88)})`;
          s.fillRect(a + r + 2, i * n + 2, 28, n - 3);
        }
      }
    },
    5,
    5,
    false,
  );
}
export function createBrushedMetalTexture() {
  return createTiledCanvasTexture(
    128,
    (s, t) => {
      s.fillStyle = '#909090';
      s.fillRect(0, 0, t, t);
      for (let e = 0; e < t; e++) {
        const n = 120 + ((e * 31) % 36);
        s.fillStyle = `rgb(${n},${n},${n})`;
        s.fillRect(0, e, t, 1);
      }
    },
    2,
    2,
    false,
  );
}
export function createWindowGlowTexture() {
  return createTiledCanvasTexture(
    128,
    (s, t) => {
      const e = s.createRadialGradient(t * 0.5, t * 0.45, 6, t * 0.5, t * 0.5, t * 0.72);
      e.addColorStop(0, '#fff9df');
      e.addColorStop(0.65, '#ffca66');
      e.addColorStop(1, '#b8681a');
      s.fillStyle = e;
      s.fillRect(0, 0, t, t);
      s.strokeStyle = '#1b1d26';
      s.lineWidth = 7;
      s.strokeRect(3.5, 3.5, t - 7, t - 7);
      s.lineWidth = 4;
      s.beginPath();
      s.moveTo(t * 0.5, 0);
      s.lineTo(t * 0.5, t);
      s.moveTo(0, t * 0.36);
      s.lineTo(t, t * 0.36);
      s.moveTo(0, t * 0.68);
      s.lineTo(t, t * 0.68);
      s.stroke();
    },
    1,
    1,
    true,
  );
}
export function createAwningStripeTexture() {
  return createTiledCanvasTexture(
    128,
    (ctx, size) => {
      const stripes = 8;
      const w = size / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#8c2a2e' : '#e5d4b0';
        ctx.fillRect(i * w, 0, w, size);
      }
      // Subtle lower shadow hem
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, 'rgba(0,0,0,0.0)');
      grad.addColorStop(0.82, 'rgba(0,0,0,0.12)');
      grad.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    },
    3,
    1,
    true,
  );
}
export function createLanternPoolTexture() {
  return createTiledCanvasTexture(
    128,
    (ctx, size) => {
      const c = size * 0.5;
      const g = ctx.createRadialGradient(c, c, 2, c, c, c);
      g.addColorStop(0, 'rgba(255, 206, 120, 0.52)');
      g.addColorStop(0.45, 'rgba(255, 168, 72, 0.22)');
      g.addColorStop(1, 'rgba(255, 140, 50, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
    1,
    1,
    true,
  );
}
export function createOiledHazardTexture() {
  return createTiledCanvasTexture(
    128,
    (ctx, size) => {
      ctx.fillStyle = '#253244';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#6f89a8';
      ctx.lineWidth = 10;
      for (let i = -size; i < size * 2; i += 28) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
      }
      ctx.strokeStyle = '#d49a38';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, size - 4, size - 4);
    },
    4,
    1,
    true,
  );
}
