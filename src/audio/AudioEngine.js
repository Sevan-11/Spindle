export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.isMuted = false;
    this.isPaused = false;
    this.masterVolume = 0.78;
    this.ambienceVolume = 0.75;
    this._setupDone = false;
    this._unlockListenersAttached = false;
    this._onMuteSync = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.ambienceFilter = null;
    this.reverbSend = null;
    this.reverbGain = null;
    this.humOscA = null;
    this.humOscB = null;
    this.windGain = null;
    this.pendulumGain = null;
    this.pendulumFilter = null;
    this.noiseBuffer = null;
    this.whiteNoiseBuffer = null;
    this._tickAccum = 0.35;
    this._isTick = true;
    this._focusBlend = 0;
    this._lastSlipTime = 0;
    this._lastStepTime = 0;
    this._onVisibilityChange = () => {
      if (this.ctx) {
        if (document.hidden) {
          if (this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
          }
        } else if (this.unlocked && !this.isMuted && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    this._onGestureUnlock = (t) => {
      if (!(
        t &&
        t.target &&
        typeof t.target.closest == 'function' &&
        t.target.closest('#btn-mute')
      )) {
        this.unlock();
      }
    };
    this._attachUnlockListeners();
  }
  get muted() {
    return this.isMuted;
  }
  set muted(t) {
    this.isMuted = !!t;
  }
  _attachUnlockListeners() {
    if (this._unlockListenersAttached) {
      return;
    }
    this._unlockListenersAttached = true;
    const t = {
      capture: true,
      passive: true,
    };
    document.addEventListener('pointerdown', this._onGestureUnlock, t);
    document.addEventListener('touchend', this._onGestureUnlock, t);
    document.addEventListener('click', this._onGestureUnlock, t);
    document.addEventListener('keydown', this._onGestureUnlock, t);
  }
  _removeUnlockListeners() {
    if (!this._unlockListenersAttached) {
      return;
    }
    this._unlockListenersAttached = false;
    const t = {
      capture: true,
    };
    document.removeEventListener('pointerdown', this._onGestureUnlock, t);
    document.removeEventListener('touchend', this._onGestureUnlock, t);
    document.removeEventListener('click', this._onGestureUnlock, t);
    document.removeEventListener('keydown', this._onGestureUnlock, t);
  }
  _checkRunningAndCleanup() {
    if (this.ctx && this.ctx.state === 'running') {
      this.unlocked = true;
      this._removeUnlockListeners();
    }
  }
  unlock() {
    const t = window.AudioContext || window.webkitAudioContext;
    if (!t) {
      return false;
    }
    const e = !this.ctx;
    if (!this.ctx) {
      this.ctx = new t();
      this.ctx.addEventListener('statechange', () => this._checkRunningAndCleanup());
    }
    if (!this._setupDone) {
      this._buildAudioGraph();
      this._setupDone = true;
    }
    if (this.ctx.state === 'suspended' && !this.isMuted) {
      const n = this.ctx.resume();
      if (n && typeof n.then == 'function') {
        n.then(() => this._checkRunningAndCleanup()).catch(() => {});
      }
    }
    if (e && this.masterGain && !this.isMuted) {
      const n = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(n);
      this.masterGain.gain.setValueAtTime(1e-4, n);
      this.masterGain.gain.linearRampToValueAtTime(this.masterVolume, n + 0.12);
    }
    this.unlocked = true;
    this._checkRunningAndCleanup();
    return true;
  }
  toggleMute() {
    this.isMuted = !this.isMuted;
    if (!this.isMuted && !this.ctx) {
      this.unlock();
    } else if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.masterVolume, t, 0.025);
      if (!this.isMuted && this.ctx.state === 'suspended' && !document.hidden) {
        const e = this.ctx.resume();
        if (e && typeof e.then == 'function') {
          e.then(() => this._checkRunningAndCleanup()).catch(() => {});
        }
      }
    }
    if (this._onMuteSync) {
      this._onMuteSync(this.isMuted);
    }
    return this.isMuted;
  }
  setMuted(t) {
    if (this.isMuted !== !!t) {
      this.toggleMute();
    }
  }
  setMasterVolume(t) {
    this.masterVolume = Math.max(0, Math.min(1, Number(t) || 0));
    if (this.ctx && this.masterGain && !this.isMuted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.025);
    }
  }
  setAmbienceVolume(t) {
    this.ambienceVolume = Math.max(0, Math.min(1, Number(t) || 0));
    if (this.ctx && this.ambienceGain) {
      const e = this.isPaused ? 0.42 : 1;
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume * e, this.ctx.currentTime, 0.04);
    }
  }
  setPaused(t) {
    this.isPaused = !!t;
    if (!this.ctx) {
      return;
    }
    const e = this.ctx.currentTime;
    if (this.ambienceGain) {
      const n = this.isPaused ? 0.42 : 1;
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume * n, e, 0.07);
    }
    if (this.ambienceFilter) {
      this.ambienceFilter.frequency.setTargetAtTime(this.isPaused ? 420 : 2500, e, 0.08);
    }
    if (this.pendulumGain && this.isPaused) {
      this.pendulumGain.gain.setTargetAtTime(0, e, 0.05);
    }
  }
  _buildAudioGraph() {
    const t = this.ctx;
    const e = t.currentTime;
    this.masterGain = t.createGain();
    this.masterGain.gain.setValueAtTime(1e-4, e);
    this.masterGain.connect(t.destination);
    this.sfxGain = t.createGain();
    this.sfxGain.gain.setValueAtTime(0.95, e);
    this.sfxGain.connect(this.masterGain);
    this.ambienceFilter = t.createBiquadFilter();
    this.ambienceFilter.type = 'lowpass';
    this.ambienceFilter.frequency.setValueAtTime(this.isPaused ? 420 : 2500, e);
    this.ambienceFilter.Q.setValueAtTime(0.8, e);
    this.ambienceGain = t.createGain();
    this.ambienceGain.gain.setValueAtTime(this.ambienceVolume * (this.isPaused ? 0.42 : 1), e);
    this.ambienceFilter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.masterGain);
    this.reverbSend = t.createGain();
    this.reverbSend.gain.setValueAtTime(1, e);
    this.reverbGain = t.createGain();
    this.reverbGain.gain.setValueAtTime(0.32, e);
    const n = t.createConvolver();
    n.buffer = this._createTowerReverbIR(t, 1.15);
    this.reverbSend.connect(n);
    n.connect(this.reverbGain);
    this.reverbGain.connect(this.ambienceFilter);
    this.noiseBuffer = this._createNoiseBuffer(t, 2);
    this.whiteNoiseBuffer = this._createWhiteNoiseBuffer(t, 2);
    const i = t.createBiquadFilter();
    i.type = 'lowpass';
    i.frequency.setValueAtTime(155, e);
    const r = t.createGain();
    r.gain.setValueAtTime(0.028, e);
    i.connect(r);
    r.connect(this.ambienceFilter);
    this.humOscA = t.createOscillator();
    this.humOscA.type = 'triangle';
    this.humOscA.frequency.setValueAtTime(55, e);
    this.humOscA.connect(i);
    this.humOscA.start(e);
    this.humOscB = t.createOscillator();
    this.humOscB.type = 'sine';
    this.humOscB.frequency.setValueAtTime(82.4, e);
    this.humOscB.connect(i);
    this.humOscB.start(e);
    const a = t.createBufferSource();
    a.buffer = this.noiseBuffer;
    a.loop = true;
    const o = t.createBiquadFilter();
    o.type = 'bandpass';
    o.frequency.setValueAtTime(260, e);
    o.Q.setValueAtTime(2.6, e);
    this.windGain = t.createGain();
    this.windGain.gain.setValueAtTime(0.026, e);
    a.connect(o);
    o.connect(this.windGain);
    this.windGain.connect(this.ambienceFilter);
    a.start(e);
    const c = t.createBufferSource();
    c.buffer = this.noiseBuffer;
    c.loop = true;
    this.pendulumFilter = t.createBiquadFilter();
    this.pendulumFilter.type = 'bandpass';
    this.pendulumFilter.frequency.setValueAtTime(190, e);
    this.pendulumFilter.Q.setValueAtTime(1.6, e);
    this.pendulumGain = t.createGain();
    this.pendulumGain.gain.setValueAtTime(0, e);
    c.connect(this.pendulumFilter);
    this.pendulumFilter.connect(this.pendulumGain);
    this.pendulumGain.connect(this.sfxGain);
    c.start(e);
  }
  _createNoiseBuffer(t, e) {
    const n = Math.floor(t.sampleRate * e);
    const i = t.createBuffer(1, n, t.sampleRate);
    const r = i.getChannelData(0);
    let a = 0;
    let o = 0;
    let c = 0;
    for (let l = 0; l < n; l++) {
      const h = Math.random() * 2 - 1;
      a = 0.997 * a + h * 0.029;
      o = 0.985 * o + h * 0.032;
      c = 0.95 * c + h * 0.048;
      r[l] = Math.max(-1, Math.min(1, (a + o + c + h * 0.18) * 1.6));
    }
    return i;
  }
  _createWhiteNoiseBuffer(t, e) {
    const n = Math.floor(t.sampleRate * e);
    const i = t.createBuffer(1, n, t.sampleRate);
    const r = i.getChannelData(0);
    for (let a = 0; a < n; a++) {
      r[a] = Math.random() * 2 - 1;
    }
    return i;
  }
  _createTowerReverbIR(t, e) {
    const n = Math.floor(t.sampleRate * e);
    const i = t.createBuffer(2, n, t.sampleRate);
    for (let r = 0; r < 2; r++) {
      const a = i.getChannelData(r);
      let o = 0;
      for (let c = 0; c < n; c++) {
        const l = c / n;
        const h = Math.pow(1 - l, 2.7);
        const u = (Math.random() * 2 - 1) * h;
        o = o * 0.72 + u * 0.28;
        a[c] = o * 0.65;
      }
    }
    return i;
  }
  _canPlay() {
    return !!(this.ctx && this.unlocked && !this.isMuted && this.ctx.state === 'running');
  }
  update(
    t,
    { timeScale: e = 1, focusActive: n = false, pendulumDist: i = 99, pendulumSpeed: r = 0 },
  ) {
    if (!this._canPlay() || this.isPaused) {
      return;
    }
    const o = this.ctx.currentTime;
    const c = n ? 1 : 0;
    this._focusBlend += (c - this._focusBlend) * Math.min(1, t * 9);
    const l = 2500 * (1 - this._focusBlend) + 320 * this._focusBlend;
    this.ambienceFilter.frequency.setTargetAtTime(l, o, 0.045);
    const h = 1 - 0.36 * this._focusBlend;
    this.humOscA.frequency.setTargetAtTime(55 * h, o, 0.05);
    this.humOscB.frequency.setTargetAtTime(82.4 * h, o, 0.05);
    const u = Math.max(0.25, e);
    this._tickAccum += t * u;
    if (this._tickAccum >= 1) {
      this._tickAccum -= 1;
      this._playEscapementBeat(this._isTick, h);
      this._isTick = !this._isTick;
    }
    const d = Math.max(0, 1 - i / 19.5);
    const f = Math.min(1, r / 9.5);
    const g = d * d * f * 0.34;
    const v = (135 + f * 195) * h;
    this.pendulumGain.gain.setTargetAtTime(g, o, 0.055);
    this.pendulumFilter.frequency.setTargetAtTime(v, o, 0.06);
  }
  _playEscapementBeat(t, e = 1) {
    const n = this.ctx;
    const i = n.currentTime;
    const r = n.createOscillator();
    const a = n.createGain();
    r.type = 'triangle';
    const o = (t ? 168 : 132) * e;
    r.frequency.setValueAtTime(o * 1.18, i);
    r.frequency.exponentialRampToValueAtTime(Math.max(40, o * 0.58), i + 0.085);
    a.gain.setValueAtTime(1e-4, i);
    a.gain.linearRampToValueAtTime(0.125, i + 0.004);
    a.gain.exponentialRampToValueAtTime(1e-4, i + 0.14);
    r.connect(a);
    a.connect(this.ambienceFilter);
    a.connect(this.reverbSend);
    r.start(i);
    r.stop(i + 0.16);
    const c = n.createBufferSource();
    c.buffer = this.noiseBuffer;
    const l = n.createBiquadFilter();
    l.type = 'bandpass';
    l.frequency.setValueAtTime((t ? 1280 : 940) * e, i);
    l.Q.setValueAtTime(4.2, i);
    const h = n.createGain();
    h.gain.setValueAtTime(1e-4, i);
    h.gain.linearRampToValueAtTime(0.09, i + 0.002);
    h.gain.exponentialRampToValueAtTime(1e-4, i + 0.042);
    c.connect(l);
    l.connect(h);
    h.connect(this.ambienceFilter);
    h.connect(this.reverbSend);
    c.start(i, Math.random() * 1.4, 0.055);
  }
  playScuttleStep(t = 'timber') {
    if (!this._canPlay()) {
      return;
    }
    const e = this.ctx;
    const n = e.currentTime;
    if (n - this._lastStepTime < 0.048) {
      return;
    }
    const i = Math.random() * 0.018;
    const r = n + i;
    this._lastStepTime = n;
    const a = 0.82 + Math.random() * 0.36;
    const o = 0.75 + Math.random() * 0.5;
    const c = Math.random() * 1.65;
    if (t === 'silk') {
      const g = 0.012 + Math.random() * 0.007;
      const v = e.createBufferSource();
      v.buffer = this.whiteNoiseBuffer;
      const m = e.createBiquadFilter();
      m.type = 'bandpass';
      m.frequency.setValueAtTime(5500 * a, r);
      m.Q.setValueAtTime(2.2, r);
      const p = e.createGain();
      p.gain.setValueAtTime(1e-4, r);
      p.gain.linearRampToValueAtTime(0.016 * o, r + 0.0025);
      p.gain.exponentialRampToValueAtTime(1e-4, r + g);
      v.connect(m);
      m.connect(p);
      p.connect(this.sfxGain);
      v.start(r, c, g + 0.01);
      return;
    }
    if (t === 'brass') {
      const g = 0.011 + Math.random() * 0.007;
      const v = e.createBufferSource();
      v.buffer = this.whiteNoiseBuffer;
      const m = e.createBiquadFilter();
      m.type = 'highpass';
      m.frequency.setValueAtTime(3650 * a, r);
      m.Q.setValueAtTime(1.1, r);
      const p = e.createGain();
      p.gain.setValueAtTime(1e-4, r);
      p.gain.linearRampToValueAtTime(0.044 * o, r + 0.0015);
      p.gain.exponentialRampToValueAtTime(1e-4, r + g);
      v.connect(m);
      m.connect(p);
      p.connect(this.sfxGain);
      v.start(r, c, g + 0.008);
      const S = e.createOscillator();
      S.type = 'sine';
      S.frequency.setValueAtTime(3300 + Math.random() * 1100, r);
      const y = e.createGain();
      y.gain.setValueAtTime(1e-4, r);
      y.gain.linearRampToValueAtTime(0.0085 * o, r + 0.0015);
      y.gain.exponentialRampToValueAtTime(1e-4, r + 0.02);
      S.connect(y);
      y.connect(this.sfxGain);
      S.start(r);
      S.stop(r + 0.024);
      return;
    }
    const l = 0.013 + Math.random() * 0.009;
    const h = e.createBufferSource();
    h.buffer = this.whiteNoiseBuffer;
    const u = e.createBiquadFilter();
    u.type = 'bandpass';
    const d = t === 'stone' ? 820 : 640;
    u.frequency.setValueAtTime(d * a, r);
    u.Q.setValueAtTime(2.5, r);
    const f = e.createGain();
    f.gain.setValueAtTime(1e-4, r);
    f.gain.linearRampToValueAtTime(0.048 * o, r + 0.0018);
    f.gain.exponentialRampToValueAtTime(1e-4, r + l);
    h.connect(u);
    u.connect(f);
    f.connect(this.sfxGain);
    h.start(r, c, l + 0.01);
  }
  playSilkWeave() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = Math.random() * 1.4;
    const i = Math.random() * 1.4;
    const r = t.createBufferSource();
    r.buffer = this.whiteNoiseBuffer;
    const a = t.createBiquadFilter();
    a.type = 'bandpass';
    a.frequency.setValueAtTime(2200, e);
    a.frequency.exponentialRampToValueAtTime(6500, e + 0.068);
    a.Q.setValueAtTime(2.4, e);
    const o = t.createGain();
    o.gain.setValueAtTime(1e-4, e);
    o.gain.linearRampToValueAtTime(0.17, e + 0.004);
    o.gain.exponentialRampToValueAtTime(1e-4, e + 0.076);
    r.connect(a);
    a.connect(o);
    o.connect(this.sfxGain);
    r.start(e, n, 0.09);
    const c = t.createBufferSource();
    c.buffer = this.whiteNoiseBuffer;
    const l = t.createBiquadFilter();
    l.type = 'bandpass';
    l.frequency.setValueAtTime(980 + Math.random() * 380, e);
    l.Q.setValueAtTime(12, e);
    const h = t.createGain();
    h.gain.setValueAtTime(1e-4, e);
    h.gain.linearRampToValueAtTime(0.24, e + 0.002);
    h.gain.exponentialRampToValueAtTime(1e-4, e + 0.036);
    c.connect(l);
    l.connect(h);
    h.connect(this.sfxGain);
    c.start(e, i, 0.045);
  }
  playSwingLaunch() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = Math.random() * 1.4;
    const i = Math.random() * 1.4;
    const r = t.createBufferSource();
    r.buffer = this.whiteNoiseBuffer;
    const a = t.createBiquadFilter();
    a.type = 'highpass';
    a.frequency.setValueAtTime(1400, e);
    const o = t.createBiquadFilter();
    o.type = 'bandpass';
    o.frequency.setValueAtTime(1800, e);
    o.frequency.exponentialRampToValueAtTime(5500, e + 0.07);
    o.Q.setValueAtTime(2, e);
    const c = t.createGain();
    c.gain.setValueAtTime(1e-4, e);
    c.gain.linearRampToValueAtTime(0.2, e + 0.005);
    c.gain.exponentialRampToValueAtTime(1e-4, e + 0.078);
    r.connect(a);
    a.connect(o);
    o.connect(c);
    c.connect(this.sfxGain);
    r.start(e, n, 0.09);
    const l = e + 0.048;
    const h = t.createBufferSource();
    h.buffer = this.whiteNoiseBuffer;
    const u = t.createBiquadFilter();
    u.type = 'bandpass';
    u.frequency.setValueAtTime(3250, l);
    u.Q.setValueAtTime(9.5, l);
    const d = t.createGain();
    d.gain.setValueAtTime(1e-4, l);
    d.gain.linearRampToValueAtTime(0.22, l + 0.002);
    d.gain.exponentialRampToValueAtTime(1e-4, l + 0.03);
    h.connect(u);
    u.connect(d);
    d.connect(this.sfxGain);
    h.start(l, i, 0.038);
  }
  playPounceLaunch() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = t.createOscillator();
    n.type = 'sine';
    n.frequency.setValueAtTime(145, e);
    n.frequency.exponentialRampToValueAtTime(310, e + 0.085);
    const i = t.createGain();
    i.gain.setValueAtTime(1e-4, e);
    i.gain.linearRampToValueAtTime(0.14, e + 0.008);
    i.gain.exponentialRampToValueAtTime(1e-4, e + 0.12);
    n.connect(i);
    i.connect(this.sfxGain);
    n.start(e);
    n.stop(e + 0.14);
    const r = t.createBufferSource();
    r.buffer = this.noiseBuffer;
    const a = t.createBiquadFilter();
    a.type = 'bandpass';
    a.frequency.setValueAtTime(520, e);
    a.frequency.exponentialRampToValueAtTime(1650, e + 0.14);
    a.Q.setValueAtTime(1.4, e);
    const o = t.createGain();
    o.gain.setValueAtTime(1e-4, e);
    o.gain.linearRampToValueAtTime(0.13, e + 0.015);
    o.gain.exponentialRampToValueAtTime(1e-4, e + 0.17);
    r.connect(a);
    a.connect(o);
    o.connect(this.sfxGain);
    r.start(e, Math.random() * 1.2, 0.2);
  }
  playLand(t = 'timber', e = 0.6) {
    if (!this._canPlay()) {
      return;
    }
    const n = this.ctx;
    const i = n.currentTime;
    const r = Math.max(0.25, Math.min(1, e));
    const a = n.createOscillator();
    a.type = t === 'brass' ? 'triangle' : 'sine';
    const o = t === 'brass' ? 320 : t === 'silk' ? 420 : 145;
    const c = t === 'brass' ? 165 : t === 'silk' ? 280 : 62;
    a.frequency.setValueAtTime(o, i);
    a.frequency.exponentialRampToValueAtTime(c, i + 0.08);
    const l = n.createGain();
    l.gain.setValueAtTime(1e-4, i);
    l.gain.linearRampToValueAtTime(0.16 * r, i + 0.004);
    l.gain.exponentialRampToValueAtTime(1e-4, i + 0.11);
    a.connect(l);
    l.connect(this.sfxGain);
    a.start(i);
    a.stop(i + 0.12);
    if (t === 'brass') {
      const h = n.createOscillator();
      h.type = 'sine';
      h.frequency.setValueAtTime(1480, i);
      const u = n.createGain();
      u.gain.setValueAtTime(1e-4, i);
      u.gain.linearRampToValueAtTime(0.045 * r, i + 0.003);
      u.gain.exponentialRampToValueAtTime(1e-4, i + 0.14);
      h.connect(u);
      u.connect(this.sfxGain);
      u.connect(this.reverbSend);
      h.start(i);
      h.stop(i + 0.16);
    }
  }
  playNonStickSlip() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    if (e - this._lastSlipTime < 0.22) {
      return;
    }
    this._lastSlipTime = e;
    for (const a of [2360, 3680]) {
      const o = t.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(a, e);
      o.frequency.exponentialRampToValueAtTime(a * 0.86, e + 0.09);
      const c = t.createGain();
      c.gain.setValueAtTime(1e-4, e);
      c.gain.linearRampToValueAtTime(0.09, e + 0.002);
      c.gain.exponentialRampToValueAtTime(1e-4, e + 0.11);
      o.connect(c);
      c.connect(this.sfxGain);
      c.connect(this.reverbSend);
      o.start(e);
      o.stop(e + 0.13);
    }
    const n = t.createBufferSource();
    n.buffer = this.noiseBuffer;
    const i = t.createBiquadFilter();
    i.type = 'bandpass';
    i.frequency.setValueAtTime(3200, e);
    i.frequency.exponentialRampToValueAtTime(1050, e + 0.18);
    i.Q.setValueAtTime(6, e);
    const r = t.createGain();
    r.gain.setValueAtTime(1e-4, e);
    r.gain.linearRampToValueAtTime(0.11, e + 0.008);
    r.gain.exponentialRampToValueAtTime(1e-4, e + 0.2);
    n.connect(i);
    i.connect(r);
    r.connect(this.sfxGain);
    n.start(e, Math.random() * 1.2, 0.22);
  }
  playPendulumImpact() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = t.createOscillator();
    n.type = 'triangle';
    n.frequency.setValueAtTime(128, e);
    n.frequency.exponentialRampToValueAtTime(42, e + 0.28);
    const i = t.createGain();
    i.gain.setValueAtTime(1e-4, e);
    i.gain.linearRampToValueAtTime(0.32, e + 0.006);
    i.gain.exponentialRampToValueAtTime(1e-4, e + 0.34);
    n.connect(i);
    i.connect(this.sfxGain);
    i.connect(this.reverbSend);
    n.start(e);
    n.stop(e + 0.36);
    const r = t.createOscillator();
    r.type = 'sine';
    r.frequency.setValueAtTime(312, e);
    const a = t.createGain();
    a.gain.setValueAtTime(1e-4, e);
    a.gain.linearRampToValueAtTime(0.14, e + 0.004);
    a.gain.exponentialRampToValueAtTime(1e-4, e + 0.45);
    r.connect(a);
    a.connect(this.sfxGain);
    a.connect(this.reverbSend);
    r.start(e);
    r.stop(e + 0.48);
  }
  playCheckpointChime() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    [587.33, 880, 1174.66].forEach((i, r) => {
      const a = e + r * 0.055;
      const o = t.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(i, a);
      const c = t.createGain();
      c.gain.setValueAtTime(1e-4, a);
      c.gain.linearRampToValueAtTime(0.095 / (r + 1) + 0.035, a + 0.012);
      c.gain.exponentialRampToValueAtTime(1e-4, a + 0.95);
      o.connect(c);
      c.connect(this.sfxGain);
      c.connect(this.reverbSend);
      o.start(a);
      o.stop(a + 1);
    });
  }
  playSummitBell() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = [
      {
        freq: 110,
        gain: 0.22,
        decay: 3.4,
      },
      {
        freq: 220,
        gain: 0.2,
        decay: 2.9,
      },
      {
        freq: 261.6,
        gain: 0.14,
        decay: 2.3,
      },
      {
        freq: 329.6,
        gain: 0.1,
        decay: 1.9,
      },
      {
        freq: 440,
        gain: 0.13,
        decay: 1.7,
      },
      {
        freq: 659.3,
        gain: 0.06,
        decay: 1.1,
      },
    ];
    for (const o of n) {
      const c = t.createOscillator();
      c.type = 'sine';
      c.frequency.setValueAtTime(o.freq, e);
      c.frequency.exponentialRampToValueAtTime(o.freq * 0.996, e + o.decay);
      const l = t.createGain();
      l.gain.setValueAtTime(1e-4, e);
      l.gain.linearRampToValueAtTime(o.gain, e + 0.01);
      l.gain.exponentialRampToValueAtTime(1e-4, e + o.decay);
      c.connect(l);
      l.connect(this.sfxGain);
      l.connect(this.reverbSend);
      c.start(e);
      c.stop(e + o.decay + 0.05);
    }
    const i = t.createBufferSource();
    i.buffer = this.noiseBuffer;
    const r = t.createBiquadFilter();
    r.type = 'bandpass';
    r.frequency.setValueAtTime(1450, e);
    r.Q.setValueAtTime(3, e);
    const a = t.createGain();
    a.gain.setValueAtTime(1e-4, e);
    a.gain.linearRampToValueAtTime(0.18, e + 0.003);
    a.gain.exponentialRampToValueAtTime(1e-4, e + 0.09);
    i.connect(r);
    r.connect(a);
    a.connect(this.sfxGain);
    a.connect(this.reverbSend);
    i.start(e, Math.random() * 1.1, 0.12);
  }
  playUiTick() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = t.createBufferSource();
    n.buffer = this.whiteNoiseBuffer;
    const i = t.createBiquadFilter();
    i.type = 'bandpass';
    i.frequency.setValueAtTime(2800 + Math.random() * 350, e);
    i.Q.setValueAtTime(7.5, e);
    const r = t.createGain();
    r.gain.setValueAtTime(1e-4, e);
    r.gain.linearRampToValueAtTime(0.085, e + 0.0015);
    r.gain.exponentialRampToValueAtTime(1e-4, e + 0.015);
    n.connect(i);
    i.connect(r);
    r.connect(this.sfxGain);
    n.start(e, Math.random() * 1.5, 0.022);
  }
  playUiLatch() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = t.createBufferSource();
    n.buffer = this.whiteNoiseBuffer;
    const i = t.createBiquadFilter();
    i.type = 'bandpass';
    i.frequency.setValueAtTime(1650, e);
    i.Q.setValueAtTime(9, e);
    const r = t.createGain();
    r.gain.setValueAtTime(1e-4, e);
    r.gain.linearRampToValueAtTime(0.11, e + 0.002);
    r.gain.exponentialRampToValueAtTime(1e-4, e + 0.028);
    n.connect(i);
    i.connect(r);
    r.connect(this.sfxGain);
    n.start(e, Math.random() * 1.5, 0.036);
  }
  playAscendSwell() {
    if (!this._canPlay()) {
      return;
    }
    const t = this.ctx;
    const e = t.currentTime;
    const n = t.createBiquadFilter();
    n.type = 'lowpass';
    n.frequency.setValueAtTime(180, e);
    n.frequency.exponentialRampToValueAtTime(640, e + 0.42);
    n.frequency.exponentialRampToValueAtTime(240, e + 1.05);
    const i = t.createGain();
    i.gain.setValueAtTime(1e-4, e);
    i.gain.linearRampToValueAtTime(0.14, e + 0.34);
    i.gain.exponentialRampToValueAtTime(1e-4, e + 1.08);
    n.connect(i);
    i.connect(this.sfxGain);
    i.connect(this.reverbSend);
    for (const [r, a] of [
      [110, 'triangle'],
      [164.81, 'sine'],
    ]) {
      const o = t.createOscillator();
      o.type = a;
      o.frequency.setValueAtTime(r, e);
      o.connect(n);
      o.start(e);
      o.stop(e + 1.12);
    }
  }

  /** Smoothly retunes background wind/drone texture for each of the 4 campaign zones. */
  setZoneAmbience(zoneId) {
    if (!this.ctx || !this.windGain || !this.humOscA || !this.humOscB) return;
    const t = this.ctx.currentTime;
    const profiles = {
      zone1_workbench: { wind: 0.022, humA: 55, humB: 82.4 },
      zone2_garden: { wind: 0.048, humA: 65.4, humB: 98.0 },
      zone3_windmill: { wind: 0.072, humA: 49.0, humB: 73.4 },
      zone4_clocktower: { wind: 0.038, humA: 43.65, humB: 65.4 },
    };
    const p = profiles[zoneId] || profiles.zone1_workbench;
    this.windGain.gain.setTargetAtTime(p.wind, t, 0.35);
    this.humOscA.frequency.setTargetAtTime(p.humA, t, 0.45);
    this.humOscB.frequency.setTargetAtTime(p.humB, t, 0.45);
  }

  /** Gentle shimmering metallic chime for Garden wind chimes and Clock Tower rings. */
  playWindChime(pitchMult = 1) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1396.91, 1760];
    const base = notes[Math.floor(Math.random() * notes.length)] * pitchMult;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    const over = ctx.createOscillator();
    over.type = 'triangle';
    over.frequency.setValueAtTime(base * 2.756, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1e-4, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(1e-4, now + 1.5);
    osc.connect(gain);
    over.connect(gain);
    gain.connect(this.sfxGain);
    gain.connect(this.reverbSend);
    osc.start(now);
    over.start(now);
    osc.stop(now + 1.55);
    over.stop(now + 1.1);
  }

  /** Triumphant multi-toll Great Bell carillon fanfare for the Zone IV Noon Finale. */
  playNoonFinale() {
    if (!this._canPlay()) return;
    this.playSummitBell();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const fanfare = [
      { time: 0.45, freq: 293.66, dur: 2.2, vol: 0.12 },
      { time: 0.85, freq: 369.99, dur: 2.3, vol: 0.12 },
      { time: 1.25, freq: 440.0, dur: 2.6, vol: 0.14 },
      { time: 1.75, freq: 587.33, dur: 3.4, vol: 0.16 },
      { time: 1.75, freq: 293.66, dur: 3.4, vol: 0.11 },
    ];
    for (const n of fanfare) {
      const start = now + n.time;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1e-4, start);
      gain.gain.linearRampToValueAtTime(n.vol, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(1e-4, start + n.dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      gain.connect(this.reverbSend);
      osc.start(start);
      osc.stop(start + n.dur + 0.06);
    }
  }
}
