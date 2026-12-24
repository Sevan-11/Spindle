import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Fog,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  TextureLoader,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { isHeroModelAvailable } from '../world/heroModelManifest.js';

let _cachedMaterials = null;
let _cachedTextures = null;
const _inkMatCache = new Map();
const _loadedTextures = [];
const _beamUniformsList = [];
const _texLoader = new TextureLoader();

// Shared watercolor shading uniforms updated automatically by applyStorybookAtmosphere()
const _wcUniforms = {
  uWcSunDir: { value: new Vector3(0.84, 0.50, 0.16).normalize() },
  uWcLitTint: { value: new Color(0xfff0cc) },
  uWcShadowTint: { value: new Color(0x6b80ad) },
  uWcRimColor: { value: new Color(0xffe1a4) },
  uWcTerminatorTint: { value: new Color(0xc7895c) },
  uWcTime: { value: 0 },
};

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _resolvePublicAsset(relPath) {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL
      ? import.meta.env.BASE_URL
      : './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = String(relPath).replace(/^\/+/, '');
  return `${cleanBase}${cleanRel}`;
}

function _loadPaintedTex(filename, { repeat = true, anisotropy = 6 } = {}) {
  const tex = _texLoader.load(_resolvePublicAsset(`assets/watercolor/${filename}`));
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = anisotropy;
  _loadedTextures.push(tex);
  return tex;
}

function _makeCanvasTex(seed, paintFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const rng = _seededRand(seed);
  if (ctx) {
    paintFn(ctx, rng, 256, 256);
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

/**
 * Injects Studio Ghibli hand-painted watercolor & ink shading into any MeshStandardMaterial:
 * - Warm sunlit apricot-gold highlights vs. luminous cool slate-blue/lavender shadows (never flat grey)
 * - Subtle world-space cold-press watercolor paper tooth & wash granulation
 * - Gentle warm pigment pooling along the shadow terminator
 * - Golden morning grazing Fresnel rim light
 */
export function applyWatercolorShader(
  material,
  {
    shadowStrength = 0.78,
    rimStrength = 0.28,
    paperScale = 0.42,
    paperStrength = 0.055,
    litLift = 0.34,
  } = {},
) {
  if (!material || material.userData?.watercolorInjected) return material;
  material.userData = material.userData || {};
  material.userData.watercolorInjected = true;
  const key = `wc2_${shadowStrength.toFixed(2)}_${rimStrength.toFixed(2)}_${paperScale.toFixed(2)}`;
  material.customProgramCacheKey = () => key;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWcSunDir = _wcUniforms.uWcSunDir;
    shader.uniforms.uWcLitTint = _wcUniforms.uWcLitTint;
    shader.uniforms.uWcShadowTint = _wcUniforms.uWcShadowTint;
    shader.uniforms.uWcRimColor = _wcUniforms.uWcRimColor;
    shader.uniforms.uWcTerminatorTint = _wcUniforms.uWcTerminatorTint;
    shader.uniforms.uWcShadowStrength = { value: shadowStrength };
    shader.uniforms.uWcRimStrength = { value: rimStrength };
    shader.uniforms.uWcPaperScale = { value: paperScale };
    shader.uniforms.uWcPaperStrength = { value: paperStrength };
    shader.uniforms.uWcLitLift = { value: litLift };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWcWorldPos;
        varying vec3 vWcWorldNormal;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wcWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wcWp = instanceMatrix * wcWp;
        #endif
        wcWp = modelMatrix * wcWp;
        vWcWorldPos = wcWp.xyz;
        vWcWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uWcSunDir;
        uniform vec3 uWcLitTint;
        uniform vec3 uWcShadowTint;
        uniform vec3 uWcRimColor;
        uniform vec3 uWcTerminatorTint;
        uniform float uWcShadowStrength;
        uniform float uWcRimStrength;
        uniform float uWcPaperScale;
        uniform float uWcPaperStrength;
        uniform float uWcLitLift;
        varying vec3 vWcWorldPos;
        varying vec3 vWcWorldNormal;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 wcN = normalize( vWcWorldNormal );
          vec3 wcV = normalize( cameraPosition - vWcWorldPos );
          vec3 wcL = normalize( uWcSunDir );
          float wcNdotL = dot( wcN, wcL );
          float wcLit = smoothstep( -0.16, 0.58, wcNdotL );
          float wcShadow = 1.0 - wcLit;

          // Subtle cold-press watercolor paper tooth & organic wash granulation
          vec3 wp = vWcWorldPos * uWcPaperScale;
          float tooth = sin( wp.x * 12.3 + wp.z * 9.7 ) * sin( wp.y * 13.7 - wp.x * 8.1 );
          float wash = sin( wp.x * 1.45 + sin( wp.z * 1.15 ) ) * cos( wp.z * 1.3 + wp.y * 0.85 );
          float grain = ( tooth * 0.45 + wash * 0.55 ) * uWcPaperStrength;

          // Underside & crevice cool-periwinkle depth (avoids washed-out flat undersides)
          float underMask = smoothstep( 0.25, -0.75, wcN.y );
          float totalShadow = clamp( wcShadow + underMask * 0.35, 0.0, 1.0 );

          // Warm-to-cool painted shadow ramp: shift shaded faces into rich cool slate-blue/lavender wash
          vec3 paintedShadow = diffuseColor.rgb * uWcShadowTint * 0.96;
          vec3 shadowBlended = mix( outgoingLight * 0.72, paintedShadow, 0.68 );
          outgoingLight = mix( outgoingLight, shadowBlended, totalShadow * uWcShadowStrength );

          // Warm sunlit apricot-gold highlight lift (kept rich, not bleached)
          outgoingLight *= mix( vec3( 1.0 ), uWcLitTint, wcLit * uWcLitLift );

          // Subtle warm watercolor pigment edge-bleed along the shadow terminator
          float termBand = exp( -pow( ( wcNdotL - 0.08 ) * 3.5, 2.0 ) );
          outgoingLight *= mix( vec3( 1.0 ), uWcTerminatorTint, termBand * 0.22 );

          // Cold-press paper granulation
          outgoingLight *= ( 1.0 + grain );

          // Warm golden grazing rim highlight catching window morning sunlight
          float rimFresnel = pow( 1.0 - max( dot( wcN, wcV ), 0.0 ), 2.8 );
          float sunSide = smoothstep( -0.35, 0.7, wcNdotL ) * 0.72 + 0.28;
          outgoingLight += uWcRimColor * rimFresnel * sunSide * uWcRimStrength;
        }
        #include <opaque_fragment>`,
      );
  };
  material.needsUpdate = true;
  return material;
}

