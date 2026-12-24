import { formatRunTime } from './formatTime.js';
import {
  MEMORY_QUOTE_FADE_MS,
  MEMORY_QUOTE_GAP_MS,
  computeMemoryQuoteDurationMs,
  formatMemoryLabel,
} from './memoryReveal.js';
export class Hud {
  constructor({
    canvas: t,
    spider = null,
    camera = null,
    grappleSystem = null,
    onPounceDown: e,
    onPounceUp: n,
    onPounceCancel: i,
    onTargetedPounceDown: tpd,
    onTargetedPounceUp: tpu,
    onTargetedPounceCancel: tpc,
    onSilkTap: r,
    onSilkHold: sh,
    onSwingTap: a,
    onSwingDown: sd,
    onSwingUp: su,
    onWebZip: wz,
    onSenseTap: st,
    onFocusToggle: ft,
    onOrbitDelta: o,
    onToggleMute: c,
    onPauseTap: l,
  }) {
    this.canvas = t;
    this.spider = spider;
    this.camera = camera;
    this.grappleSystem = grappleSystem;
    this.onPounceDown = e;
    this.onPounceUp = n;
    this.onPounceCancel = i;
    this.onTargetedPounceDown = tpd || null;
    this.onTargetedPounceUp = tpu || null;
    this.onTargetedPounceCancel = tpc || null;
    this.onSilkTap = r;
    this.onSilkHold = sh || null;
    this.onSwingTap = a;
    this.onSwingDown = sd || a;
    this.onSwingUp = su || null;
    this.onWebZip = wz || null;
    this.onSenseTap = st || null;
    this.onFocusToggle = ft || null;
    this.onOrbitDelta = o;
    this.onToggleMute = c;
    this.onPauseTap = l;
    this._tpPointerId = null;
    this._tpLastX = 0;
    this._tpLastY = 0;
    this._tpKeyHeld = false;
    this._tpRightMouseHeld = false;
    this._swingDownTime = 0;
    this._swingDownEventTime = 0;
    this._swingStartedOnDown = false;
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
    this.sprintPillEl = document.getElementById('hud-sprint-pill');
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
    this.btnSilk = document.getElementById('btn-silk');
    this.btnSwing = document.getElementById('btn-swing');
    this.silkDots = Array.from(document.querySelectorAll('#silk-dots .silk-dot'));
    this._collectiblePillEl = document.createElement('div');
    this._collectiblePillEl.id = 'hud-collectible-pill';
    this._collectiblePillEl.style.cssText =
      'position:fixed;top:max(58px,calc(env(safe-area-inset-top) + 52px));left:50%;transform:translateX(-50%) scale(1);z-index:12;pointer-events:none;background:rgba(12,16,24,0.72);border:1px solid rgba(255,214,120,0.38);border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700;color:#ffe28a;letter-spacing:0.04em;transition:transform 0.2s ease,opacity 0.18s ease;opacity:0;';
    this._collectiblePillEl.textContent = '✦ 0 / 5';
    document.body.appendChild(this._collectiblePillEl);
    this._collectiblePopTimer = null;

    this._focusOverlayEl = document.createElement('div');
    this._focusOverlayEl.id = 'hunters-focus-vignette';
    this._focusOverlayEl.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:9;opacity:0;transition:opacity 0.25s ease;background:radial-gradient(circle at center,rgba(14,20,48,0) 40%,rgba(10,14,38,0.82) 100%);';
    document.body.appendChild(this._focusOverlayEl);

    this.btnFocus = document.createElement('button');
    this.btnFocus.id = 'btn-focus';
    this.btnFocus.type = 'button';
    this.btnFocus.textContent = 'FOCUS';
    this.btnFocus.style.cssText =
      'position:fixed;left:max(18px,env(safe-area-inset-left));top:108px;width:48px;height:48px;border-radius:50%;z-index:16;background:rgba(12,16,24,0.72);border:1.5px solid rgba(92,232,255,0.42);color:#cfefff;font-size:10px;font-weight:700;letter-spacing:0.04em;display:flex;align-items:center;justify-content:center;padding:0;touch-action:none;user-select:none;-webkit-user-select:none;opacity:0;pointer-events:none;transition:opacity 0.18s ease,border-color 0.15s ease,box-shadow 0.15s ease,background 0.15s ease;';
    this.btnFocus.addEventListener('contextmenu', (ev) => ev.preventDefault());
    this.btnFocus.addEventListener('pointerdown', (ev) => {
      if (!this.enabled) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (this.onFocusToggle) this.onFocusToggle();
    });
    document.body.appendChild(this.btnFocus);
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
    if (this._collectiblePillEl) {
      this._collectiblePillEl.style.opacity = t ? '1' : '0';
    }
    if (this.btnFocus) {
      this.btnFocus.style.opacity = t ? '1' : '0';
      this.btnFocus.style.pointerEvents = t ? 'auto' : 'none';
    }
    if (e) {
      if (this.focusVignetteEl) {
        this.focusVignetteEl.classList.remove('is-active');
      }
      if (this.sprintPillEl) {
        this.sprintPillEl.classList.remove('is-active');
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
    this._swingKeyHeld = false;
    this._swingStartedOnDown = false;
    this._orbitPointerId = null;
    this.isOrbiting = false;
    this._keys.clear();
    this._spaceHeld = false;
    this._spaceCanceled = false;
    this._touchSprintToggle = false;
    this.input.moveX = 0;
    this.input.moveZ = 0;
    this.input.sprint = false;
    this._recomputeCombinedInput();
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
    if (this.btnSprint) {
      this.btnSprint.classList.remove('is-active');
    }
    if (this.sprintPillEl) {
      this.sprintPillEl.classList.remove('is-active');
    }
    this.setRollComfort(0);
  }
  _clearPounceVisuals() {
    this._pounceCancelArmed = false;
    if (this.btnPounce) {
      this.btnPounce.classList.remove('is-active');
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
    const WEB_ZIP_TAP_MS = 120;
    window.addEventListener('blur', () => this.clearInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearInputs();
      }
    });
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
      this._pounceCancelArmed = false;
      this._pouncePointerCanceled = false;
      try {
        this.btnPounce.setPointerCapture(c.pointerId);
      } catch {}
      this.btnPounce.classList.add('is-active');
      this.onPounceDown();
    });
    const i = (c) => {
      if (c.pointerId !== this._pouncePointerId) {
        return;
      }
      const canceled = c.type === 'pointercancel' || c.type === 'lostpointercapture';
      const h = this._pouncePointerCanceled;
      this._pouncePointerId = null;
      this._pouncePointerCanceled = false;
      this._clearPounceVisuals();
      if (this.enabled && !h) {
        if (canceled) {
          if (this.onPounceCancel) {
            this.onPounceCancel();
          }
        } else {
          this.onPounceUp();
        }
      }
    };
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
    if (this.btnSilk) {
      const lbl = this.btnSilk.querySelector('.action-btn__label');
      if (lbl) lbl.textContent = 'ANCHOR';
    }
    this.btnSilk.addEventListener('pointerdown', (c) => {
      if (!(!this.enabled || this._isPointerClaimed(c.pointerId))) {
        c.preventDefault();
        c.stopPropagation();
        this._silkPointerId = c.pointerId;
        this._silkLastX = c.clientX;
        this._silkLastY = c.clientY;
        this._silkHoldFired = false;
        const sp = this.spider;
        const holdMs = sp && sp.isTethered ? 450 : 250;
        if (this._silkHoldTimer) clearTimeout(this._silkHoldTimer);
        this._silkHoldTimer = setTimeout(() => {
          this._silkHoldTimer = null;
          if (this._silkPointerId !== null && this.enabled && sp) {
            if (sp.isRappelling || sp.isTethered) {
              this._silkHoldFired = true;
              sp.cutDragline();
            } else if (sp.beginAnchorAim()) {
              this._silkHoldFired = true;
            }
          }
        }, holdMs);
        try {
          this.btnSilk.setPointerCapture(c.pointerId);
        } catch {}
        this.btnSilk.classList.add('is-active');
      }
    });
    const silkMove = (c) => {
      if (!this.enabled || c.pointerId !== this._silkPointerId) return;
      const dx = c.clientX - this._silkLastX;
      const dy = c.clientY - this._silkLastY;
      this._silkLastX = c.clientX;
      this._silkLastY = c.clientY;
      const sp = this.spider;
      if (sp && sp.isAnchorAiming && (Math.abs(dx) > 0 || Math.abs(dy) > 0)) {
        this.isOrbiting = true;
        this.onOrbitDelta(-dx * 0.0068, dy * 0.0056);
      }
    };
    const r = (c) => {
      if (c.pointerId === this._silkPointerId) {
        this._silkPointerId = null;
        if (this._orbitPointerId === null && this._swingPointerId === null && this._tpPointerId === null) {
          this.isOrbiting = false;
        }
        if (this._silkHoldTimer) {
          clearTimeout(this._silkHoldTimer);
          this._silkHoldTimer = null;
        }
        this.btnSilk.classList.remove('is-active');
        const sp = this.spider;
        const cam = this.camera;
        if (this.enabled) {
          if (sp && sp.isAnchorAiming) {
            if (c.type === 'pointerup') {
              sp.releaseAnchorAim();
            } else {
              sp.cancelAnchorAim();
            }
          } else if (!this._silkHoldFired && c.type === 'pointerup') {
            if (sp) sp.onAnchorQuickTap(cam);
          }
        }
        this._silkHoldFired = false;
      }
    };
    window.addEventListener('pointermove', silkMove);
    window.addEventListener('pointerup', r);
    window.addEventListener('pointercancel', r);
    this.btnSilk.addEventListener('lostpointercapture', r);
    this.btnSwing.addEventListener('pointerdown', (c) => {
      if (!(!this.enabled || this._isPointerClaimed(c.pointerId))) {
        c.preventDefault();
        c.stopPropagation();
        this._swingPointerId = c.pointerId;
        this._swingLastX = c.clientX;
        this._swingLastY = c.clientY;
        this._swingDownTime = performance.now();
        this._swingDownEventTime = c.timeStamp;
        try {
          this.btnSwing.setPointerCapture(c.pointerId);
        } catch {}
        this.btnSwing.classList.add('is-active');
        this._swingStartedOnDown = !!(this.onSwingDown && this.onSwingDown());
        if (this._swingStartedOnDown) {
          this._cancelActivePounceFromInterruption();
        }
      }
    });
    const swingMove = (c) => {
      if (!this.enabled || c.pointerId !== this._swingPointerId) {
        return;
      }
      const dx = c.clientX - this._swingLastX;
      const dy = c.clientY - this._swingLastY;
      this._swingLastX = c.clientX;
      this._swingLastY = c.clientY;
      if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
        this.isOrbiting = true;
        this.onOrbitDelta(-dx * 0.0068, dy * 0.0056);
      }
    };
    const a = (c) => {
      if (c.pointerId === this._swingPointerId) {
        this._swingPointerId = null;
        if (this._orbitPointerId === null) {
          this.isOrbiting = false;
        }
        const started = this._swingStartedOnDown;
        this._swingStartedOnDown = false;
        this.btnSwing.classList.remove('is-active');
        if (this.enabled) {
          const canceled = c.type === 'pointercancel' || c.type === 'lostpointercapture';
          const wallMs = performance.now() - this._swingDownTime;
          const evMs =
            typeof c.timeStamp === 'number' && c.timeStamp >= this._swingDownEventTime
              ? c.timeStamp - this._swingDownEventTime
              : wallMs;
          const heldMs = Math.min(wallMs, evMs);
          if (started && !canceled && heldMs < WEB_ZIP_TAP_MS && this.onWebZip) {
            this.onWebZip();
          } else if (this.onSwingUp) {
            this.onSwingUp();
          }
        }
      }
    };
    window.addEventListener('pointermove', swingMove);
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
      if ((l === 'Escape' || c.key === 'Escape') && !c.repeat) {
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
          c.preventDefault();
          if (this.onFocusToggle) this.onFocusToggle();
        } else if (l === 'KeyX' && !c.repeat) {
          this.spider?.cutDragline();
          this.grappleSystem?.clearAllStrands();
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
          const spPull = this.spider;
          if (
            l === 'KeyE' &&
            spPull &&
            spPull.grounded &&
            !spPull.isTethered &&
            !spPull.isRappelling &&
            spPull.pullTarget
          ) {
            spPull.onAnchorQuickTap(this.camera);
            return;
          }
          this._swingKeyHeld = true;
          this._swingDownTime = performance.now();
          this._swingDownEventTime = c.timeStamp;
          if (this.btnSwing) {
            this.btnSwing.classList.add('is-active');
          }
          this._swingStartedOnDown = !!(this.onSwingDown && this.onSwingDown());
          if (this._swingStartedOnDown) {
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
        const started = this._swingStartedOnDown;
        this._swingStartedOnDown = false;
        if (this.btnSwing) {
          this.btnSwing.classList.remove('is-active');
        }
        if (this.enabled) {
          const wallMs = performance.now() - this._swingDownTime;
          const evMs =
            typeof c.timeStamp === 'number' && c.timeStamp >= this._swingDownEventTime
              ? c.timeStamp - this._swingDownEventTime
              : wallMs;
          const heldMs = Math.min(wallMs, evMs);
          const zipped = started && heldMs < WEB_ZIP_TAP_MS && this.onWebZip && this.onWebZip();
          if (!zipped && this.onSwingUp) {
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
      const btnTP = document.createElement('button');
      btnTP.id = 'btn-targeted-pounce';
      btnTP.type = 'button';
      btnTP.className = 'action-btn action-btn--secondary action-btn--targeted-pounce';
      btnTP.innerHTML = '<span class="action-btn__label">POUNCE</span>';
      btnTP.addEventListener('contextmenu', suppressContext);
      btnTP.addEventListener('touchstart', suppressTouchDefault, { passive: false });
      btnTP.addEventListener('touchmove', suppressTouchDefault, { passive: false });
      btnTP.addEventListener('pointerdown', (ev) => {
        if (!this.enabled || this._isPointerClaimed(ev.pointerId) || this._tpPointerId !== null) return;
        ev.preventDefault();
        ev.stopPropagation();
        this._tpPointerId = ev.pointerId;
        this._tpLastX = ev.clientX;
        this._tpLastY = ev.clientY;
        try {
          btnTP.setPointerCapture(ev.pointerId);
        } catch {}
        btnTP.classList.add('is-active');
        if (this.onTargetedPounceDown) this.onTargetedPounceDown();
      });
      const tpMove = (ev) => {
        if (!this.enabled || ev.pointerId !== this._tpPointerId) return;
        const dx = ev.clientX - this._tpLastX;
        const dy = ev.clientY - this._tpLastY;
        this._tpLastX = ev.clientX;
        this._tpLastY = ev.clientY;
        if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
          this.isOrbiting = true;
          this.onOrbitDelta(-dx * 0.0068, dy * 0.0056);
        }
      };
      const tpEnd = (ev) => {
        if (ev.pointerId !== this._tpPointerId) return;
        this._tpPointerId = null;
        if (this._orbitPointerId === null && this._swingPointerId === null) {
          this.isOrbiting = false;
        }
        btnTP.classList.remove('is-active');
        if (this.enabled) {
          if (ev.type === 'pointercancel' || ev.type === 'lostpointercapture') {
            if (this.onTargetedPounceCancel) this.onTargetedPounceCancel();
          } else if (this.onTargetedPounceUp) {
            this.onTargetedPounceUp();
          }
        }
      };
      window.addEventListener('pointermove', tpMove);
      window.addEventListener('pointerup', tpEnd);
      window.addEventListener('pointercancel', tpEnd);
      btnTP.addEventListener('lostpointercapture', tpEnd);
      cluster.appendChild(btnTP);
      this.btnTargetedPounce = btnTP;
    }
    // Desktop M&K: Right-Click or KeyC hold for Targeted Pounce
    this.canvas.addEventListener('pointerdown', (ev) => {
      if (this.enabled && ev.pointerType === 'mouse' && ev.button === 2 && !this._tpRightMouseHeld) {
        this._tpRightMouseHeld = true;
        if (this.onTargetedPounceDown) this.onTargetedPounceDown();
      }
    });
    window.addEventListener('pointerup', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button === 2 && this._tpRightMouseHeld) {
        this._tpRightMouseHeld = false;
        if (this.enabled && this.onTargetedPounceUp) this.onTargetedPounceUp();
      }
    });
    window.addEventListener('keydown', (ev) => {
      if (this.enabled && ev.code === 'KeyC' && !ev.repeat && !this._tpKeyHeld) {
        this._tpKeyHeld = true;
        if (this.onTargetedPounceDown) this.onTargetedPounceDown();
      }
    });
    window.addEventListener('keyup', (ev) => {
      if (ev.code === 'KeyC' && this._tpKeyHeld) {
        this._tpKeyHeld = false;
        if (this.enabled && this.onTargetedPounceUp) this.onTargetedPounceUp();
      }
    });
    if (this.btnSense) {
      const handleSense = () => {
        if (this.enabled && this.onSenseTap) {
          this.onSenseTap();
        }
      };
      this.btnSense.addEventListener('pointerdown', (c) => {
        if (c.pointerType === 'mouse' && c.button !== 0) return;
        c.preventDefault();
        c.stopPropagation();
        handleSense();
      });
      this.btnSense.addEventListener('click', (c) => {
        c.stopPropagation();
        if (c.detail !== 0) return;
        handleSense();
      });
    }
    if (this.btnMute) {
      const handleMute = () => {
        if (this.onToggleMute) {
          const l = this.onToggleMute();
          this.setMutedState(l);
        }
      };
      this.btnMute.addEventListener('pointerdown', (c) => {
        if (c.pointerType === 'mouse' && c.button !== 0) return;
        c.preventDefault();
        c.stopPropagation();
        handleMute();
      });
      this.btnMute.addEventListener('click', (c) => {
        c.stopPropagation();
        if (c.detail !== 0) return;
        handleMute();
      });
    }
    if (this.btnPause) {
      const handlePause = () => {
        if (this.onPauseTap) {
          this.onPauseTap();
        }
      };
      this.btnPause.addEventListener('pointerdown', (c) => {
        if (c.pointerType === 'mouse' && c.button !== 0) return;
        c.preventDefault();
        c.stopPropagation();
        handlePause();
      });
      this.btnPause.addEventListener('click', (c) => {
        c.stopPropagation();
        if (c.detail !== 0) return;
        handlePause();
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
    if (r / a <= 0.08) {
      this.stickKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
      this._stickVecX = 0;
      this._stickVecZ = 0;
      this._recomputeCombinedInput();
      return;
    }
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
    const stickMag = Math.hypot(this._stickVecX, this._stickVecZ);
    const stickSprint = stickMag > 0.82;
    if (this.stickBaseEl) {
      this.stickBaseEl.classList.toggle('is-sprinting', stickSprint);
    }
    this.input.sprint =
      stickSprint || this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');
  }
  update({
    elevation: t,
    elapsedSec: e = 0,
    silkCount: n,
    silkReady: i,
    swingReady: r,
    focusActive: a,
    isSprinting: s = false,
    rollComfort: o = 0,
    clocksRestored = 0,
    totalClocks = 4,
    sparksCollected = 0,
    totalSparks = 24,
  }) {
    const pct = totalClocks > 0 ? Math.round((clocksRestored / totalClocks) * 100) : 0;
    const h = `${clocksRestored}/${totalClocks} · ✦ ${sparksCollected}/${totalSparks}`;
    if (this.elevValueEl && this.elevFillEl && h !== this._lastElevText) {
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
    this.btnSilk.classList.toggle('is-ready', i);
    this.btnSwing.classList.toggle('is-ready', r);
    this.focusVignetteEl.classList.toggle('is-active', a);
    if (this.sprintPillEl) {
      this.sprintPillEl.classList.toggle('is-active', !!s);
    }
    this.setRollComfort(o);
    for (let d = 0; d < this.silkDots.length; d++) {
      this.silkDots[d].classList.toggle('is-filled', d < n);
    }
  }
  _renderProgressPill(animate = false) {
    if (!this._collectiblePillEl) return;
    const icon = this._objectiveIcon || '⚖';
    const weightsPart =
      this._scaleRequired > 0 ? `${icon} ${this._scaleSeated}/${this._scaleRequired}  ·  ` : '';
    this._collectiblePillEl.textContent = `${weightsPart}✦ ${this._spoolsCollected} / ${this._spoolsTotal}`;
    if (animate) {
      this._collectiblePillEl.style.transform = 'translateX(-50%) scale(1.18)';
      if (this._collectiblePopTimer) clearTimeout(this._collectiblePopTimer);
      this._collectiblePopTimer = setTimeout(() => {
        if (this._collectiblePillEl) {
          this._collectiblePillEl.style.transform = 'translateX(-50%) scale(1)';
        }
        this._collectiblePopTimer = null;
      }, 200);
    }
  }
  setObjectiveIcon(icon = '⚖') {
    this._objectiveIcon = icon || '⚖';
    this._renderProgressPill(false);
  }
  setScaleProgress(seated, required, animate = false) {
    this._scaleSeated = Math.max(0, Math.floor(seated || 0));
    this._scaleRequired = Math.max(0, Math.floor(required || 0));
    this._renderProgressPill(animate);
  }
  setCollectibleCount(collected, total, animate = false) {
    this._spoolsCollected = Math.max(0, Math.floor(collected || 0));
    this._spoolsTotal = Math.max(0, Math.floor(total || 0));
    if (this._scaleRequired === undefined) {
      this._scaleSeated = 0;
      this._scaleRequired = 0;
    }
    this._renderProgressPill(animate);
  }
  setFocusActive(active) {
    if (this._focusOverlayEl) {
      this._focusOverlayEl.style.opacity = active ? '0.45' : '0';
    }
    if (this.btnFocus) {
      this.btnFocus.style.borderColor = active ? '#38e8ff' : 'rgba(92,232,255,0.42)';
      this.btnFocus.style.background = active ? 'rgba(18,52,72,0.88)' : 'rgba(12,16,24,0.72)';
      this.btnFocus.style.boxShadow = active ? '0 0 12px rgba(56,232,255,0.65)' : 'none';
      this.btnFocus.style.color = active ? '#ffffff' : '#cfefff';
    }
  }
  _ensureMemoryCard() {
    if (this._memoryLineEl) return this._memoryLineEl;
    const el = document.createElement('aside');
    el.id = 'hud-memory-line';
    el.className = 'memory-quote-card';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');

    const kicker = document.createElement('div');
    kicker.className = 'memory-quote-card__kicker';
    const label = document.createElement('span');
    label.className = 'memory-quote-card__label';
    const hint = document.createElement('span');
    hint.className = 'memory-quote-card__hint';
    hint.textContent = '[M] REPLAY';
    kicker.appendChild(label);
    kicker.appendChild(hint);

    const textEl = document.createElement('p');
    textEl.className = 'memory-quote-card__text';

    const progress = document.createElement('div');
    progress.className = 'memory-quote-card__progress';
    const bar = document.createElement('span');
    bar.className = 'memory-quote-card__bar';
    progress.appendChild(bar);

    el.appendChild(kicker);
    el.appendChild(textEl);
    el.appendChild(progress);
    document.body.appendChild(el);

    this._memoryLineEl = el;
    this._memoryLabelEl = label;
    this._memoryTextEl = textEl;
    this._memoryBarEl = bar;
    this._memoryQueue = [];
    this._memoryActive = false;
    this._memoryDelayTimer = null;
    this._memoryHoldTimer = null;
    this._memoryFadeTimer = null;
    return el;
  }
  _clearMemoryTimers() {
    if (this._memoryDelayTimer) {
      clearTimeout(this._memoryDelayTimer);
      this._memoryDelayTimer = null;
    }
    if (this._memoryHoldTimer) {
      clearTimeout(this._memoryHoldTimer);
      this._memoryHoldTimer = null;
    }
    if (this._memoryFadeTimer) {
      clearTimeout(this._memoryFadeTimer);
      this._memoryFadeTimer = null;
    }
  }
  _normalizeMemoryEntry(entry) {
    if (typeof entry === 'string') {
      return { text: entry.trim(), unlockedCount: null, totalMemories: null, title: '' };
    }
    if (entry && typeof entry === 'object') {
      return {
        text: typeof entry.text === 'string' ? entry.text.trim() : typeof entry.line === 'string' ? entry.line.trim() : '',
        unlockedCount: entry.unlockedCount,
        totalMemories: entry.totalMemories,
        title: typeof entry.title === 'string' ? entry.title : '',
      };
    }
    return { text: '', unlockedCount: null, totalMemories: null, title: '' };
  }
  _presentMemoryEntry(item) {
    const el = this._ensureMemoryCard();
    const { entry, onShow } = item;
    const holdMs = computeMemoryQuoteDurationMs(entry.text);

    this._memoryActive = true;
    this._memoryLabelEl.textContent = formatMemoryLabel(entry);
    this._memoryTextEl.textContent = entry.text;

    // Reset card & reading bar before forcing reflow so sequential arrivals animate cleanly
    el.classList.remove('is-fading', 'is-visible');
    this._memoryBarEl.style.transition = 'none';
    this._memoryBarEl.style.transform = 'scaleX(1)';
    void el.offsetWidth;

    document.body.classList.add('has-memory-card');
    el.classList.add('is-visible');
    if (typeof onShow === 'function') {
      onShow(entry);
    }

    // Drain progress bar smoothly across the reading duration
    requestAnimationFrame(() => {
      if (!this._memoryActive || !this._memoryBarEl) return;
      this._memoryBarEl.style.transition = `transform ${holdMs}ms linear`;
      this._memoryBarEl.style.transform = 'scaleX(0)';
    });

    this._memoryHoldTimer = setTimeout(() => {
      this._memoryHoldTimer = null;
      if (!this._memoryLineEl) return;
      this._memoryLineEl.classList.remove('is-visible');
      this._memoryLineEl.classList.add('is-fading');
      this._memoryFadeTimer = setTimeout(() => {
        this._memoryFadeTimer = null;
        this._memoryActive = false;
        document.body.classList.remove('has-memory-card');
        if (this._memoryLineEl) {
          this._memoryLineEl.classList.remove('is-fading');
        }
        this._drainNextMemory(MEMORY_QUOTE_GAP_MS);
      }, MEMORY_QUOTE_FADE_MS);
    }, holdMs);
  }
  _drainNextMemory(delayMs = 0) {
    if (!this._memoryQueue || this._memoryQueue.length === 0) return;
    if (this._memoryActive || this._memoryDelayTimer) return;
    const next = this._memoryQueue.shift();
    const waitMs = Math.max(0, Number(delayMs) || 0);
    if (waitMs > 0) {
      this._memoryDelayTimer = setTimeout(() => {
        this._memoryDelayTimer = null;
        this._presentMemoryEntry(next);
      }, waitMs);
    } else {
      this._presentMemoryEntry(next);
    }
  }
  showMemoryLine(entry, { delayMs = 0, onShow = null } = {}) {
    const normalized = this._normalizeMemoryEntry(entry);
    if (!normalized.text) return;
    this._ensureMemoryCard();
    this._memoryQueue.push({ entry: normalized, onShow });
    if (!this._memoryActive && !this._memoryDelayTimer) {
      this._drainNextMemory(delayMs);
    }
  }
  replayMemoryLine(entry, { onShow = null } = {}) {
    const normalized = this._normalizeMemoryEntry(entry);
    if (!normalized.text) return;
    this.hideMemoryLine();
    this._ensureMemoryCard();
    this._presentMemoryEntry({ entry: normalized, onShow });
  }
  hideMemoryLine() {
    this._clearMemoryTimers();
    if (this._memoryQueue) {
      this._memoryQueue.length = 0;
    }
    this._memoryActive = false;
    document.body.classList.remove('has-memory-card');
    if (this._memoryLineEl) {
      this._memoryLineEl.classList.remove('is-visible', 'is-fading');
    }
  }
}
