import { AdditiveBlending, Box3, Mesh, Raycaster, Vector3 } from 'three';

const _rayDir = new Vector3();
const _target = new Vector3();
const _raycaster = new Raycaster();
const _hits = [];
const _tmpBox = new Box3();
const _worldNormal = new Vector3();

const DEFAULT_FADE_OPACITY = 0.18;
const FADE_IN_RATE = 14.0;
const FADE_OUT_RATE = 8.0;
const RAY_OFFSETS = [0, 0.22, -0.22];

/**
 * Smoothly fades any visible mesh sitting between the camera and Spindle along a
 * 3-ray silhouette bundle so the character is never blocked or missing.
 *
 * Uses clone-on-demand per-mesh materials so shared scene materials (oakWood,
 * agedBrass, paintedPlaster, etc.) stay completely opaque everywhere else, and
 * restores/disposes clones cleanly once unfaded or on zone switch.
 */
export class CameraOcclusionFader {
  constructor({ fadeOpacity = DEFAULT_FADE_OPACITY } = {}) {
    this.fadeOpacity = fadeOpacity;
    this.root = null;
    this._candidates = [];
    this._faded = new Map();
    this._hitThisFrame = new Set();
    this._lastChildCount = -1;
    this._rescanCooldown = 0;
  }

  /** Attaches a new zone root and clears any previously faded materials cleanly. */
  setRoot(root) {
    if (this.root === root) return;
    this.clear();
    this.root = root || null;
    this._lastChildCount = -1;
    this._rescanCooldown = 0.8;
    this.refreshCandidates();
  }

