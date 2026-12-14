import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import {
  FOCUS_COOLDOWN,
  FOCUS_DIM_FACTOR,
  FOCUS_FADE_DURATION,
  FOCUS_PULSE_MAX_RADIUS,
  FOCUS_PULSE_SPEED,
} from '../config/constants.js';

const _v1 = new Vector3();
const _v2 = new Vector3();

const TYPE_COLORS = {
  collectible: 0xffd54f,
  lever: 0x38e8ff,
  plate: 0x38e8ff,
  block: 0xff9e40,
  gateClosed: 0xff7052,
  gateOpen: 0x4dff9e,
};

export class FocusSystem {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.cooldown = 0;
    this.pulseActive = false;
    this.pulseRadius = 0;
    this.pulseOrigin = new Vector3();
    this._dimAlpha = 0;
    this._lightsCached = false;
    this._cachedLights = [];
    this._savedEmissives = new Map();
    this._beaconPool = [];
    this._linkPool = [];

    this._shellGeo = new SphereGeometry(1, 24, 16);
    this._shellMat = new MeshBasicMaterial({
      color: 0x5ce8ff,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    this._shellMesh = new Mesh(this._shellGeo, this._shellMat);
    this._shellMesh.visible = false;
    this._shellMesh.frustumCulled = false;

    this._ringGeo = new RingGeometry(0.95, 1.0, 48);
    this._ringMat = new MeshBasicMaterial({
      color: 0xffdf80,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    this._ringMesh = new Mesh(this._ringGeo, this._ringMat);
    this._ringMesh.rotation.x = -Math.PI * 0.5;
    this._ringMesh.visible = false;
    this._ringMesh.frustumCulled = false;

    this.scene.add(this._shellMesh, this._ringMesh);
    this._beaconGeo = new RingGeometry(0.28, 0.42, 20);
  }

  _cacheLights() {
    if (this._lightsCached) return;
    this._lightsCached = true;
    this.scene.traverse((obj) => {
      if (obj.isDirectionalLight || obj.isHemisphereLight || obj.isAmbientLight) {
        this._cachedLights.push({ light: obj, origIntensity: obj.intensity });
      }
    });
  }

  _getColor(type, isActive) {
    if (type === 'gate') return isActive ? TYPE_COLORS.gateOpen : TYPE_COLORS.gateClosed;
    return TYPE_COLORS[type] || TYPE_COLORS.lever;
  }

  _applyEmissive(mesh, hex) {
    const mat = mesh && mesh.material;
    if (!mat || !mat.emissive) return;
    if (!this._savedEmissives.has(mat)) {
      this._savedEmissives.set(mat, {
        hex: mat.emissive.getHex(),
        intensity: mat.emissiveIntensity !== undefined ? mat.emissiveIntensity : 1,
      });
    }
    mat.emissive.setHex(hex);
    if (mat.emissiveIntensity !== undefined) mat.emissiveIntensity = 0.65;
  }

  _restoreEmissives() {
    this._savedEmissives.forEach((saved, mat) => {
      mat.emissive.setHex(saved.hex);
      if (mat.emissiveIntensity !== undefined) mat.emissiveIntensity = saved.intensity;
    });
    this._savedEmissives.clear();
  }

  _ensureBeaconSlot(index) {
    while (this._beaconPool.length <= index) {
      const mat = new MeshBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
      });
      const mesh = new Mesh(this._beaconGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 999;
      this.scene.add(mesh);
      this._beaconPool.push({ mesh, mat, pingTimer: 0, revealed: false, lastMesh: null });
    }
    return this._beaconPool[index];
  }

  _ensureLinkSlot(index) {
    while (this._linkPool.length <= index) {
      const pts = new Float32Array(6);
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(pts, 3));
      const mat = new LineBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.35,
        depthTest: false,
        depthWrite: false,
      });
      const line = new Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      line.renderOrder = 998;
      this.scene.add(line);
      this._linkPool.push({ line, mat, geo });
    }
    return this._linkPool[index];
  }

  _hideVisuals() {
    this._shellMesh.visible = false;
    this._ringMesh.visible = false;
    for (let i = 0; i < this._beaconPool.length; i++) {
      this._beaconPool[i].mesh.visible = false;
      this._beaconPool[i].revealed = false;
      this._beaconPool[i].pingTimer = 0;
    }
    for (let i = 0; i < this._linkPool.length; i++) {
      this._linkPool[i].line.visible = false;
    }
    this._restoreEmissives();
  }

  toggle(spiderPos) {
    if (this.cooldown > 0) return this.active;
    this.cooldown = FOCUS_COOLDOWN;
    this.active = !this.active;
    if (this.active) {
      this._cacheLights();
      if (spiderPos) this.pulseOrigin.copy(spiderPos);
      this.pulseRadius = 0.3;
      this.pulseActive = true;
      for (let i = 0; i < this._beaconPool.length; i++) {
        this._beaconPool[i].revealed = false;
        this._beaconPool[i].pingTimer = 0;
      }
    } else {
      this.pulseActive = false;
      this._hideVisuals();
    }
    return this.active;
  }

  reset() {
    this.active = false;
    this.pulseActive = false;
    this.cooldown = 0;
    this._dimAlpha = 0;
    this._hideVisuals();
    for (let i = 0; i < this._cachedLights.length; i++) {
      const entry = this._cachedLights[i];
      entry.light.intensity = entry.origIntensity;
    }
  }

  update(dt, spiderPos, puzzleSystem, camera = null) {
    const stepDt = Math.min(dt, 0.05);
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - stepDt);

    const targetDim = this.active ? 1 : 0;
    const rate = FOCUS_FADE_DURATION > 0 ? stepDt / FOCUS_FADE_DURATION : 1;
    if (this._dimAlpha < targetDim) {
      this._dimAlpha = Math.min(targetDim, this._dimAlpha + rate);
    } else if (this._dimAlpha > targetDim) {
      this._dimAlpha = Math.max(targetDim, this._dimAlpha - rate);
    }
    for (let i = 0; i < this._cachedLights.length; i++) {
      const entry = this._cachedLights[i];
      entry.light.intensity = entry.origIntensity * (1 - (1 - FOCUS_DIM_FACTOR) * this._dimAlpha);
    }

    if (!this.active) return;

    if (this.pulseActive) {
      this.pulseRadius += FOCUS_PULSE_SPEED * stepDt;
      const t = this.pulseRadius / FOCUS_PULSE_MAX_RADIUS;
      if (t >= 1) {
        this.pulseActive = false;
        this._shellMesh.visible = false;
        this._ringMesh.visible = false;
      } else {
        const fade = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
        this._shellMesh.visible = true;
        this._shellMesh.position.copy(this.pulseOrigin);
        this._shellMesh.scale.setScalar(this.pulseRadius);
        this._shellMat.opacity = 0.16 * fade;

        this._ringMesh.visible = true;
        this._ringMesh.position.copy(this.pulseOrigin);
        this._ringMesh.scale.setScalar(this.pulseRadius);
        this._ringMat.opacity = 0.55 * fade;
      }
    }

    const items = puzzleSystem ? puzzleSystem.getInteractables() : [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const slot = this._ensureBeaconSlot(i);
      if (slot.lastMesh !== item.mesh) {
        slot.revealed = false;
        slot.pingTimer = 0;
        slot.lastMesh = item.mesh;
      }
      item.mesh.getWorldPosition(_v1);
      const dist = this.pulseOrigin.distanceTo(_v1);
      if (!slot.revealed && (!this.pulseActive || this.pulseRadius >= dist)) {
        slot.revealed = true;
        slot.pingTimer = 0.25;
      }
      if (slot.revealed) {
        const hex = this._getColor(item.type, item.isActive);
        this._applyEmissive(item.mesh, hex);
        if (slot.pingTimer > 0) slot.pingTimer = Math.max(0, slot.pingTimer - stepDt);
        const pop = 1 + 0.85 * (slot.pingTimer / 0.25);
        const spiderDist = spiderPos ? spiderPos.distanceTo(_v1) : 99;
        const closeFade = Math.max(0, Math.min(1, (spiderDist - 1.8) / 2.7));
        slot.mesh.position.copy(_v1);
        if (camera) slot.mesh.quaternion.copy(camera.quaternion);
        slot.mesh.scale.setScalar(pop * (0.35 + 0.65 * closeFade));
        slot.mat.color.setHex(hex);
        slot.mat.opacity = 0.85 * closeFade;
        slot.mesh.visible = closeFade > 0.02;
      } else {
        slot.mesh.visible = false;
      }
    }
    for (let i = items.length; i < this._beaconPool.length; i++) {
      this._beaconPool[i].mesh.visible = false;
      this._beaconPool[i].lastMesh = null;
    }

    const links = puzzleSystem && puzzleSystem.getLinks ? puzzleSystem.getLinks() : [];
    for (let i = 0; i < links.length; i++) {
      const ln = links[i];
      const slot = this._ensureLinkSlot(i);
      ln.fromMesh.getWorldPosition(_v1);
      const dist = this.pulseOrigin.distanceTo(_v1);
      if (!this.pulseActive || this.pulseRadius >= dist) {
        ln.toMesh.getWorldPosition(_v2);
        const posAttr = slot.geo.getAttribute('position');
        posAttr.setXYZ(0, _v1.x, _v1.y, _v1.z);
        posAttr.setXYZ(1, _v2.x, _v2.y, _v2.z);
        posAttr.needsUpdate = true;
        slot.mat.color.setHex(ln.isActive ? TYPE_COLORS.gateOpen : TYPE_COLORS.lever);
        slot.mat.opacity = ln.isActive ? 0.55 : 0.32;
        slot.line.visible = true;
      } else {
        slot.line.visible = false;
      }
    }
    for (let i = links.length; i < this._linkPool.length; i++) {
      this._linkPool[i].line.visible = false;
    }
  }
}
