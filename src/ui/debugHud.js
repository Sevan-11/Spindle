export function createDebugHud({ spider, grappleSystem, onReset }) {
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;top:calc(52px + env(safe-area-inset-top,0px));left:10px;z-index:25;display:flex;flex-direction:column;align-items:flex-start;gap:4px;font-family:monospace;font-size:11px;pointer-events:none;';

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:4px;pointer-events:auto;';

  const btnStyle =
    'padding:3px 7px;border:1px solid rgba(255,255,255,0.35);border-radius:3px;background:rgba(10,14,20,0.78);color:#e8f6ff;font:600 11px monospace;cursor:pointer;';

  const btnToggle = document.createElement('button');
  btnToggle.type = 'button';
  btnToggle.textContent = '[DBG]';
  btnToggle.style.cssText = btnStyle;

  const btnReset = document.createElement('button');
  btnReset.type = 'button';
  btnReset.textContent = '[Reset]';
  btnReset.style.cssText = btnStyle + 'display:none;';

  const panel = document.createElement('pre');
  panel.style.cssText =
    'margin:0;padding:6px 8px;border-radius:3px;background:rgba(8,12,18,0.72);color:#d7f2ff;border:1px solid rgba(255,255,255,0.2);line-height:1.35;pointer-events:none;display:none;white-space:pre;';

  row.append(btnToggle, btnReset);
  wrap.append(row, panel);
  document.body.appendChild(wrap);

  let expanded = false;
  let fps = 60;
  let frames = 0;
  let lastFpsMs = performance.now();

  btnToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    expanded = !expanded;
    panel.style.display = expanded ? 'block' : 'none';
    btnReset.style.display = expanded ? 'inline-block' : 'none';
  });

  btnReset.addEventListener('click', (e) => {
    e.stopPropagation();
    if (onReset) onReset();
  });

  const f = (n) => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(2) : 'N/A');

  return {
    update() {
      frames++;
      const now = performance.now();
      if (now - lastFpsMs >= 500) {
        fps = Math.round((frames * 1000) / (now - lastFpsMs));
        frames = 0;
        lastFpsMs = now;
      }
      if (!expanded) return;
      const state = spider.isSwinging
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
        silkActive && grappleSystem?.anchorPos && p ? p.distanceTo(grappleSystem.anchorPos) : null;
      panel.textContent =
        `State:  ${state}\n` +
        `Speed:  ${f(spd)} (${f(v?.x)},${f(v?.y)},${f(v?.z)})\n` +
        `Ground: ${spider.grounded}\n` +
        `Normal: ${f(n?.x)}, ${f(n?.y)}, ${f(n?.z)}\n` +
        `Silk:   ${silkActive ? 'ON' : 'OFF'} / ${silkDist !== null ? f(silkDist) + 'm' : 'N/A'}\n` +
        `Pos:    ${f(p?.x)}, ${f(p?.y)}, ${f(p?.z)}\n` +
        `FPS:    ${fps}`;
    },
  };
}
