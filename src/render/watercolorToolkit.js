import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Fog,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
} from 'three';

let _cachedMaterials = null;
const _inkMatCache = new Map();
let _moteSpriteTex = null;

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _makeCanvasTex(seed, paintFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const rng = _seededRand(seed);
  if (ctx) {
    paintFn(ctx, rng, 256, 256);
    // Subtle watercolor paper-grain tooth
    for (let i = 0; i < 650; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const a = 0.025 + rng() * 0.03;
      ctx.fillStyle = rng() > 0.5 ? `rgba(255,250,240,${a})` : `rgba(58,40,30,${a})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function _paintWash(ctx, rng, w, h, baseHex, blotColors, count = 42) {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 18 + rng() * 54;
    const col = blotColors[Math.floor(rng() * blotColors.length)];
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function getStorybookMaterials() {
  if (_cachedMaterials) return _cachedMaterials;

  const oakTex = _makeCanvasTex(101, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#9e6f43', ['rgba(130,84,46,0.22)', 'rgba(196,150,96,0.20)'], 36);
    ctx.strokeStyle = 'rgba(66,42,26,0.26)';
    for (let y = 0; y < h; y += 6) {
      ctx.lineWidth = 0.8 + rng() * 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.04 + y * 0.1) * 1.8 + (rng() - 0.5) * 1.5);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(58,40,30,0.34)';
    ctx.lineWidth = 1.4;
    for (let p = 64; p < h; p += 64) {
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  });

  const stoneTex = _makeCanvasTex(202, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#a89f93', ['rgba(130,136,144,0.26)', 'rgba(204,186,158,0.22)'], 48);
    const rows = 4;
    const rh = h / rows;
    ctx.strokeStyle = 'rgba(64,52,44,0.32)';
    ctx.lineWidth = 2;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = (r % 2) * 42;
      for (let c = 0; c < 4; c++) {
        const x = (c * 64 + off) % w;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(222,208,186,0.14)' : 'rgba(98,108,122,0.14)';
        ctx.fillRect(x + 2, y + 2, 60, rh - 4);
        ctx.strokeRect(x, y, 64, rh);
      }
    }
  });

  const plasterTex = _makeCanvasTex(303, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#eee1c9', ['rgba(226,204,174,0.28)', 'rgba(255,248,236,0.26)', 'rgba(180,168,158,0.14)'], 55);
  });

  const sageTex = _makeCanvasTex(404, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#7d927c', ['rgba(94,116,96,0.24)', 'rgba(156,174,148,0.22)'], 40);
    ctx.strokeStyle = 'rgba(54,48,38,0.22)';
    ctx.lineWidth = 1.2;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });

  const brickTex = _makeCanvasTex(505, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#b96d54', ['rgba(158,82,62,0.25)', 'rgba(218,142,108,0.22)'], 40);
    const rh = 32;
    ctx.strokeStyle = 'rgba(72,46,36,0.28)';
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 8; r++) {
      const off = (r % 2) * 32;
      for (let c = 0; c < 4; c++) {
        ctx.strokeRect((c * 64 + off) % w, r * rh, 64, rh);
      }
    }
  });

  const shingleTex = _makeCanvasTex(606, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#bf6244', ['rgba(232,138,94,0.26)', 'rgba(116,58,48,0.22)'], 44);
    const cols = 6;
    const rows = 8;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const cx = c * cw + off;
        ctx.fillStyle = rng() > 0.45 ? 'rgba(238,146,102,0.16)' : 'rgba(92,48,44,0.16)';
        ctx.beginPath();
        ctx.arc(cx, y, cw * 0.52, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(64,36,28,0.34)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  });

  const brassTex = _makeCanvasTex(707, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#cfa14b', ['rgba(236,198,112,0.24)', 'rgba(118,86,38,0.24)'], 38);
    ctx.strokeStyle = 'rgba(92,68,30,0.18)';
    for (let i = 0; i < 60; i++) {
      const y = rng() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });

  const ironTex = _makeCanvasTex(808, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#424952', ['rgba(90,100,114,0.22)', 'rgba(34,38,44,0.26)'], 42);
  });

  const feltTex = _makeCanvasTex(909, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#2d533d', ['rgba(66,108,82,0.22)', 'rgba(26,52,38,0.26)'], 46);
  });

  const parchmentTex = _makeCanvasTex(1010, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#f2e6cc', ['rgba(222,200,164,0.26)', 'rgba(255,250,238,0.24)'], 42);
    ctx.strokeStyle = 'rgba(84,64,46,0.16)';
    ctx.lineWidth = 1;
    for (let x = 16; x < w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 16; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });

  const grassTex = _makeCanvasTex(1111, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#789659', ['rgba(154,180,98,0.26)', 'rgba(86,118,74,0.24)'], 48);
  });

  const leatherTex = _makeCanvasTex(1212, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#6e3a28', ['rgba(104,54,36,0.26)', 'rgba(148,86,56,0.18)', 'rgba(46,24,18,0.24)'], 46);
    ctx.strokeStyle = 'rgba(218,188,142,0.32)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.setLineDash([]);
  });

  const porcelainTex = _makeCanvasTex(1313, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#f7f3e9', ['rgba(222,232,240,0.22)', 'rgba(255,252,246,0.28)'], 36);
    ctx.fillStyle = 'rgba(78,112,158,0.34)';
    ctx.fillRect(0, 10, w, 6);
    ctx.fillRect(0, 22, w, 2);
  });

  const cedarTex = _makeCanvasTex(1414, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#8c4b32', ['rgba(128,68,42,0.24)', 'rgba(176,104,64,0.18)'], 38);
    ctx.strokeStyle = 'rgba(56,28,18,0.28)';
    for (let y = 0; y < h; y += 7) {
      ctx.lineWidth = 0.8 + rng() * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.035 + y * 0.08) * 1.4);
      }
      ctx.stroke();
    }
  });

  const ivyTex = _makeCanvasTex(1515, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#3d6946', ['rgba(82,126,78,0.28)', 'rgba(32,62,42,0.28)', 'rgba(130,164,98,0.18)'], 52);
  });

  _cachedMaterials = {
    oakWood: new MeshStandardMaterial({ map: oakTex, roughness: 0.82, metalness: 0.04 }),
    cedarWood: new MeshStandardMaterial({ map: cedarTex, roughness: 0.78, metalness: 0.05 }),
    weatheredStone: new MeshStandardMaterial({ map: stoneTex, roughness: 0.88, metalness: 0.04 }),
    paintedPlaster: new MeshStandardMaterial({ map: plasterTex, roughness: 0.9, metalness: 0.02 }),
    sageTimber: new MeshStandardMaterial({ map: sageTex, roughness: 0.84, metalness: 0.04 }),
    terracottaBrick: new MeshStandardMaterial({ map: brickTex, roughness: 0.85, metalness: 0.04 }),
    terracottaShingle: new MeshStandardMaterial({ map: shingleTex, roughness: 0.8, metalness: 0.04 }),
    agedBrass: new MeshStandardMaterial({ map: brassTex, roughness: 0.35, metalness: 0.55 }),
    darkIron: new MeshStandardMaterial({ map: ironTex, roughness: 0.55, metalness: 0.45 }),
    velvetFelt: new MeshStandardMaterial({ map: feltTex, roughness: 0.95, metalness: 0.0 }),
    parchment: new MeshStandardMaterial({ map: parchmentTex, roughness: 0.92, metalness: 0.0 }),
    storybookGrass: new MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.02 }),
    leather: new MeshStandardMaterial({ map: leatherTex, roughness: 0.76, metalness: 0.06 }),
    porcelain: new MeshStandardMaterial({ map: porcelainTex, roughness: 0.18, metalness: 0.06 }),
    ivyLeaf: new MeshStandardMaterial({ map: ivyTex, roughness: 0.82, metalness: 0.02 }),
    creekWater: new MeshStandardMaterial({
      color: 0x4ca9b8,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
      side: DoubleSide,
    }),
    windowGlass: new MeshStandardMaterial({
      color: 0xdff2fa,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: DoubleSide,
    }),
    warmGlow: new MeshBasicMaterial({
      color: 0xffe4a6,
      transparent: true,
      opacity: 0.16,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
    lampBulb: new MeshStandardMaterial({
      color: 0xfff4d4,
      emissive: 0xffc65c,
      emissiveIntensity: 0.95,
      roughness: 0.24,
      metalness: 0.04,
    }),
  };
  return _cachedMaterials;
}

export function addInkEdges(mesh, thresholdAngle = 30, opacity = 0.28) {
  if (!mesh || !mesh.geometry) return null;
  const key = opacity.toFixed(2);
  let mat = _inkMatCache.get(key);
  if (!mat) {
    mat = new LineBasicMaterial({
      color: 0x3a281e,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    _inkMatCache.set(key, mat);
  }
  const edges = new LineSegments(new EdgesGeometry(mesh.geometry, thresholdAngle), mat);
  edges.name = 'InkEdges';
  edges.raycast = () => {};
  mesh.add(edges);
  return edges;
}

const ATMOSPHERE_PRESETS = {
  morning: {
    zenith: '#5b9cd6',
    mid: '#a8d1ec',
    horizon: '#fce4b8',
    sunColor: 0xfff0cc,
    sunIntensity: 1.25,
    sunPos: [36, 42, 40],
    hemiSky: 0xaad4f5,
    hemiGround: 0x6b7c8f,
    hemiIntensity: 0.82,
    fogColor: 0xebd9be,
    fogNear: 72,
    fogFar: 205,
    exposure: 1.04,
  },
  midday: {
    zenith: '#3a84cc',
    mid: '#87bfe8',
    horizon: '#e6eff2',
    sunColor: 0xfff8e6,
    sunIntensity: 1.38,
    sunPos: [24, 64, 22],
    hemiSky: 0x9ec9f2,
    hemiGround: 0x5c6f82,
    hemiIntensity: 0.86,
    fogColor: 0xdce6ed,
    fogNear: 80,
    fogFar: 220,
    exposure: 1.02,
  },
  golden: {
    zenith: '#386ea8',
    mid: '#84add1',
    horizon: '#f5c78a',
    sunColor: 0xffdca8,
    sunIntensity: 1.38,
    sunPos: [44, 48, 34],
    hemiSky: 0x99b8dc,
    hemiGround: 0x5d576e,
    hemiIntensity: 0.82,
    fogColor: 0xeac9a2,
    fogNear: 70,
    fogFar: 198,
    exposure: 1.06,
  },
  dusk: {
    zenith: '#2c3d72',
    mid: '#6c6896',
    horizon: '#e69b78',
    sunColor: 0xffb384,
    sunIntensity: 1.12,
    sunPos: [-42, 26, -34],
    hemiSky: 0x8288b8,
    hemiGround: 0x45415e,
    hemiIntensity: 0.78,
    fogColor: 0xc2958b,
    fogNear: 64,
    fogFar: 185,
    exposure: 1.08,
  },
  dawn: {
    zenith: '#456a9e',
    mid: '#9aaec9',
    horizon: '#f7c5ae',
    sunColor: 0xffd5b8,
    sunIntensity: 1.18,
    sunPos: [46, 30, -28],
    hemiSky: 0xa2b6db,
    hemiGround: 0x625a70,
    hemiIntensity: 0.84,
    fogColor: 0xe3c3b5,
    fogNear: 68,
    fogFar: 195,
    exposure: 1.05,
  },
};

export function applyStorybookAtmosphere(scene, renderer, preset = 'golden') {
  const cfg = ATMOSPHERE_PRESETS[preset] || ATMOSPHERE_PRESETS.golden;
  if (renderer) {
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = cfg.exposure;
  }

  // Procedural sky dome with vertical watercolor gradient + subtle warm sun glow
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, cfg.zenith);
    grad.addColorStop(0.45, cfg.mid);
    grad.addColorStop(0.76, cfg.horizon);
    grad.addColorStop(1.0, cfg.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // Warm sunlit halo disk near upper horizon
    const glow = ctx.createRadialGradient(84, 62, 2, 84, 62, 28);
    glow.addColorStop(0, 'rgba(255,248,220,0.72)');
    glow.addColorStop(0.4, 'rgba(255,222,164,0.28)');
    glow.addColorStop(1, 'rgba(255,222,164,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(48, 28, 72, 72);
  }
  const skyTex = new CanvasTexture(c);
  skyTex.colorSpace = SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

  const skyDome = new Mesh(
    new SphereGeometry(240, 20, 14),
    new MeshBasicMaterial({ map: skyTex, side: BackSide, depthWrite: false, fog: false }),
  );
  skyDome.name = 'StorybookSkyDome';
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const hemi = new HemisphereLight(cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity);
  const sun = new DirectionalLight(cfg.sunColor, cfg.sunIntensity);
  sun.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
  scene.add(hemi, sun);

  return { sun, hemi, skyDome, preset };
}

export function createFloatingMotes(bounds = { minX: -48, maxX: 48, minY: 0.5, maxY: 32, minZ: -44, maxZ: 46 }, count = 140) {
  if (!_moteSpriteTex) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      g.addColorStop(0, 'rgba(255,244,205,1)');
      g.addColorStop(0.45, 'rgba(255,220,145,0.55)');
      g.addColorStop(1, 'rgba(255,220,145,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }
    _moteSpriteTex = new CanvasTexture(c);
    _moteSpriteTex.colorSpace = SRGBColorSpace;
  }

  const rng = _seededRand(4242);
  const basePos = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sx = bounds.maxX - bounds.minX;
  const sy = bounds.maxY - bounds.minY;
  const sz = bounds.maxZ - bounds.minZ;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    basePos[i3] = bounds.minX + rng() * sx;
    basePos[i3 + 1] = bounds.minY + rng() * sy;
    basePos[i3 + 2] = bounds.minZ + rng() * sz;
    positions[i3] = basePos[i3];
    positions[i3 + 1] = basePos[i3 + 1];
    positions[i3 + 2] = basePos[i3 + 2];
    phases[i] = rng() * Math.PI * 2;
  }

  const geo = new BufferGeometry();
  const attr = new BufferAttribute(positions, 3);
  geo.setAttribute('position', attr);
  const mat = new PointsMaterial({
    map: _moteSpriteTex,
    size: 0.42,
    transparent: true,
    opacity: 0.62,
    blending: AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new Points(geo, mat);
  points.name = 'StorybookDustMotes';
  points.frustumCulled = false;

  let elapsed = 0;
  return {
    points,
    update(dt) {
      elapsed += Math.min(dt, 0.05);
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const ph = phases[i];
        positions[i3] = basePos[i3] + Math.sin(elapsed * 0.45 + ph) * 0.65;
        positions[i3 + 1] = basePos[i3 + 1] + Math.sin(elapsed * 0.7 + ph * 1.3) * 0.45;
        positions[i3 + 2] = basePos[i3 + 2] + Math.cos(elapsed * 0.4 + ph * 0.9) * 0.65;
      }
      attr.needsUpdate = true;
    },
  };
}
