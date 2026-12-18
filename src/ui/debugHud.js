import { EdgesGeometry, Group, LineBasicMaterial, LineSegments } from 'three';

export function createDebugHud({ spider, grappleSystem, scene = null, walkables = [], onReset }) {
  const wrap = document.createElement('div');
  wrap.id = 'debug-hud-wrap';
  wrap.style.cssText =
    'position:fixed;top:calc(64px + env(safe-area-inset-top,0px));left:max(12px,env(safe-area-inset-left,0px));z-index:21;display:none;flex-direction:column;align-items:flex-start;gap:6px;font-family:monospace;font-size:12px;pointer-events:none;';

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;flex-direction:column;align-items:flex-start;gap:4px;pointer-events:auto;';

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
  panel.style.cssText =
    'margin:0;padding:6px 8px;border-radius:3px;background:rgba(8,12,18,0.78);color:#d7f2ff;border:1px solid rgba(255,255,255,0.2);line-height:1.35;pointer-events:none;display:none;white-space:pre;';

  drawerActions.append(btnReset, btnColliders);
  row.append(btnToggle, drawerActions);
  wrap.append(row, panel);
  document.body.appendChild(wrap);

  let visible = false;
  let expanded = false;
  let showColliders = false;
  let colliderGroup = null;
  let colliderPairs = [];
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
    for (let i = 0; i < walkables.length; i++) {
      const m = walkables[i];
      if (!m || !m.geometry) continue;
      const lines = new LineSegments(new EdgesGeometry(m.geometry, 24), wireMat);
      lines.userData.noCameraOcclude = true;
      lines.raycast = () => {};
      lines.matrixAutoUpdate = false;
      m.updateMatrixWorld(true);
      lines.matrix.copy(m.matrixWorld);
      lines.matrixWorld.copy(m.matrixWorld);
      colliderGroup.add(lines);
      colliderPairs.push({ src: m, lines });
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
  btnToggle.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    toggleExpanded();
  });
  btnToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.detail !== 0) return;
    toggleExpanded();
  });

  btnReset.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (onReset) onReset();
  });
  btnReset.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.detail !== 0) return;
    if (onReset) onReset();
  });

  btnColliders.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setCollidersVisible(!showColliders);
  });
  btnColliders.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.detail !== 0) return;
    setCollidersVisible(!showColliders);
  });

  const f = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(2) : 'N/A');

  return {
    element: wrap,
    setVisible(v) {
      const next = !!v;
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
    update() {
      if (showColliders && colliderGroup) {
        for (let i = 0; i < colliderPairs.length; i++) {
          const pair = colliderPairs[i];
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
      const state = grappleSystem?.isZipping
        ? 'ZIP'
        : grappleSystem?.isSwinging
          ? 'SWING'
          : spider.impactRollTimer > 0
            ? 'ROLL'
            : spider.grounded
              ? 'GROUND'
              : 'AIR';
      const v = spider.vel;
      const spd = v ? Math.hypot(v.x, v.y, v.z) : null;
      const n = spider.surfaceNormal;
      const p = spider.pos;
      const silkActive = grappleSystem?.isSwinging || grappleSystem?.isZipping;
      const silkDist =
        silkActive && grappleSystem?.activeAnchor && p ? p.distanceTo(grappleSystem.activeAnchor) : null;
      panel.textContent =
        `State:  ${state} | Sprint: ${spider.isSprinting ? 'ON' : 'OFF'}\n` +
        `Speed:  ${f(spd)} (${f(v?.x)},${f(v?.y)},${f(v?.z)})\n` +
        `Ground: ${spider.grounded}\n` +
        `Normal: ${f(n?.x)}, ${f(n?.y)}, ${f(n?.z)}\n` +
        `Silk:   ${silkActive ? 'ON' : 'OFF'} / ${silkDist !== null ? f(silkDist) + 'm' : 'N/A'}\n` +
        `Pos:    ${f(p?.x)}, ${f(p?.y)}, ${f(p?.z)}\n` +
        `FPS:    ${fps}`;
    },
  };
}
