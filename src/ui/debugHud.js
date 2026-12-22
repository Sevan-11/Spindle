import { EdgesGeometry, Group, LineBasicMaterial, LineSegments } from 'three';

const MOBILE_DRAW_CALL_BUDGET = 160;
const MOBILE_TRIANGLE_BUDGET = 120000;

export function createDebugHud({
  spider,
  grappleSystem,
  renderer = null,
  scene = null,
  walkables = [],
  onReset,
}) {
  const wrap = document.createElement('div');
  wrap.id = 'debug-hud-wrap';
  wrap.style.cssText =
    'position:fixed;top:calc(64px + env(safe-area-inset-top,0px));left:max(12px,env(safe-area-inset-left,0px));z-index:21;display:none;flex-direction:column;align-items:flex-start;gap:6px;font-family:monospace;font-size:12px;pointer-events:none;';

  const row = document.createElement('div');
  row.style.cssText =
    'display:flex;flex-direction:column;align-items:flex-start;gap:4px;pointer-events:auto;';

  const dbgBtnCss =
    'min-height:32px;padding:5px 10px;border:1px solid rgba(255,255,255,0.38);border-radius:4px;background:rgba(10,14,20,0.84);color:#e8f6ff;font:600 11px monospace;cursor:pointer;touch-action:none;';

  const btnToggle = document.createElement('button');
  btnToggle.id = 'btn-dbg-toggle';
  btnToggle.type = 'button';
  btnToggle.textContent = '[DBG]';
  btnToggle.className = 'dbg-btn';
  btnToggle.style.cssText = dbgBtnCss;

  const drawerActions = document.createElement('div');
  drawerActions.id = 'dbg-drawer-actions';
  drawerActions.style.cssText =
    'display:none;flex-direction:column;align-items:flex-start;gap:4px;margin-top:56px;pointer-events:auto;';

  const btnReset = document.createElement('button');
  btnReset.type = 'button';
  btnReset.textContent = '[Reset]';
  btnReset.className = 'dbg-btn';
  btnReset.style.cssText = dbgBtnCss;

  const btnColliders = document.createElement('button');
  btnColliders.id = 'btn-dbg-colliders';
  btnColliders.type = 'button';
  btnColliders.textContent = '[COLLIDERS]';
  btnColliders.className = 'dbg-btn';
  btnColliders.style.cssText = dbgBtnCss;

  const panel = document.createElement('pre');
  panel.id = 'debug-hud-panel';
  panel.style.cssText =
    'margin:0;padding:6px 8px;border-radius:3px;background:rgba(8,12,18,0.82);color:#d7f2ff;border:1px solid rgba(255,255,255,0.22);line-height:1.35;pointer-events:none;display:none;white-space:pre;';

  drawerActions.append(btnReset, btnColliders);
  row.append(btnToggle, drawerActions);
  wrap.append(row, panel);
  document.body.appendChild(wrap);

  let visible = false;
  let expanded = false;
  let showColliders = false;
  let colliderGroup = null;
  const colliderPairs = [];
  let fps = 60;
  let frames = 0;
  let lastFpsMs = performance.now();

  const ensureColliderWireframes = () => {
    if (colliderGroup || !scene) return;
    colliderGroup = new Group();
    colliderGroup.name = 'DebugWalkableColliders';
    colliderGroup.userData.noCameraOcclude = true;
    const wireMat = new LineBasicMaterial({
      color: 0x38ff8c,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    for (let idx = 0; idx < walkables.length; idx++) {
      const mesh = walkables[idx];
      if (!mesh || !mesh.geometry) continue;
      const lines = new LineSegments(new EdgesGeometry(mesh.geometry, 24), wireMat);
      lines.userData.noCameraOcclude = true;
      lines.raycast = () => {};
      lines.matrixAutoUpdate = false;
      mesh.updateMatrixWorld(true);
      lines.matrix.copy(mesh.matrixWorld);
      lines.matrixWorld.copy(mesh.matrixWorld);
      colliderGroup.add(lines);
      colliderPairs.push({ src: mesh, lines });
    }
    colliderGroup.visible = false;
    scene.add(colliderGroup);
  };

  const setCollidersVisible = (on) => {
    showColliders = !!on;
    if (showColliders) ensureColliderWireframes();
    if (colliderGroup) colliderGroup.visible = showColliders;
    btnColliders.style.borderColor = showColliders ? '#62f5a2' : 'rgba(255,255,255,0.38)';
    btnColliders.style.color = showColliders ? '#8affbe' : '#e8f6ff';
  };

  const toggleExpanded = () => {
    expanded = !expanded;
    panel.style.display = expanded ? 'block' : 'none';
    drawerActions.style.display = expanded ? 'flex' : 'none';
  };

  btnToggle.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    toggleExpanded();
  });
  btnToggle.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (ev.detail !== 0) return;
    toggleExpanded();
  });

  btnReset.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (onReset) onReset();
  });
  btnReset.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (ev.detail !== 0) return;
    if (onReset) onReset();
  });

  btnColliders.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    setCollidersVisible(!showColliders);
  });
  btnColliders.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (ev.detail !== 0) return;
    setCollidersVisible(!showColliders);
  });

  const fmt = (num) => (typeof num === 'number' && Number.isFinite(num) ? num.toFixed(2) : 'N/A');

  return {
    element: wrap,
    setVisible(nextVisible) {
      const next = !!nextVisible;
      if (visible === next) return;
      visible = next;
      wrap.style.display = visible ? 'flex' : 'none';
      if (!visible && showColliders) {
        setCollidersVisible(false);
      }
    },
    setCollidersVisible,
    isCollidersVisible() {
      return showColliders;
    },
    getMetrics() {
      const info = renderer?.info;
      return {
        fps,
        dpr: renderer ? renderer.getPixelRatio() : 1,
        calls: info?.render?.calls ?? 0,
        triangles: info?.render?.triangles ?? 0,
        geometries: info?.memory?.geometries ?? 0,
        textures: info?.memory?.textures ?? 0,
        state: spider.locomotionState || (spider.grounded ? 'GROUNDED' : 'AIRBORNE'),
      };
    },
    update() {
      if (showColliders && colliderGroup) {
        for (let idx = 0; idx < colliderPairs.length; idx++) {
          const pair = colliderPairs[idx];
          pair.lines.matrix.copy(pair.src.matrixWorld);
          pair.lines.matrixWorld.copy(pair.src.matrixWorld);
        }
      }
      frames++;
      const now = performance.now();
      if (now - lastFpsMs >= 500) {
        fps = Math.round((frames * 1000) / (now - lastFpsMs));
        frames = 0;
        lastFpsMs = now;
      }
      if (!expanded || !visible) return;

      const fsmState = spider.locomotionState || (spider.grounded ? 'GROUNDED' : 'AIRBORNE');
      const vel = spider.vel;
      const speed = vel ? Math.hypot(vel.x, vel.y, vel.z) : null;
      const normal = spider.surfaceNormal;
      const pos = spider.pos;
      const silkActive = grappleSystem?.isSwinging || grappleSystem?.isZipping;
      const silkDist =
        silkActive && grappleSystem?.activeAnchor && pos
          ? pos.distanceTo(grappleSystem.activeAnchor)
          : null;

      const renderInfo = renderer?.info?.render;
      const memInfo = renderer?.info?.memory;
      const calls = renderInfo ? renderInfo.calls : 0;
      const tris = renderInfo ? renderInfo.triangles : 0;
      const dpr = renderer ? renderer.getPixelRatio() : 1;
      const budgetFlag =
        calls <= MOBILE_DRAW_CALL_BUDGET && tris <= MOBILE_TRIANGLE_BUDGET ? 'OK' : 'OVER';

      panel.textContent =
        `FSM:    ${fsmState} | Sprint: ${spider.isSprinting ? 'ON' : 'OFF'}\n` +
        `Speed:  ${fmt(speed)} (${fmt(vel?.x)},${fmt(vel?.y)},${fmt(vel?.z)})\n` +
        `Normal: ${fmt(normal?.x)}, ${fmt(normal?.y)}, ${fmt(normal?.z)}\n` +
        `Silk:   ${silkActive ? 'ON' : 'OFF'} / ${silkDist !== null ? fmt(silkDist) + 'm' : 'N/A'}\n` +
        `Pos:    ${fmt(pos?.x)}, ${fmt(pos?.y)}, ${fmt(pos?.z)}\n` +
        `GPU:    ${calls} calls | ${(tris / 1000).toFixed(1)}k tris [${budgetFlag}]\n` +
        `Mem:    ${memInfo?.geometries ?? 0} geos | ${memInfo?.textures ?? 0} tex | DPR ${dpr.toFixed(2)}\n` +
        `FPS:    ${fps}`;
    },
  };
}
