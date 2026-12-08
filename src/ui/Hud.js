import { GOAL_ELEVATION } from '../config/constants.js';
import { formatRunTime } from './formatTime.js';
export class Hud {
  constructor({
    canvas: t,
    onPounceDown: e,
    onPounceUp: n,
    onPounceCancel: i,
    onSilkTap: r,
    onSwingTap: a,
    onSwingDown: sd,
    onSwingUp: su,
    onWebZip: wz,
    onSenseTap: st,
    onOrbitDelta: o,
    onToggleMute: c,
    onPauseTap: l,
  }) {
    this.canvas = t;
    this.onPounceDown = e;
    this.onPounceUp = n;
    this.onPounceCancel = i;
    this.onSilkTap = r;
    this.onSwingTap = a;
    this.onSwingDown = sd || a;
    this.onSwingUp = su || null;
    this.onWebZip = wz || null;
    this.onSenseTap = st || null;
    this.onOrbitDelta = o;
    this.onToggleMute = c;
    this.onPauseTap = l;
    this._swingDownTime = 0;
    this._swingKeyHeld = false;
    this.input = {
      moveX: 0,
      moveZ: 0,
      sprint: false,
    };
    this._touchSprintToggle = false;
    this.isOrbiting = false;
    this.enabled = false;
    this.hudTopEl = document.getElementById('hud-top');
    this.touchControlsEl = document.getElementById('touch-controls');
    this.desktopHintsEl = document.getElementById('desktop-hints');
    this.elevFillEl = document.getElementById('hud-elev-fill');
    this.elevValueEl = document.getElementById('hud-elev-value');
    this.timerEl = document.getElementById('hud-timer');
    this.focusVignetteEl = document.getElementById('focus-vignette');
    this.rollComfortVignetteEl = document.getElementById('roll-comfort-vignette');
    this.btnSense = document.getElementById('btn-sense');
    this.btnMute = document.getElementById('btn-mute');
    this.btnPause = document.getElementById('btn-pause');
    this.stickZoneEl = document.getElementById('thumbstick-zone');
    this.stickBaseEl = document.getElementById('thumbstick-base');
    this.stickKnobEl = document.getElementById('thumbstick-knob');
    this.btnPounce = document.getElementById('btn-pounce');
    this.pounceCancelCueEl = document.getElementById('pounce-cancel-cue');
    this.btnSilk = document.getElementById('btn-silk');
    this.btnSwing = document.getElementById('btn-swing');
    this.silkDots = Array.from(document.querySelectorAll('#silk-dots .silk-dot'));
    this._detectTouchDevice();
    this._stickPointerId = null;
    this._stickCenterX = 0;
    this._stickCenterY = 0;
    this._stickMaxRadius = 40;
    this._stickVecX = 0;
    this._stickVecZ = 0;
    this._pouncePointerId = null;
    this._pounceCenterX = 0;
    this._pounceCenterY = 0;
    this._pounceCancelRadius = 64;
    this._pounceCancelArmed = false;
    this._pouncePointerCanceled = false;
    this._silkPointerId = null;
    this._swingPointerId = null;
    this._orbitPointerId = null;
    this._orbitLastX = 0;
    this._orbitLastY = 0;
    this._keys = new Set();
    this._spaceHeld = false;
    this._spaceCanceled = false;
    this._lastElevText = '';
    this._lastTimerText = '';
    this._lastSilkReady = false;
    this._lastSwingReady = false;
    this._lastRollOpacity = 0;
    this._bindEvents();
  }
  _isPointerClaimed(t) {
    return (
      t === this._stickPointerId ||
      t === this._pouncePointerId ||
      t === this._silkPointerId ||
      t === this._swingPointerId ||
      t === this._orbitPointerId
    );
  }
  _detectTouchDevice() {
    if (
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    ) {
      document.body.classList.add('is-touch');
    }
    window.addEventListener(
      'touchstart',
      () => {
        document.body.classList.add('is-touch');
      },
      {
        passive: true,
        once: true,
      },
    );
  }
  setGameplayVisible(t) {
    const e = !t;
    if (this.hudTopEl) {
      this.hudTopEl.classList.toggle('is-hidden', e);
    }
    if (this.touchControlsEl) {
      this.touchControlsEl.classList.toggle('is-hidden', e);
    }
    if (this.desktopHintsEl) {
      this.desktopHintsEl.classList.toggle('is-hidden', e);
    }
    if (e) {
      if (this.focusVignetteEl) {
        this.focusVignetteEl.classList.remove('is-active');
      }
      this.setRollComfort(0);
    }
  }
  setRollComfort(t) {
    if (!this.rollComfortVignetteEl) {
      return;
    }
    const n = Math.max(0, Math.min(1, Number(t) || 0)) * 0.35;
    if (Math.abs(n - this._lastRollOpacity) > 0.002 || (n === 0 && this._lastRollOpacity !== 0)) {
      this._lastRollOpacity = n;
      this.rollComfortVignetteEl.style.opacity = n === 0 ? '0' : n.toFixed(3);
    }
  }
  setEnabled(t) {
    const e = !!t;
    if (this.enabled !== e) {
      this.enabled = e;
      if (!e) {
        this.clearInputs();
      }
    }
  }
  clearInputs() {
    this._stickPointerId = null;
    this._stickVecX = 0;
    this._stickVecZ = 0;
    this._pouncePointerId = null;
    this._pounceCancelArmed = false;
    this._pouncePointerCanceled = false;
    this._silkPointerId = null;
    this._swingPointerId = null;
    this._orbitPointerId = null;
    this.isOrbiting = false;
    this._keys.clear();
    this._spaceHeld = false;
    this._spaceCanceled = false;
    this.input.moveX = 0;
    this.input.moveZ = 0;
    if (this.stickBaseEl) {
      this.stickBaseEl.classList.remove('is-active');
    }
    if (this.stickKnobEl) {
      this.stickKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    this._clearPounceVisuals();
    if (this.btnSilk) {
      this.btnSilk.classList.remove('is-active');
    }
    if (this.btnSwing) {
      this.btnSwing.classList.remove('is-active');
    }
    this.setRollComfort(0);
  }
  _setPounceCancelUI(t) {
    this._pounceCancelArmed = !!t;
    if (this.btnPounce) {
      this.btnPounce.classList.toggle('is-canceling', this._pounceCancelArmed);
    }
    if (this.pounceCancelCueEl) {
      this.pounceCancelCueEl.classList.toggle('is-visible', this._pounceCancelArmed);
    }
  }
  _clearPounceVisuals() {
    this._pounceCancelArmed = false;
    if (this.btnPounce) {
      this.btnPounce.classList.remove('is-active', 'is-canceling');
    }
    if (this.pounceCancelCueEl) {
      this.pounceCancelCueEl.classList.remove('is-visible');
    }
  }
  _cancelSpacePounce() {
    this._spaceCanceled = true;
    this._clearPounceVisuals();
    if (this.onPounceCancel) {
      this.onPounceCancel();
    }
  }
  _cancelActivePounceFromInterruption() {
    if (this._spaceHeld) {
      this._spaceCanceled = true;
    }
    if (this._pouncePointerId !== null) {
      this._pouncePointerCanceled = true;
    }
    this._clearPounceVisuals();
    if (this.onPounceCancel) {
      this.onPounceCancel();
    }
  }
  setTouchLayout(t) {
    document.body.classList.toggle('layout-left-handed', t === 'left-handed');
  }
  _bindEvents() {
    this.stickZoneEl.addEventListener('pointerdown', (c) => {
      if (!this.enabled || this._stickPointerId !== null || this._isPointerClaimed(c.pointerId)) {
        return;
      }
      c.preventDefault();
      c.stopPropagation();
      this._stickPointerId = c.pointerId;
      try {
        this.stickZoneEl.setPointerCapture(c.pointerId);
      } catch {}
      const l = this.stickBaseEl.getBoundingClientRect();
      this._stickCenterX = l.left + l.width * 0.5;
      this._stickCenterY = l.top + l.height * 0.5;
      this._stickMaxRadius = Math.max(28, l.width * 0.36);
      this.stickBaseEl.classList.add('is-active');
      this._updateStickFromPoint(c.clientX, c.clientY);
    });
    const t = (c) => {
      if (!(!this.enabled || c.pointerId !== this._stickPointerId)) {
        c.preventDefault();
        this._updateStickFromPoint(c.clientX, c.clientY);
      }
    };
    const e = (c) => {
      if (c.pointerId === this._stickPointerId) {
        this._stickPointerId = null;
        this._stickVecX = 0;
        this._stickVecZ = 0;
        this.stickBaseEl.classList.remove('is-active');
        this.stickKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._recomputeCombinedInput();
      }
    };
    window.addEventListener('pointermove', t);
    window.addEventListener('pointerup', e);
    window.addEventListener('pointercancel', e);
    this.stickZoneEl.addEventListener('lostpointercapture', e);
    this.btnPounce.addEventListener('pointerdown', (c) => {
      if (
        !this.enabled ||
        this._pouncePointerId !== null ||
        this._isPointerClaimed(c.pointerId) ||
        (c.pointerType === 'mouse' && c.button !== 0)
      ) {
        return;
      }
      c.preventDefault();
      c.stopPropagation();
      this._pouncePointerId = c.pointerId;
      const l = this.btnPounce.getBoundingClientRect();
      this._pounceCenterX = l.left + l.width * 0.5;
      this._pounceCenterY = l.top + l.height * 0.5;
      this._pounceCancelRadius = Math.max(58, l.width * 0.85);
      this._pounceCancelArmed = false;
      this._pouncePointerCanceled = false;
      try {
        this.btnPounce.setPointerCapture(c.pointerId);
      } catch {}
      this.btnPounce.classList.add('is-active');
      this.btnPounce.classList.remove('is-canceling');
      if (this.pounceCancelCueEl) {
        this.pounceCancelCueEl.classList.remove('is-visible');
      }
      this.onPounceDown();
    });
    const n = (c) => {
      if (!this.enabled || c.pointerId !== this._pouncePointerId || this._pouncePointerCanceled) {
        return;
      }
      const h =
        Math.hypot(c.clientX - this._pounceCenterX, c.clientY - this._pounceCenterY) >
        this._pounceCancelRadius;
      if (h !== this._pounceCancelArmed) {
        this._setPounceCancelUI(h);
      }
    };
    const i = (c) => {
      if (c.pointerId !== this._pouncePointerId) {
        return;
      }
      const l =
        this._pounceCancelArmed || c.type === 'pointercancel' || c.type === 'lostpointercapture';
      const h = this._pouncePointerCanceled;
      this._pouncePointerId = null;
      this._pouncePointerCanceled = false;
      this._clearPounceVisuals();
      if (this.enabled && !h) {
        if (l) {
          if (this.onPounceCancel) {
            this.onPounceCancel();
          }
        } else {
          this.onPounceUp();
        }
      }
    };
    window.addEventListener('pointermove', n);
    window.addEventListener('pointerup', i);
    window.addEventListener('pointercancel', i);
    this.btnPounce.addEventListener('lostpointercapture', i);
    // Prevent mobile long-press context menus and text selection across gameplay surfaces
    const gameRootEl = document.getElementById('game-root');
    const suppressContext = (ev) => {
      ev.preventDefault();
    };
    const suppressTouchDefault = (ev) => {
      if (this.enabled) {
        ev.preventDefault();
      }
    };
    if (gameRootEl) {
      gameRootEl.addEventListener('contextmenu', suppressContext);
      gameRootEl.addEventListener('selectstart', suppressContext);
    }
    for (const el of [
      this.canvas,
      this.stickZoneEl,
      this.btnPounce,
      this.btnSilk,
      this.btnSwing,
    ]) {
      if (!el) continue;
      el.addEventListener('contextmenu', suppressContext);
      el.addEventListener('touchstart', suppressTouchDefault, { passive: false });
      el.addEventListener('touchmove', suppressTouchDefault, { passive: false });
    }
    this.btnSilk.addEventListener('pointerdown', (c) => {
      if (!(!this.enabled || this._isPointerClaimed(c.pointerId))) {
        c.preventDefault();
        c.stopPropagation();
        this._silkPointerId = c.pointerId;
        try {
          this.btnSilk.setPointerCapture(c.pointerId);
        } catch {}
        this.btnSilk.classList.add('is-active');
        this.onSilkTap();
      }
    });
    const r = (c) => {
      if (c.pointerId === this._silkPointerId) {
        this._silkPointerId = null;
        this.btnSilk.classList.remove('is-active');
      }
    };
    window.addEventListener('pointerup', r);
    window.addEventListener('pointercancel', r);
    this.btnSilk.addEventListener('lostpointercapture', r);
    this.btnSwing.addEventListener('pointerdown', (c) => {
      if (!(!this.enabled || this._isPointerClaimed(c.pointerId))) {
        c.preventDefault();
        c.stopPropagation();
        this._swingPointerId = c.pointerId;
        this._swingDownTime = performance.now();
        try {
          this.btnSwing.setPointerCapture(c.pointerId);
        } catch {}
        this.btnSwing.classList.add('is-active');
        if (this.onSwingDown && this.onSwingDown()) {
          this._cancelActivePounceFromInterruption();
        }
      }
    });
    const a = (c) => {
      if (c.pointerId === this._swingPointerId) {
        this._swingPointerId = null;
        this.btnSwing.classList.remove('is-active');
        if (this.enabled) {
          const canceled = c.type === 'pointercancel' || c.type === 'lostpointercapture';
          const heldMs = performance.now() - this._swingDownTime;
          if (!canceled && heldMs < 190 && this.onWebZip) {
            this.onWebZip();
          } else if (this.onSwingUp) {
            this.onSwingUp();
          }
        }
      }
    };
    window.addEventListener('pointerup', a);
    window.addEventListener('pointercancel', a);
    this.btnSwing.addEventListener('lostpointercapture', a);
    window.addEventListener('contextmenu', (c) => {
      if (this.enabled) {
        c.preventDefault();
      }
    });
    window.addEventListener(
      'pointerdown',
      (c) => {
        if (this.enabled && c.button === 2 && this._spaceHeld) {
          c.preventDefault();
          c.stopPropagation();
          if (!this._spaceCanceled) {
            this._cancelSpacePounce();
          }
        }
      },
      {
        capture: true,
      },
    );
    this.canvas.addEventListener('pointerdown', (c) => {
      if (
        !(!this.enabled || this._orbitPointerId !== null) &&
        !(c.target !== this.canvas || this._isPointerClaimed(c.pointerId)) &&
        !(c.button === 2 && this._spaceHeld) &&
        !(c.pointerType === 'mouse' && c.button !== 0 && c.button !== 2)
      ) {
        c.preventDefault();
        this._orbitPointerId = c.pointerId;
        this._orbitLastX = c.clientX;
        this._orbitLastY = c.clientY;
        this.isOrbiting = true;
        try {
          this.canvas.setPointerCapture(c.pointerId);
        } catch {}
      }
    });
    window.addEventListener('pointermove', (c) => {
      if (!this.enabled || c.pointerId !== this._orbitPointerId) {
        return;
      }
      const l = c.clientX - this._orbitLastX;
      const h = c.clientY - this._orbitLastY;
      this._orbitLastX = c.clientX;
      this._orbitLastY = c.clientY;
      this.onOrbitDelta(-l * 0.0068, h * 0.0056);
    });
    const o = (c) => {
      if (c.pointerId === this._orbitPointerId) {
        this._orbitPointerId = null;
        this.isOrbiting = false;
      }
    };
    window.addEventListener('pointerup', o);
    window.addEventListener('pointercancel', o);
    this.canvas.addEventListener('lostpointercapture', o);
    window.addEventListener('keydown', (c) => {
      const l = c.code;
      if (l === 'Escape' && !c.repeat) {
        c.preventDefault();
        if (this.onPauseTap) {
          this.onPauseTap();
        }
        return;
      }
      if (this.enabled) {
        if (
          l === 'KeyW' ||
          l === 'KeyA' ||
          l === 'KeyS' ||
          l === 'KeyD' ||
          l === 'ArrowUp' ||
          l === 'ArrowDown' ||
          l === 'ArrowLeft' ||
          l === 'ArrowRight'
        ) {
          this._keys.add(l);
          this._recomputeCombinedInput();
        } else if (l === 'Space') {
          c.preventDefault();
          if (!c.repeat && !this._spaceHeld) {
            this._spaceHeld = true;
            this._spaceCanceled = false;
            this.btnPounce.classList.add('is-active');
            this.btnPounce.classList.remove('is-canceling');
            this.onPounceDown();
          }
        } else if (l === 'KeyC' && !c.repeat) {
          if (this._spaceHeld && !this._spaceCanceled) {
            c.preventDefault();
            this._cancelSpacePounce();
          } else if (this._pouncePointerId !== null && !this._pouncePointerCanceled) {
            c.preventDefault();
            this._pouncePointerCanceled = true;
            this._clearPounceVisuals();
            if (this.onPounceCancel) {
              this.onPounceCancel();
            }
          }
        } else if (l === 'KeyQ' && !c.repeat) {
          this.onSilkTap();
        } else if ((l === 'KeyR' || l === 'Tab') && !c.repeat) {
          c.preventDefault();
          if (this.onSenseTap) {
            this.onSenseTap();
          }
        } else if (l === 'ShiftLeft' || l === 'ShiftRight') {
          this._keys.add(l);
          this._recomputeCombinedInput();
        } else if (
          (l === 'KeyE' || l === 'KeyF') &&
          !c.repeat &&
          !this._swingKeyHeld
        ) {
          this._swingKeyHeld = true;
          this._swingDownTime = performance.now();
          if (this.btnSwing) {
            this.btnSwing.classList.add('is-active');
          }
          if (this.onSwingDown && this.onSwingDown()) {
            this._cancelActivePounceFromInterruption();
          }
        }
      }
    });
    window.addEventListener('keyup', (c) => {
      const l = c.code;
      if (this._keys.delete(l)) {
        this._recomputeCombinedInput();
      }
      if (
        (l === 'KeyE' || l === 'KeyF') &&
        this._swingKeyHeld
      ) {
        this._swingKeyHeld = false;
        if (this.btnSwing) {
          this.btnSwing.classList.remove('is-active');
        }
        if (this.enabled) {
          const heldMs = performance.now() - this._swingDownTime;
          if (heldMs < 190 && this.onWebZip) {
            this.onWebZip();
          } else if (this.onSwingUp) {
            this.onSwingUp();
          }
        }
      }
      if (l === 'Space' && this._spaceHeld) {
        const h = this._spaceCanceled;
        this._spaceHeld = false;
        this._spaceCanceled = false;
        this._clearPounceVisuals();
        if (this.enabled && !h) {
          this.onPounceUp();
        }
      }
    });
    const cluster = document.getElementById('action-cluster');
    if (cluster) {
      const btnSprint = document.createElement('button');
      btnSprint.id = 'btn-sprint';
      btnSprint.type = 'button';
      btnSprint.className = 'action-btn action-btn--secondary';
      btnSprint.style.cssText = 'left:4px;top:6px;width:52px;height:52px;font-size:0.56rem;';
      btnSprint.innerHTML = '<span class="action-btn__label">SPRINT</span>';
      btnSprint.addEventListener('contextmenu', (ev) => ev.preventDefault());
      btnSprint.addEventListener('pointerdown', (ev) => {
        if (!this.enabled) return;
        ev.preventDefault();
        ev.stopPropagation();
        this._touchSprintToggle = !this._touchSprintToggle;
        btnSprint.classList.toggle('is-active', this._touchSprintToggle);
        btnSprint.style.borderColor = this._touchSprintToggle ? '#2ee59d' : '';
        btnSprint.style.boxShadow = this._touchSprintToggle ? '0 0 14px rgba(46,229,157,0.55)' : '';
        this._recomputeCombinedInput();
      });
      cluster.appendChild(btnSprint);
      this.btnSprint = btnSprint;
    }
    if (this.btnSense) {
      this.btnSense.addEventListener('pointerdown', (c) => {
        c.stopPropagation();
      });
      this.btnSense.addEventListener('click', (c) => {
        c.stopPropagation();
        if (this.enabled && this.onSenseTap) {
          this.onSenseTap();
        }
      });
    }
    if (this.btnMute) {
      this.btnMute.addEventListener('pointerdown', (c) => {
        c.stopPropagation();
      });
      this.btnMute.addEventListener('click', (c) => {
        c.stopPropagation();
        if (this.onToggleMute) {
          const l = this.onToggleMute();
          this.setMutedState(l);
        }
      });
    }
    if (this.btnPause) {
      this.btnPause.addEventListener('pointerdown', (c) => {
        c.stopPropagation();
      });
      this.btnPause.addEventListener('click', (c) => {
        c.stopPropagation();
        if (this.onPauseTap) {
          this.onPauseTap();
        }
      });
    }
  }
  setMutedState(t) {
    if (this.btnMute) {
      this.btnMute.classList.toggle('is-muted', !!t);
      this.btnMute.setAttribute('aria-pressed', t ? 'true' : 'false');
    }
  }
  _updateStickFromPoint(t, e) {
    let n = t - this._stickCenterX;
    let i = e - this._stickCenterY;
    const r = Math.hypot(n, i);
    const a = this._stickMaxRadius;
    if (r > a) {
      n = (n / r) * a;
      i = (i / r) * a;
    }
    this.stickKnobEl.style.transform = `translate3d(${n.toFixed(1)}px, ${i.toFixed(1)}px, 0px)`;
    this._stickVecX = n / a;
    this._stickVecZ = i / a;
    this._recomputeCombinedInput();
  }
  _recomputeCombinedInput() {
    let t = 0;
    let e = 0;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) {
      t -= 1;
    }
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) {
      t += 1;
    }
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) {
      e -= 1;
    }
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) {
      e += 1;
    }
    if (t !== 0 || e !== 0) {
      const n = Math.hypot(t, e);
      this.input.moveX = t / n;
      this.input.moveZ = e / n;
    } else {
      this.input.moveX = this._stickVecX;
      this.input.moveZ = this._stickVecZ;
    }
    this.input.sprint =
      this._touchSprintToggle || this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');
  }
  update({
    elevation: t,
    elapsedSec: e = 0,
    silkCount: n,
    silkReady: i,
    swingReady: r,
    focusActive: a,
    rollComfort: o = 0,
    clocksRestored = 0,
    totalClocks = 4,
    sparksCollected = 0,
    totalSparks = 24,
  }) {
    const pct = totalClocks > 0 ? Math.round((clocksRestored / totalClocks) * 100) : 0;
    const h = `${clocksRestored}/${totalClocks} · ✦ ${sparksCollected}/${totalSparks}`;
    if (h !== this._lastElevText) {
      this._lastElevText = h;
      this.elevValueEl.textContent = h;
      this.elevFillEl.style.width = `${pct}%`;
    }
    const u = formatRunTime(e);
    if (this.timerEl && u !== this._lastTimerText) {
      this._lastTimerText = u;
      this.timerEl.textContent = u;
    }
    this._lastSilkReady = !!i;
    this._lastSwingReady = !!r;
    if (!a && this.btnPounce && this.btnPounce.classList.contains('is-active')) {
      if (this._spaceHeld) {
        this._spaceCanceled = true;
      }
      if (this._pouncePointerId !== null) {
        this._pouncePointerCanceled = true;
      }
      this._clearPounceVisuals();
    }
    this.btnSilk.classList.toggle('is-ready', i);
    this.btnSwing.classList.toggle('is-ready', r);
    this.focusVignetteEl.classList.toggle('is-active', a);
    this.setRollComfort(o);
    for (let d = 0; d < this.silkDots.length; d++) {
      this.silkDots[d].classList.toggle('is-filled', d < n);
    }
  }
}
