import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the symmetrical buttercream/oatmeal abdomen markings on the 3D unit sphere
 * (+Z = rear spinnerets, -Z = front toward head, +Y = dorsal back) with smooth plush edges.
 */
function _abdomenMarkingMask(nx, ny, nz, jitter = 0) {
  const ax = Math.abs(nx);
  let m = 0;

  // 1. Bold Front-Top Shoulder Patches (clearly peeking left/right over the head in Front view!)
  {
    const px = ax - 0.44;
    const py = ny - 0.72;
    const pz = nz + 0.34;
    const d = Math.hypot(px * 0.9, py * 1.35, pz * 1.0);
    m = Math.max(m, 1 - _smoothstep(0.18, 0.24, d + jitter));
  }

  // 2. Bold Smiling Crescent Arc sweeping across mid-dorsal/side flanks (signature 3/4 & Side feature!)
  {
    const arcY = 0.26 + Math.pow(ax * 1.15, 2) * 0.28;
    const arcZ = 0.28 - ax * 0.38;
    const dy = ny - arcY;
    const dz = nz - arcZ;
    const d = Math.hypot(dy * 1.25, dz * 1.15);
    const span = _smoothstep(0.16, 0.32, ax) * (1 - _smoothstep(0.84, 0.98, ax));
    m = Math.max(m, (1 - _smoothstep(0.125, 0.185, d + jitter)) * span);
  }

  // 3. Pair of crisp dorsal spots above the smile (3/4 & Top views)
  {
    const d = Math.hypot((ax - 0.27) * 1.05, (ny - 0.72) * 1.1, (nz - 0.28) * 1.05);
    m = Math.max(m, 1 - _smoothstep(0.105, 0.15, d + jitter * 0.5));
  }

  // 4. Rear-dorsal "eye" spots (+Z rear view, upper pair)
  {
    const d = Math.hypot((ax - 0.29) * 1.08, (ny - 0.36) * 1.08, (nz - 0.87) * 0.85);
    m = Math.max(m, 1 - _smoothstep(0.11, 0.155, d + jitter * 0.5));
  }

  // 5. Rear-lower angled teardrop spots (+Z rear view, lower pair above spinnerets)
  {
    const px = ax - 0.31;
    const py = ny + 0.04;
    const pz = nz - 0.94;
    const ca = Math.cos(0.58);
    const sa = Math.sin(0.58);
    const rx = px * ca - py * sa;
    const ry = px * sa + py * ca;
    const d = Math.hypot(rx * 1.4, ry * 0.9, pz * 0.85);
    m = Math.max(m, 1 - _smoothstep(0.12, 0.17, d + jitter * 0.5));
  }

  return Math.max(0, Math.min(1, m));
}