/**
 * Scales BoxGeometry UVs to consistent world-space units so shared seamless textures
 * never stretch on large tables/walls or blur on small props.
 */
export function applyWorldBoxUVs(geo, w, h, d, tileSize = 4.5) {
  const uv = geo && geo.attributes && geo.attributes.uv;
  if (!uv || uv.count < 24) return geo;
  const inv = 1 / Math.max(0.25, tileSize);
  // Three.js BoxGeometry face order: +X (d,h), -X (d,h), +Y (w,d), -Y (w,d), +Z (w,h), -Z (w,h)
  const faceDims = [
    [d * inv, h * inv],
    [d * inv, h * inv],
    [w * inv, d * inv],
    [w * inv, d * inv],
    [w * inv, h * inv],
    [w * inv, h * inv],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceDims[f];
    const base = f * 4;
    for (let k = 0; k < 4; k++) {
      uv.setXY(base + k, uv.getX(base + k) * su, uv.getY(base + k) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Scales CylinderGeometry UVs proportionally to circumference and height (with optional non-repeating rim band).
 */
export function applyWorldCylUVs(geo, r, h, tileSize = 3.5, preserveV = false) {
  const uv = geo && geo.attributes && geo.attributes.uv;
  if (!uv) return geo;
  const uScale = Math.max(1, Math.round((2 * Math.PI * Math.max(0.2, r)) / Math.max(0.4, tileSize)));
  const vScale = preserveV ? 1 : Math.max(0.5, h / Math.max(0.4, tileSize));
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
  return geo;
}

export function getWatercolorTextures() {
  if (_cachedTextures) return _cachedTextures;
  _cachedTextures = {
    oakWood: _loadPaintedTex('oak_wood.webp', { repeat: true }),
    paintedPlaster: _loadPaintedTex('painted_plaster.webp', { repeat: true }),
    agedBrass: _loadPaintedTex('aged_brass.webp', { repeat: true }),
    leather: _loadPaintedTex('leather_bound.webp', { repeat: true }),
    cedarWood: _loadPaintedTex('cedar_wood.webp', { repeat: true }),
    velvetFelt: _loadPaintedTex('velvet_felt.webp', { repeat: true }),
    parchment: _loadPaintedTex('parchment_blueprint.webp', { repeat: false }),
    porcelain: _loadPaintedTex('porcelain_cream.webp', { repeat: true }),
    ivyCluster: _loadPaintedTex('ivy_cluster.webp', { repeat: false }),
    mote: _loadPaintedTex('watercolor_mote.webp', { repeat: false }),
    valleyVista: _loadPaintedTex('valley_vista_sky.webp', { repeat: false }),
  };
  // Porcelain wraps horizontally seamlessly while preserving the cobalt/gold filigree top rim band
  _cachedTextures.porcelain.wrapS = RepeatWrapping;
  _cachedTextures.porcelain.wrapT = ClampToEdgeWrapping;
  return _cachedTextures;
}

export function getStorybookMaterials() {
  if (_cachedMaterials) return _cachedMaterials;

  const tex = getWatercolorTextures();

  // Retained lightweight procedural textures for Valley/legacy materials not yet replaced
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

  const ironTex = _makeCanvasTex(808, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#48505e', ['rgba(94,108,128,0.26)', 'rgba(42,46,56,0.24)'], 42);
  });

  const grassTex = _makeCanvasTex(1111, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#7ea056', ['rgba(176,196,94,0.28)', 'rgba(72,112,78,0.26)'], 48);
  });

  const ivySolidTex = _makeCanvasTex(1515, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#4c7a48', ['rgba(128,168,78,0.30)', 'rgba(40,76,58,0.28)', 'rgba(176,198,92,0.20)'], 52);
  });

  const plainParchmentTex = _makeCanvasTex(1011, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#f2e6cc', ['rgba(222,200,164,0.28)', 'rgba(255,250,238,0.26)'], 42);
  });

  const terracottaPotTex = _makeCanvasTex(1616, (ctx, rng, w, h) => {
    _paintWash(ctx, rng, w, h, '#c4714c', ['rgba(162,84,54,0.26)', 'rgba(228,148,104,0.24)', 'rgba(118,62,46,0.18)'], 46);
  });

  const mkMat = (opts, wcOpts = {}) => applyWatercolorShader(new MeshStandardMaterial(opts), wcOpts);

  _cachedMaterials = {
    oakWood: mkMat(
      { map: tex.oakWood, color: 0xf4dec4, roughness: 0.84, metalness: 0.03 },
      { shadowStrength: 0.8, rimStrength: 0.26, paperScale: 0.36, paperStrength: 0.048 },
    ),
    cedarWood: mkMat(
      { map: tex.cedarWood, color: 0xf5dfcf, roughness: 0.8, metalness: 0.04 },
      { shadowStrength: 0.78, rimStrength: 0.28, paperScale: 0.45, paperStrength: 0.048 },
    ),
    weatheredStone: mkMat(
      { map: stoneTex, roughness: 0.88, metalness: 0.03 },
      { shadowStrength: 0.8, rimStrength: 0.24, paperScale: 0.32, paperStrength: 0.052 },
    ),
    paintedPlaster: mkMat(
      { map: tex.paintedPlaster, color: 0xf7ecd8, roughness: 0.92, metalness: 0.01 },
      { shadowStrength: 0.84, rimStrength: 0.16, paperScale: 0.26, paperStrength: 0.058 },
    ),
    sageTimber: mkMat(
      { map: sageTex, roughness: 0.84, metalness: 0.04 },
      { shadowStrength: 0.78, rimStrength: 0.24 },
    ),
    terracottaBrick: mkMat(
      { map: brickTex, roughness: 0.84, metalness: 0.03 },
      { shadowStrength: 0.78, rimStrength: 0.26 },
    ),
    terracottaPot: mkMat(
      { map: terracottaPotTex, roughness: 0.82, metalness: 0.02 },
      { shadowStrength: 0.76, rimStrength: 0.3 },
    ),
    terracottaShingle: mkMat(
      { map: shingleTex, roughness: 0.8, metalness: 0.04 },
      { shadowStrength: 0.76, rimStrength: 0.26 },
    ),
    agedBrass: mkMat(
      { map: tex.agedBrass, color: 0xf6e2b4, roughness: 0.36, metalness: 0.46 },
      { shadowStrength: 0.68, rimStrength: 0.42, paperScale: 0.55, paperStrength: 0.032, litLift: 0.4 },
    ),
    darkIron: mkMat(
      { map: ironTex, roughness: 0.54, metalness: 0.38 },
      { shadowStrength: 0.76, rimStrength: 0.34, paperScale: 0.5 },
    ),
    velvetFelt: mkMat(
      { map: tex.velvetFelt, roughness: 0.96, metalness: 0.0 },
      { shadowStrength: 0.76, rimStrength: 0.22, paperScale: 0.6, paperStrength: 0.048 },
    ),
    parchment: mkMat(
      { map: plainParchmentTex, roughness: 0.92, metalness: 0.0 },
      { shadowStrength: 0.78, rimStrength: 0.18, paperScale: 0.5 },
    ),
    parchmentBlueprint: mkMat(
      { map: tex.parchment, roughness: 0.9, metalness: 0.0 },
      { shadowStrength: 0.7, rimStrength: 0.16, paperScale: 0.55, paperStrength: 0.032 },
    ),
    storybookGrass: mkMat(
      { map: grassTex, roughness: 0.9, metalness: 0.02 },
      { shadowStrength: 0.76, rimStrength: 0.22 },
    ),
    leather: mkMat(
      { map: tex.leather, roughness: 0.78, metalness: 0.05 },
      { shadowStrength: 0.74, rimStrength: 0.26, paperScale: 0.46, paperStrength: 0.042 },
    ),
    porcelain: mkMat(
      { map: tex.porcelain, roughness: 0.22, metalness: 0.06 },
      { shadowStrength: 0.72, rimStrength: 0.34, paperScale: 0.55, paperStrength: 0.025 },
    ),
    ivyLeaf: mkMat(
      { map: ivySolidTex, roughness: 0.82, metalness: 0.02 },
      { shadowStrength: 0.74, rimStrength: 0.28 },
    ),
    ivyCard: applyWatercolorShader(
      new MeshStandardMaterial({
        map: tex.ivyCluster,
        alphaTest: 0.34,
        roughness: 0.84,
        metalness: 0.0,
        side: DoubleSide,
      }),
      { shadowStrength: 0.68, rimStrength: 0.34, paperScale: 0.5, paperStrength: 0.025 },
    ),
    creekWater: new MeshStandardMaterial({
      color: 0x56b6c7,
      emissive: 0x163d4a,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.18,
      transparent: true,
      opacity: 0.78,
      side: DoubleSide,
    }),
    windowGlass: new MeshStandardMaterial({
      color: 0xe6f6ff,
      roughness: 0.07,
      metalness: 0.14,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: DoubleSide,
    }),
    oilGlass: new MeshStandardMaterial({
      color: 0xf4d48e,
      emissive: 0x6e4a14,
      emissiveIntensity: 0.18,
      roughness: 0.09,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: DoubleSide,
    }),
    warmGlow: new MeshBasicMaterial({
      color: 0xffe4a6,
      transparent: true,
      opacity: 0.14,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
    lampBulb: new MeshStandardMaterial({
      color: 0xfff8de,
      emissive: 0xffcc66,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.02,
    }),
  };
  return _cachedMaterials;
}

/**
 * Soft volumetric light beam shader with Fresnel edge dissolution & vertical fade
 * (zero hard geometric cone silhouettes).
 */
export function createVolumetricBeamMaterial({
  color = 0xffe4a8,
  opacity = 0.22,
  fresnelPower = 1.9,
  bottomFade = 0.28,
  topFade = 0.22,
} = {}) {
  const uniforms = {
    uColor: { value: new Color(color) },
    uOpacity: { value: opacity },
    uFresnelPower: { value: fresnelPower },
    uBottomFade: { value: bottomFade },
    uTopFade: { value: topFade },
    uTime: _wcUniforms.uWcTime,
  };
  _beamUniformsList.push(uniforms);
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFresnelPower;
      uniform float uBottomFade;
      uniform float uTopFade;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Edge-softening: fades smoothly to zero at grazing silhouette edges
        float edgeFade = pow(abs(dot(N, V)), uFresnelPower);
        // Vertical fade at both ends of shaft
        float vGrad = smoothstep(0.0, uBottomFade, vUv.y) * smoothstep(1.0, 1.0 - uTopFade, vUv.y);
        // Soft shimmering sunlit dust streaks inside beam
        float streak = 0.84 + 0.16 * sin(vUv.x * 18.85 + uTime * 0.45 + vUv.y * 4.0);
        float alpha = edgeFade * vGrad * streak * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor * (0.9 + 0.2 * vUv.y), alpha);
      }
    `,
  });
}

/**
 * Soft radial ground/tabletop light pool shader (zero hard disk outline).
 */
export function createFloorGlowMaterial({ color = 0xffe6ad, opacity = 0.34 } = {}) {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(color) },
      uOpacity: { value: opacity },
      uTime: _wcUniforms.uWcTime,
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        float glow = smoothstep(1.0, 0.0, d);
        glow = glow * glow * (0.92 + 0.08 * sin(uTime * 1.4));
        float alpha = glow * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export function updateWatercolorTime(dt) {
  _wcUniforms.uWcTime.value += Math.min(dt || 0, 0.05);
}

export function addInkEdges(mesh, thresholdAngle = 32, opacity = 0.24) {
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
  edges.userData.noCameraOcclude = true;
  edges.raycast = () => {};
  mesh.add(edges);
  return edges;
}

const ATMOSPHERE_PRESETS = {
  morning: {
    zenith: '#5b9cd4',
    mid: '#aad0ea',
    horizon: '#fbe0b2',
    sunColor: 0xffe2a4,
    sunIntensity: 1.62,
    sunPos: [50, 26, 10],
    hemiSky: 0x99c6ee,
    hemiGround: 0x596d98,
    hemiIntensity: 0.64,
    litTint: 0xffecc2,
    shadowTint: 0x4d6699,
    rimColor: 0xffd98e,
    terminatorTint: 0xbd7c52,
    fogColor: 0xe6d9c4,
    fogNear: 74,
    fogFar: 225,
    exposure: 0.96,
  },
  midday: {
    zenith: '#4289cf',
    mid: '#8fc3ea',
    horizon: '#e8f0f2',
    sunColor: 0xfff7e2,
    sunIntensity: 1.48,
    sunPos: [26, 62, 22],
    hemiSky: 0xa2cdf4,
    hemiGround: 0x64789a,
    hemiIntensity: 0.9,
    litTint: 0xfff8e4,
    shadowTint: 0x6882ad,
    rimColor: 0xfff0c8,
    terminatorTint: 0xba8d6c,
    fogColor: 0xdee8ef,
    fogNear: 82,
    fogFar: 235,
    exposure: 1.03,
  },
  golden: {
    zenith: '#3e74ae',
    mid: '#8cb3d6',
    horizon: '#f7c98c',
    sunColor: 0xffdda8,
    sunIntensity: 1.5,
    sunPos: [44, 42, 34],
    hemiSky: 0x9ec0e4,
    hemiGround: 0x666484,
    hemiIntensity: 0.88,
    litTint: 0xffe8bd,
    shadowTint: 0x6d7aa6,
    rimColor: 0xffd794,
    terminatorTint: 0xc98258,
    fogColor: 0xeccca6,
    fogNear: 72,
    fogFar: 210,
    exposure: 1.06,
  },
  dusk: {
    zenith: '#2c3d72',
    mid: '#6c6896',
    horizon: '#e69b78',
    sunColor: 0xffb384,
    sunIntensity: 1.22,
    sunPos: [-42, 26, -34],
    hemiSky: 0x8288b8,
    hemiGround: 0x4b4c6e,
    hemiIntensity: 0.82,
    litTint: 0xffcfa8,
    shadowTint: 0x575d8c,
    rimColor: 0xffbd8a,
    terminatorTint: 0xb86d58,
    fogColor: 0xc2958b,
    fogNear: 66,
    fogFar: 195,
    exposure: 1.08,
  },
  dawn: {
    zenith: '#4a70a4',
    mid: '#9eb4d1',
    horizon: '#f8c8b0',
    sunColor: 0xffd7b8,
    sunIntensity: 1.32,
    sunPos: [46, 30, -24],
    hemiSky: 0xa6bce0,
    hemiGround: 0x6a6786,
    hemiIntensity: 0.88,
    litTint: 0xffe4cc,
    shadowTint: 0x6c75a2,
    rimColor: 0xffd9b4,
    terminatorTint: 0xc68268,
    fogColor: 0xe5c7b9,
    fogNear: 72,
    fogFar: 205,
    exposure: 1.05,
  },
};

export function applyStorybookAtmosphere(scene, renderer, preset = 'golden') {
  const cfg = ATMOSPHERE_PRESETS[preset] || ATMOSPHERE_PRESETS.golden;
  if (renderer) {
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = cfg.exposure;
    const maxAniso = renderer.capabilities ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    for (let i = 0; i < _loadedTextures.length; i++) {
      _loadedTextures[i].anisotropy = maxAniso;
    }
  }

  // Sync shared watercolor shader uniforms with active time-of-day preset
  _wcUniforms.uWcSunDir.value.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]).normalize();
  _wcUniforms.uWcLitTint.value.setHex(cfg.litTint);
  _wcUniforms.uWcShadowTint.value.setHex(cfg.shadowTint);
  _wcUniforms.uWcRimColor.value.setHex(cfg.rimColor);
  _wcUniforms.uWcTerminatorTint.value.setHex(cfg.terminatorTint);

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

  // Remove any previously installed atmosphere skyDome / sun / hemi so zone switches stay spotless
  for (let i = scene.children.length - 1; i >= 0; i--) {
    const ch = scene.children[i];
    if (ch && ch.userData && ch.userData.isStorybookAtmosphere) {
      if (ch.geometry && typeof ch.geometry.dispose === 'function') ch.geometry.dispose();
      if (ch.material && typeof ch.material.dispose === 'function') ch.material.dispose();
      scene.remove(ch);
    }
  }
  if (scene.background && typeof scene.background.dispose === 'function') {
    scene.background.dispose();
  }

  const skyDome = new Mesh(
    new SphereGeometry(260, 20, 14),
    new MeshBasicMaterial({ map: skyTex, side: BackSide, depthWrite: false, fog: false }),
  );
  skyDome.name = 'StorybookSkyDome';
  skyDome.userData.noCameraOcclude = true;
  skyDome.userData.isStorybookAtmosphere = true;
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const hemi = new HemisphereLight(cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity);
  hemi.userData.isStorybookAtmosphere = true;
  const sun = new DirectionalLight(cfg.sunColor, cfg.sunIntensity);
  sun.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
  sun.userData.isStorybookAtmosphere = true;
  scene.add(hemi, sun);

  return { sun, hemi, skyDome, preset };
}

export function createFloatingMotes(
  bounds = { minX: -48, maxX: 48, minY: 0.5, maxY: 32, minZ: -44, maxZ: 46 },
  count = 140,
) {
  const tex = getWatercolorTextures();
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
    map: tex.mote,
    color: 0xffefc2,
    size: 0.48,
    transparent: true,
    opacity: 0.72,
    blending: AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new Points(geo, mat);
  points.name = 'StorybookDustMotes';
  points.userData.noCameraOcclude = true;
  points.frustumCulled = false;

  let time = 0;
  return {
    points,
    update(dt) {
      time += Math.min(dt, 0.05);
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const p = phases[i];
        positions[i3] = basePos[i3] + Math.sin(time * 0.4 + p) * 0.52;
        positions[i3 + 1] = basePos[i3 + 1] + Math.sin(time * 0.62 + p * 1.3) * 0.38;
        positions[i3 + 2] = basePos[i3 + 2] + Math.cos(time * 0.36 + p * 0.8) * 0.52;
      }
      attr.needsUpdate = true;
    },
  };
}

const _seatBox = new Box3();

/**
 * Computes an object's world Box3.min.y and shifts its Y position so it rests
 * flush on `surfaceY` (with an optional tiny `sinkEpsilon` to prevent hairline gaps).
 * Returns the applied vertical delta `{ dy, minY }` so callers can sync paired colliders.
 */
export function seatOnSurface(object, surfaceY, sinkEpsilon = 0.01) {
  if (!object) return { dy: 0, minY: surfaceY };
  object.updateMatrixWorld(true);
  _seatBox.setFromObject(object);
  if (_seatBox.isEmpty() || !Number.isFinite(_seatBox.min.y)) {
    return { dy: 0, minY: surfaceY };
  }
  const targetMinY = surfaceY - sinkEpsilon;
  const dy = targetMinY - _seatBox.min.y;
  if (Math.abs(dy) > 1e-5) {
    object.position.y += dy;
    object.updateMatrixWorld(true);
  }
  return { dy, minY: targetMinY };
}

/**
 * Reusable curved cylindrical horizon vista helper that smoothly feathers
 * top, bottom, and lateral edges into the sky dome & horizon mist so NO camera
 * angle can ever expose a sharp vertical billboard seam.
 */
export function createCurvedHorizonVista(
  texture,
  {
    radius = 195,
    height = 152,
    arcStart = -Math.PI * 0.18,
    arcLength = Math.PI * 1.36,
    centerX = 24,
    centerY = 26,
    centerZ = 0,
    segments = 48,
    topFade = 0.18,
    botFade = 0.08,
    sideFade = 0.12,
    horizonTint = 0xe6d9c4,
    horizonBlend = 0.22,
    flipX = true,
  } = {},
) {
  const geo = new CylinderGeometry(radius, radius, height, segments, 1, true, arcStart, arcLength);
  if (flipX) {
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setX(i, 1 - uvAttr.getX(i));
    }
    uvAttr.needsUpdate = true;
  }
  const mat = new ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTopFade: { value: topFade },
      uBotFade: { value: botFade },
      uSideFade: { value: sideFade },
      uHorizonTint: { value: new Color(horizonTint) },
      uHorizonBlend: { value: horizonBlend },
    },
    side: BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTopFade;
      uniform float uBotFade;
      uniform float uSideFade;
      uniform vec3 uHorizonTint;
      uniform float uHorizonBlend;
      varying vec2 vUv;
      void main() {
        // Mirror-extend lateral flanks beyond the central painting span so the village stays well-proportioned
        float mappedU = (vUv.x - 0.5) * 1.48 + 0.5;
        float mirrorU = abs(mod(mappedU + 1.0, 2.0) - 1.0);
        vec4 tex = texture2D(uMap, vec2(clamp(mirrorU, 0.002, 0.998), vUv.y));
        float topA = smoothstep(1.0, 1.0 - max(0.01, uTopFade), vUv.y);
        float botA = smoothstep(0.0, max(0.01, uBotFade), vUv.y);
        float sideA = smoothstep(0.0, max(0.01, uSideFade), vUv.x)
                    * smoothstep(1.0, 1.0 - max(0.01, uSideFade), vUv.x);
        // Soft atmospheric horizon mist near edges and upper sky transition
        float mist = (1.0 - sideA * 0.7) * uHorizonBlend + (1.0 - topA) * 0.35;
        vec3 col = mix(tex.rgb, uHorizonTint, clamp(mist, 0.0, 0.72));
        float alpha = topA * botA * sideA;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = 'CurvedHorizonVista';
  mesh.position.set(centerX, centerY, centerZ);
  mesh.renderOrder = -6;
  mesh.userData.noCameraOcclude = true;
  mesh.raycast = () => {};
  return mesh;
}

const _gltfLoader = new GLTFLoader();
const _modelBox = new Box3();
const _modelSize = new Vector3();
const _modelCenter = new Vector3();

function _upgradeModelMaterial(mat, wcOpts) {
  if (!mat) return mat;
  if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
    applyWatercolorShader(mat, wcOpts);
    return mat;
  }
  const std = new MeshStandardMaterial({
    color: mat.color ? mat.color.clone() : new Color(0xffffff),
    map: mat.map || null,
    vertexColors: Boolean(mat.vertexColors),
    transparent: Boolean(mat.transparent),
    opacity: mat.opacity !== undefined ? mat.opacity : 1,
    alphaTest: mat.alphaTest || 0,
    side: mat.side !== undefined ? mat.side : 0,
    roughness: 0.72,
    metalness: 0.08,
  });
  applyWatercolorShader(std, wcOpts);
  return std;
}

function _disposeFallbackObject(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.isMesh && child.geometry && !child.userData?.sharedGeometry) {
      child.geometry.dispose();
    }
  });
}

/**
 * Reusable Hybrid 3D Prop Loader (Zones 1–5):
 * - Mounts `fallbackMesh` immediately in `decorGroup` (zero load stall, never in `walkables`).
 * - Resolves `${import.meta.env.BASE_URL}assets/models/${path}` safely for GitHub Pages subpath hosting.
 * - Silently keeps `fallbackMesh` with zero console error spam when `.glb` is not yet uploaded.
 * - When `.glb` exists, injects watercolor shading while preserving baked textures/colors,
 *   normalizes scale to `targetHeight`, centers X/Z, seats flush onto `surfaceY`, swaps cleanly,
 *   and disposes the fallback geometry.
 */
export function loadStorybookModel({
  path,
  fallbackMesh,
  targetHeight = 1.0,
  targetPos = null,
  rotationY = 0,
  surfaceY = null,
  sinkEpsilon = 0.01,
  parent = null,
  decorGroup = null,
  onLoaded = null,
  watercolorOptions = null,
} = {}) {
  const container = decorGroup || parent;
  const holder = new Group();
  holder.name = `StorybookModel:${path || 'unnamed'}`;
  holder.userData.noCameraOcclude = true;
  if (targetPos) {
    if (Array.isArray(targetPos)) {
      holder.position.set(targetPos[0], targetPos[1], targetPos[2]);
    } else {
      holder.position.copy(targetPos);
    }
  }
  holder.rotation.y = rotationY || 0;

  if (fallbackMesh) {
    fallbackMesh.traverse((child) => {
      child.userData = child.userData || {};
      child.userData.noCameraOcclude = true;
      if (child.isMesh) child.raycast = () => {};
    });
    holder.add(fallbackMesh);
  }

  if (container) container.add(holder);
  if (surfaceY !== null && surfaceY !== undefined) {
    seatOnSurface(holder, surfaceY, sinkEpsilon);
  }

  if (!path || typeof fetch !== 'function' || !isHeroModelAvailable(path)) {
    return holder;
  }

  const cleanRel = String(path).replace(/^\/+/, '');
  const url = _resolvePublicAsset(`assets/models/${cleanRel}`);

  const wcOpts = watercolorOptions || {
    shadowStrength: 0.74,
    rimStrength: 0.34,
    paperScale: 0.48,
    paperStrength: 0.036,
    litLift: 0.36,
  };

  fetch(url)
    .then((res) => {
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return null;
      return res.arrayBuffer();
    })
    .then((buf) => {
      if (!buf || buf.byteLength < 12) return;
      // Validate GLB binary magic header ('glTF' = 0x67 0x6C 0x54 0x46) so SPA HTML fallbacks never throw
      const head = new Uint8Array(buf, 0, 4);
      if (head[0] !== 0x67 || head[1] !== 0x6c || head[2] !== 0x54 || head[3] !== 0x46) {
        return;
      }
      _gltfLoader.parse(
        buf,
        '',
        (gltf) => {
          const model = gltf && gltf.scene;
          if (!model) return;
          model.traverse((child) => {
            child.userData = child.userData || {};
            child.userData.noCameraOcclude = true;
            if (child.isMesh) {
              child.raycast = () => {};
              if (Array.isArray(child.material)) {
                child.material = child.material.map((m) => _upgradeModelMaterial(m, wcOpts));
              } else if (child.material) {
                child.material = _upgradeModelMaterial(child.material, wcOpts);
              }
            }
          });

          model.updateMatrixWorld(true);
          _modelBox.setFromObject(model);
          _modelBox.getSize(_modelSize);
          if (targetHeight > 0 && _modelSize.y > 1e-4) {
            const s = targetHeight / _modelSize.y;
            model.scale.multiplyScalar(s);
            model.updateMatrixWorld(true);
            _modelBox.setFromObject(model);
          }
          _modelBox.getCenter(_modelCenter);
          model.position.x -= _modelCenter.x;
          model.position.z -= _modelCenter.z;
          model.position.y -= _modelBox.min.y;

          if (fallbackMesh && fallbackMesh.parent === holder) {
            holder.remove(fallbackMesh);
            _disposeFallbackObject(fallbackMesh);
          }
          holder.add(model);
          if (surfaceY !== null && surfaceY !== undefined) {
            seatOnSurface(holder, surfaceY, sinkEpsilon);
          }
          if (typeof onLoaded === 'function') {
            onLoaded(model, holder);
          }
        },
        () => {
          // Silent fallback on parse error
        },
      );
    })
    .catch(() => {
      // Silent fallback on missing/offline asset (zero console error spam)
    });

  return holder;
}