  /** Re-scans the zone root for eligible solid meshes (automatically skips particles, glass, beams, lines). */
  refreshCandidates() {
    this._candidates.length = 0;
    if (!this.root) return;
    this.root.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.geometry) return;
      if (obj.userData && (obj.userData.noCameraFade || obj.userData.isWindowGlass || obj.userData.isFloor)) {
        return;
      }
      if (obj.name && /sky|dust|mote|beam|glow|sunpool|vignette/i.test(obj.name)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) return;
      if (mat.blending === AdditiveBlending) return;
      if (!this._faded.has(obj) && mat.transparent && mat.opacity < 0.3) return;
      this._candidates.push(obj);
    });
    this._lastChildCount = this.root.children.length;
  }

  _collectInkLines(mesh) {
    const lines = [];
    if (!mesh || !mesh.children) return lines;
    for (let i = 0; i < mesh.children.length; i++) {
      const child = mesh.children[i];
      if (child && (child.isLine || child.isLineSegments) && child.material) {
        lines.push({
          line: child,
          origOpacity: child.material.opacity ?? 1,
          origTransparent: Boolean(child.material.transparent),
        });
      }
    }
    return lines;
  }

  _ensureFadeEntry(mesh) {
    let entry = this._faded.get(mesh);
    if (entry) return entry;

    const origMaterial = mesh.material;
    const isArray = Array.isArray(origMaterial);
    const mats = isArray ? origMaterial : [origMaterial];
    const origStates = mats.map((m) => ({
      opacity: m && typeof m.opacity === 'number' ? m.opacity : 1,
      transparent: Boolean(m && m.transparent),
      depthWrite: m && typeof m.depthWrite === 'boolean' ? m.depthWrite : true,
    }));
    const fadeMaterials = mats.map((m) => {
      const cloned = m.clone();
      cloned.transparent = true;
      cloned.depthWrite = false;
      return cloned;
    });
    mesh.material = isArray ? fadeMaterials : fadeMaterials[0];

    const inkLines = this._collectInkLines(mesh);
    const baseOpacity = origStates[0] ? origStates[0].opacity : 1;
    entry = {
      mesh,
      origMaterial,
      origStates,
      fadeMaterials,
      inkLines,
      isArray,
      baseOpacity,
      currentOpacity: baseOpacity,
    };
    this._faded.set(mesh, entry);
    return entry;
  }

  _restoreEntry(entry) {
    const { mesh, origMaterial, fadeMaterials, inkLines } = entry;
    if (mesh) {
      mesh.material = origMaterial;
    }
    for (let i = 0; i < fadeMaterials.length; i++) {
      if (fadeMaterials[i] && typeof fadeMaterials[i].dispose === 'function') {
        fadeMaterials[i].dispose();
      }
    }
    for (let i = 0; i < inkLines.length; i++) {
      const info = inkLines[i];
      if (info.line && info.line.material) {
        info.line.material.opacity = info.origOpacity;
        info.line.material.transparent = info.origTransparent;
      }
    }
  }

  _applyOpacity(entry, opacity) {
    const ratio = entry.baseOpacity > 1e-4 ? opacity / entry.baseOpacity : 1;
    for (let i = 0; i < entry.fadeMaterials.length; i++) {
      const fm = entry.fadeMaterials[i];
      const base = entry.origStates[i] ? entry.origStates[i].opacity : 1;
      fm.opacity = Math.max(0, Math.min(base, base * ratio));
    }
    for (let i = 0; i < entry.inkLines.length; i++) {
      const info = entry.inkLines[i];
      if (info.line && info.line.material) {
        info.line.material.transparent = true;
        info.line.material.opacity = info.origOpacity * ratio;
      }
    }
  }

  /**
   * Casts a 3-ray bundle from `cameraPos` to `spiderCenter` and smoothly lowers
   * opacity on any blocking meshes so Spindle stays clearly visible.
   */
  update(dt, cameraPos, spiderCenter, rightVec) {
    if (!this.root) return;
    const safeDt = Math.max(0.001, Math.min(0.1, Number(dt) || 0.016));
    if (this._rescanCooldown > 0) {
      this._rescanCooldown -= safeDt;
      if (this._rescanCooldown <= 0) {
        this.refreshCandidates();
      }
    } else if (this.root.children.length !== this._lastChildCount) {
      this.refreshCandidates();
    }
    this._hitThisFrame.clear();
    const maxDistCheck = cameraPos.distanceTo(spiderCenter);
    if (maxDistCheck > 0.35 && this._candidates.length > 0) {
      const far = Math.max(0.1, maxDistCheck - 0.24);
      for (let r = 0; r < RAY_OFFSETS.length; r++) {
        _target.copy(spiderCenter);
        if (RAY_OFFSETS[r] !== 0 && rightVec) {
          _target.addScaledVector(rightVec, RAY_OFFSETS[r]);
        }
        _rayDir.subVectors(_target, cameraPos);
        const rayLen = _rayDir.length();
        if (rayLen <= 0.3) continue;
        _rayDir.divideScalar(rayLen);

        _raycaster.set(cameraPos, _rayDir);
        _raycaster.near = 0.05;
        _raycaster.far = Math.min(far, rayLen - 0.22);
        if (_raycaster.far <= _raycaster.near) continue;

        _hits.length = 0;
        for (let i = 0; i < this._candidates.length; i++) {
          const mesh = this._candidates[i];
          if (!mesh.visible || !mesh.parent) continue;
          if (this._hitThisFrame.has(mesh)) continue;
          // Walk ancestors quickly to ensure mesh is truly visible in the scene
          let cur = mesh;
          let hidden = false;
          while (cur) {
            if (!cur.visible) {
              hidden = true;
              break;
            }
            cur = cur.parent;
          }
          if (hidden) continue;

          // Cheap world-AABB ray test before triangle intersection
          if (mesh.geometry.boundingBox === null) {
            mesh.geometry.computeBoundingBox();
          }
          if (mesh.geometry.boundingBox) {
            _tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
            if (!_raycaster.ray.intersectsBox(_tmpBox)) continue;
          }

          Mesh.prototype.raycast.call(mesh, _raycaster, _hits);
        }

        for (let h = 0; h < _hits.length; h++) {
          const hit = _hits[h];
          // Don't fade the horizontal floor directly underneath Spindle
          if (hit.face && hit.face.normal && hit.point.y <= spiderCenter.y - 0.04) {
            _worldNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
            if (_worldNormal.y > 0.85) continue;
          }
          this._hitThisFrame.add(hit.object);
        }
      }
    }

    // Fade in newly blocking meshes
    for (const mesh of this._hitThisFrame) {
      const entry = this._ensureFadeEntry(mesh);
      const targetOpacity = Math.min(entry.baseOpacity, this.fadeOpacity);
      entry.currentOpacity += (targetOpacity - entry.currentOpacity) * (1 - Math.exp(-FADE_IN_RATE * safeDt));
      this._applyOpacity(entry, entry.currentOpacity);
    }

    // Fade back out & restore original shared material once clear
    for (const [mesh, entry] of this._faded.entries()) {
      if (this._hitThisFrame.has(mesh)) continue;
      entry.currentOpacity += (entry.baseOpacity - entry.currentOpacity) * (1 - Math.exp(-FADE_OUT_RATE * safeDt));
      if (Math.abs(entry.baseOpacity - entry.currentOpacity) < 0.015 || !mesh.parent) {
        this._restoreEntry(entry);
        this._faded.delete(mesh);
      } else {
        this._applyOpacity(entry, entry.currentOpacity);
      }
    }
  }

  /** Number of meshes currently faded (handy for diagnostics & tests). */
  get fadedCount() {
    return this._faded.size;
  }

  /** Restores every faded mesh to its exact original material and disposes cloned fade materials. */
  clear() {
    for (const entry of this._faded.values()) {
      this._restoreEntry(entry);
    }
    this._faded.clear();
    this._hitThisFrame.clear();
    this._candidates.length = 0;
  }
}