function _configureTexture(tex, { isColor = false } = {}) {
  if (isColor) tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates smooth velvety chocolate-and-buttercream fur textures for Spindle's
 * abdomen, cephalothorax, banded dark legs, fluffy cream pedipalps, soft halo shells,
 * and crisp window-pane eye catchlights. Returns null in headless Node.
 */
export function createSpindleFurTextures() {
  if (typeof document === 'undefined') return null;

  // -------------------------------------------------------------------------
  // 1. Abdomen Smooth Velvety Fur Albedo + Subtle Micro-Bump (512x256)
  // -------------------------------------------------------------------------
  const aw = 512;
  const ah = 256;
  const abdColCanvas = document.createElement('canvas');
  abdColCanvas.width = aw;
  abdColCanvas.height = ah;
  const aCtx = abdColCanvas.getContext('2d');

  const abdBumpCanvas = document.createElement('canvas');
  abdBumpCanvas.width = aw;
  abdBumpCanvas.height = ah;
  const abCtx = abdBumpCanvas.getContext('2d');

  if (aCtx && abCtx) {
    const colImg = aCtx.createImageData(aw, ah);
    const bumpImg = abCtx.createImageData(aw, ah);
    const cData = colImg.data;
    const bData = bumpImg.data;

    for (let y = 0; y < ah; y++) {
      const v = 1 - (y + 0.5) / ah;
      const theta = (1 - v) * Math.PI;
      const sinT = Math.sin(theta);
      const ny = Math.cos(theta);

      for (let x = 0; x < aw; x++) {
        const u = (x + 0.5) / aw;
        const phi = u * Math.PI * 2;
        const nx = -Math.cos(phi) * sinT;
        const nz = Math.sin(phi) * sinT;

        // Subtle high-frequency fuzz edge jitter only (zero blotchy waves!)
        const micro = Math.sin(u * 1240 + v * 310) * Math.cos(v * 680 - u * 440);
        const hairJitter = micro * 0.011;

        // Deep velvety dark-chocolate base warming softly on crown so buttercream pops!
        const crownLift = _smoothstep(0.0, 0.95, ny);
        const bellyShade = _smoothstep(0.15, -0.82, ny);
        const baseR = 32 + crownLift * 28 - bellyShade * 12 + micro * 2;
        const baseG = 21 + crownLift * 19 - bellyShade * 8 + micro * 1.5;
        const baseB = 14 + crownLift * 13 - bellyShade * 6 + micro * 1.2;

        const mask = _abdomenMarkingMask(nx, ny, nz, hairJitter);
        // Rich warm buttercream markings
        const crR = 238 + micro * 4;
        const crG = 210 + micro * 4;
        const crB = 152 + micro * 3;

        const idx = (y * aw + x) * 4;
        cData[idx] = Math.max(0, Math.min(255, baseR + (crR - baseR) * mask));
        cData[idx + 1] = Math.max(0, Math.min(255, baseG + (crG - baseG) * mask));
        cData[idx + 2] = Math.max(0, Math.min(255, baseB + (crB - baseB) * mask));
        cData[idx + 3] = 255;

        const bumpVal = Math.max(0, Math.min(255, 128 + micro * 16));
        bData[idx] = bumpVal;
        bData[idx + 1] = bumpVal;
        bData[idx + 2] = bumpVal;
        bData[idx + 3] = 255;
      }
    }
    aCtx.putImageData(colImg, 0, 0);
    abCtx.putImageData(bumpImg, 0, 0);

    // Fine silky combed hair strokes (delicate opacity so base reads smooth plush velvet)
    const rand = _seededRand(4217);
    aCtx.lineCap = 'round';
    abCtx.lineCap = 'round';
    for (let i = 0; i < 6500; i++) {
      const px = rand() * aw;
      const py = rand() * ah;
      const len = 3 + rand() * 6;
      const dx = len * (0.85 + rand() * 0.3);
      const dy = (rand() - 0.5) * 1.8;
      const warm = rand() > 0.42;
      aCtx.strokeStyle = warm ? 'rgba(132, 98, 70, 0.085)' : 'rgba(20, 12, 8, 0.095)';
      aCtx.lineWidth = 0.65;
      aCtx.beginPath();
      aCtx.moveTo(px, py);
      aCtx.lineTo(px + dx, py + dy);
      aCtx.stroke();

      abCtx.strokeStyle = warm ? 'rgba(210, 210, 210, 0.18)' : 'rgba(50, 50, 50, 0.16)';
      abCtx.lineWidth = 0.6;
      abCtx.beginPath();
      abCtx.moveTo(px, py);
      abCtx.lineTo(px + dx, py + dy);
      abCtx.stroke();
    }
  }

  // -------------------------------------------------------------------------
  // 2. Cephalothorax (Head) Smooth Velvety Cocoa + Soft Taupe Crown (256x128)
  // -------------------------------------------------------------------------
  const hw = 256;
  const hh = 128;
  const headCanvas = document.createElement('canvas');
  headCanvas.width = hw;
  headCanvas.height = hh;
  const hCtx = headCanvas.getContext('2d');
  if (hCtx) {
    const grad = hCtx.createLinearGradient(0, 0, 0, hh);
    grad.addColorStop(0, '#6a4e39');
    grad.addColorStop(0.28, '#4a3324');
    grad.addColorStop(0.7, '#2f1f16');
    grad.addColorStop(1, '#1d130d');
    hCtx.fillStyle = grad;
    hCtx.fillRect(0, 0, hw, hh);
    const rand = _seededRand(9901);
    hCtx.lineCap = 'round';
    for (let i = 0; i < 3600; i++) {
      const px = rand() * hw;
      const py = rand() * hh;
      const len = 2.5 + rand() * 4.5;
      const isHighlight = py < hh * 0.45 && rand() > 0.35;
      hCtx.strokeStyle = isHighlight ? 'rgba(176, 140, 108, 0.12)' : 'rgba(18, 11, 7, 0.12)';
      hCtx.lineWidth = 0.6;
      hCtx.beginPath();
      hCtx.moveTo(px, py);
      hCtx.lineTo(px + (rand() - 0.5) * 1.4, py + len);
      hCtx.stroke();
    }
  }

  // -------------------------------------------------------------------------
  // 3. Dark Chocolate Leg Fur Texture (128x128) with subtle knee bands
  // -------------------------------------------------------------------------
  const legCanvas = document.createElement('canvas');
  legCanvas.width = 128;
  legCanvas.height = 128;
  const lCtx = legCanvas.getContext('2d');
  if (lCtx) {
    const grad = lCtx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#3a271c');
    grad.addColorStop(0.16, '#4f3829');
    grad.addColorStop(0.32, '#251811');
    grad.addColorStop(0.62, '#2f1f16');
    grad.addColorStop(0.82, '#473224');
    grad.addColorStop(1, '#1e130d');
    lCtx.fillStyle = grad;
    lCtx.fillRect(0, 0, 128, 128);
    const rand = _seededRand(7331);
    for (let i = 0; i < 1200; i++) {
      const px = rand() * 128;
      const py = rand() * 128;
      lCtx.strokeStyle = rand() > 0.48 ? 'rgba(130, 96, 70, 0.11)' : 'rgba(14, 9, 6, 0.14)';
      lCtx.lineWidth = 0.6;
      lCtx.beginPath();
      lCtx.moveTo(px, py);
      lCtx.lineTo(px + (rand() - 0.5) * 1.2, py + 4 + rand() * 4);
      lCtx.stroke();
    }
  }

  // -------------------------------------------------------------------------
  // 4. Fluffy Buttercream Pedipalp Fur Texture (128x128)
  // -------------------------------------------------------------------------
  const palpCanvas = document.createElement('canvas');
  palpCanvas.width = 128;
  palpCanvas.height = 128;
  const pCtx = palpCanvas.getContext('2d');
  if (pCtx) {
    const grad = pCtx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#d2b48a');
    grad.addColorStop(0.35, '#edd7ac');
    grad.addColorStop(0.85, '#f4e3c0');
    grad.addColorStop(1, '#e0c28e');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 128, 128);
    const rand = _seededRand(5113);
    for (let i = 0; i < 1100; i++) {
      const px = rand() * 128;
      const py = rand() * 128;
      pCtx.strokeStyle = rand() > 0.4 ? 'rgba(255, 248, 232, 0.25)' : 'rgba(156, 120, 78, 0.14)';
      pCtx.lineWidth = 0.65;
      pCtx.beginPath();
      pCtx.moveTo(px, py);
      pCtx.lineTo(px + (rand() - 0.5) * 1.8, py + 5 + rand() * 5);
      pCtx.stroke();
    }
  }

  // -------------------------------------------------------------------------
  // 5. Soft Silky Fur-Shell Alpha Maps (smooth feathered fuzz, zero harsh stippling)
  // -------------------------------------------------------------------------
  const shellAlphas = [0.72, 0.48, 0.28].map((density, layerIdx) => {
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 256;
    sCanvas.height = 256;
    const sCtx = sCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#000000';
      sCtx.fillRect(0, 0, 256, 256);
      const rand = _seededRand(3100 + layerIdx * 977);
      const count = Math.round(9200 * density);
      for (let i = 0; i < count; i++) {
        const px = rand() * 256;
        const py = rand() * 256;
        const rad = 0.55 + (1 - layerIdx * 0.2) * rand() * 1.05;
        const g = Math.round(140 + rand() * 115);
        sCtx.fillStyle = `rgb(${g},${g},${g})`;
        sCtx.beginPath();
        sCtx.arc(px, py, rad, 0, Math.PI * 2);
        sCtx.fill();
      }
    }
    return _configureTexture(new CanvasTexture(sCanvas), { isColor: false });
  });

  // -------------------------------------------------------------------------
  // 6. Crisp Petite Window-Pane Eye Catchlight (soulful glossy obsidian read)
  // -------------------------------------------------------------------------
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 128;
  eyeCanvas.height = 128;
  const eCtx = eyeCanvas.getContext('2d');
  if (eCtx) {
    eCtx.clearRect(0, 0, 128, 128);
    // Primary sunlit window pane (compact, upper-left)
    eCtx.save();
    eCtx.translate(50, 44);
    eCtx.rotate(-0.18);
    eCtx.fillStyle = 'rgba(255, 252, 240, 0.92)';
    eCtx.beginPath();
    eCtx.roundRect(-10, -11, 20, 19, 4.5);
    eCtx.fill();
    eCtx.strokeStyle = 'rgba(30, 24, 18, 0.28)';
    eCtx.lineWidth = 1.9;
    eCtx.beginPath();
    eCtx.moveTo(0, -11);
    eCtx.lineTo(0, 8);
    eCtx.moveTo(-10, -1.5);
    eCtx.lineTo(10, -1.5);
    eCtx.stroke();
    eCtx.restore();

    // Subtle tiny secondary warm bounce dot (lower-right)
    const rg = eCtx.createRadialGradient(80, 78, 0.5, 80, 78, 7.5);
    rg.addColorStop(0, 'rgba(255, 240, 206, 0.65)');
    rg.addColorStop(1, 'rgba(255, 240, 206, 0)');
    eCtx.fillStyle = rg;
    eCtx.beginPath();
    eCtx.arc(80, 78, 7.5, 0, Math.PI * 2);
    eCtx.fill();
  }

  return {
    abdomenMap: _configureTexture(new CanvasTexture(abdColCanvas), { isColor: true }),
    abdomenBump: _configureTexture(new CanvasTexture(abdBumpCanvas), { isColor: false }),
    headMap: _configureTexture(new CanvasTexture(headCanvas), { isColor: true }),
    legMap: _configureTexture(new CanvasTexture(legCanvas), { isColor: true }),
    palpMap: _configureTexture(new CanvasTexture(palpCanvas), { isColor: true }),
    shellAlphas,
    eyeGlintMap: _configureTexture(new CanvasTexture(eyeCanvas), { isColor: true }),
  };
}
