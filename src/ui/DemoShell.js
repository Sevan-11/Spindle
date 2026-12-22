import { formatRunTime } from './formatTime.js';
const CAMERA_MODE_CAPTIONS = {
  'surface-aligned': 'Aligns smoothly with ledges, walls, and undersides for full 360° crawling.',
  'world-horizon': 'Keeps the workshop upright while climbing vertical or inverted surfaces.',
};
export class DemoShell {
  constructor({
    settingsStore: t,
    audio: e,
    onAscend: n,
    onPauseChange: i,
    onLastCheckpoint: r,
    onRestartAscent: a,
    onReturnToTitle: o,
    onSettingsChange: c,
  }) {
    this.settingsStore = t;
    this.audio = e;
    this.onAscend = n;
    this.onPauseChange = i;
    this.onLastCheckpoint = r;
    this.onRestartAscent = a;
    this.onReturnToTitle = o;
    this.onSettingsChange = c;
    this.state = 'TITLE';
    this.activeModal = null;
    this._modalReturnState = 'TITLE';
    this._titleFadeTimer = null;
    this._shareResetTimer = null;
    this._lastShareText = "SPINDLE — I escaped The Clockmaker's Workbench in 00:00.0.";
    this._cacheElements();
    this._syncSettingsUI();
    this._bindEvents();
  }
  _cacheElements() {
    this.titleOverlay = document.getElementById('title-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.settingsOverlay = document.getElementById('settings-overlay');
    this.controlsOverlay = document.getElementById('controls-overlay');
    this.victoryOverlay = document.getElementById('victory-overlay');
    this.btnTitleAscend = document.getElementById('btn-title-ascend');
    this.btnTitleControls = document.getElementById('btn-title-controls');
    this.btnTitleSettings = document.getElementById('btn-title-settings');
    this.btnPauseResume = document.getElementById('btn-pause-resume');
    this.btnPauseCheckpoint = document.getElementById('btn-pause-checkpoint');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseSettings = document.getElementById('btn-pause-settings');
    this.btnPauseControls = document.getElementById('btn-pause-controls');
    this.btnPauseTitle = document.getElementById('btn-pause-title');
    this.optCameraSurface = document.getElementById('opt-camera-surface');
    this.optCameraHorizon = document.getElementById('opt-camera-horizon');
    this.cameraBadgeEl = document.getElementById('setting-camera-badge');
    this.cameraCaptionEl = document.getElementById('setting-camera-caption');
    this.sliderMaster = document.getElementById('slider-master-volume');
    this.valMaster = document.getElementById('val-master-volume');
    this.sliderAmbience = document.getElementById('slider-ambience-volume');
    this.valAmbience = document.getElementById('val-ambience-volume');
    this.optGfxHigh = document.getElementById('opt-gfx-high');
    this.optGfxSmooth = document.getElementById('opt-gfx-smooth');
    this.gfxCaptionEl = document.getElementById('setting-gfx-caption');
    this.optTouchStandard = document.getElementById('opt-touch-standard');
    this.optTouchLeft = document.getElementById('opt-touch-left');
    this.btnSettingsBack = document.getElementById('btn-settings-back');
    this.btnControlsBack = document.getElementById('btn-controls-back');
    this.victoryTimeEl = document.getElementById('victory-stat-time');
    this.victorySilkEl = document.getElementById('victory-stat-silk');
    this.victoryFallsEl = document.getElementById('victory-stat-falls');
    this.victoryBadgeBest = document.getElementById('victory-badge-best');
    this.victoryBadgeFlawless = document.getElementById('victory-badge-flawless');
    this.btnVictoryShare = document.getElementById('btn-victory-share');
    this.victoryShareLabel = document.getElementById('victory-share-label');
    this.btnVictoryAgain = document.getElementById('btn-victory-again');
    this.btnVictoryTitle = document.getElementById('btn-victory-title');
  }
  _bindEvents() {
    this.btnTitleAscend.addEventListener('click', () => {
      if (this.state === 'TITLE') {
        this.audio.unlock();
        this.audio.playAscendSwell();
        this.beginEntryGlide();
      }
    });
    this.btnTitleControls.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiTick();
      this.openModal('CONTROLS', 'TITLE');
    });
    this.btnTitleSettings.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiTick();
      this.openModal('SETTINGS', 'TITLE');
    });
    this.btnPauseResume.addEventListener('click', () => {
      this.audio.playUiTick();
      this.resumeFromPause();
    });
    this.btnPauseCheckpoint.addEventListener('click', () => {
      this.audio.playUiLatch();
      this.resumeFromPause();
      if (this.onLastCheckpoint) {
        this.onLastCheckpoint();
      }
    });
    this.btnPauseRestart.addEventListener('click', () => {
      this.audio.playUiLatch();
      this.resumeFromPause();
      if (this.onRestartAscent) {
        this.onRestartAscent();
      }
    });
    this.btnPauseSettings.addEventListener('click', () => {
      this.audio.playUiTick();
      this.openModal('SETTINGS', 'PAUSED');
    });
    this.btnPauseControls.addEventListener('click', () => {
      this.audio.playUiTick();
      this.openModal('CONTROLS', 'PAUSED');
    });
    this.btnPauseTitle.addEventListener('click', () => {
      this.audio.playUiTick();
      this.showTitle();
      if (this.onReturnToTitle) {
        this.onReturnToTitle();
      }
    });
    const t = (i) => {
      this.audio.unlock();
      this.audio.playUiLatch();
      this.settingsStore.set('cameraMode', i);
      this._syncSettingsUI();
      if (this.onSettingsChange) {
        this.onSettingsChange('cameraMode', i);
      }
    };
    this.optCameraSurface.addEventListener('click', () => t('surface-aligned'));
    this.optCameraHorizon.addEventListener('click', () => t('world-horizon'));
    this.sliderMaster.addEventListener('input', () => {
      const i = Number(this.sliderMaster.value);
      const r = Math.max(0, Math.min(1, i / 100));
      this.settingsStore.set('masterVolume', r);
      this._updateSliderVisual(this.sliderMaster, this.valMaster, i);
      if (r > 0 && this.audio.isMuted) {
        this.audio.setMuted(false);
      }
      if (this.onSettingsChange) {
        this.onSettingsChange('masterVolume', r);
      }
    });
    this.sliderAmbience.addEventListener('input', () => {
      const i = Number(this.sliderAmbience.value);
      const r = Math.max(0, Math.min(1, i / 100));
      this.settingsStore.set('ambienceVolume', r);
      this._updateSliderVisual(this.sliderAmbience, this.valAmbience, i);
      if (this.onSettingsChange) {
        this.onSettingsChange('ambienceVolume', r);
      }
    });
    const e = (i) => {
      this.audio.unlock();
      this.audio.playUiLatch();
      this.settingsStore.set('graphicsProfile', i);
      this._syncSettingsUI();
      if (this.onSettingsChange) {
        this.onSettingsChange('graphicsProfile', i);
      }
    };
    this.optGfxHigh.addEventListener('click', () => e('high'));
    this.optGfxSmooth.addEventListener('click', () => e('smooth'));
    const n = (i) => {
      this.audio.unlock();
      this.audio.playUiLatch();
      this.settingsStore.set('touchLayout', i);
      this._syncSettingsUI();
      if (this.onSettingsChange) {
        this.onSettingsChange('touchLayout', i);
      }
    };
    this.optTouchStandard.addEventListener('click', () => n('standard'));
    this.optTouchLeft.addEventListener('click', () => n('left-handed'));
    this.btnSettingsBack.addEventListener('click', () => {
      this.audio.playUiTick();
      this.closeModal();
    });
    this.btnControlsBack.addEventListener('click', () => {
      this.audio.playUiTick();
      this.closeModal();
    });
    this.btnVictoryShare.addEventListener('click', () => {
      this.audio.playUiTick();
      this._shareRun();
    });
    this.btnVictoryAgain.addEventListener('click', () => {
      this.audio.playAscendSwell();
      this.victoryOverlay.hidden = true;
      this.activeModal = null;
      this.state = 'PLAYING';
      if (this.onRestartAscent) {
        this.onRestartAscent();
      }
    });
    this.btnVictoryTitle.addEventListener('click', () => {
      this.audio.playUiTick();
      this.showTitle();
      if (this.onReturnToTitle) {
        this.onReturnToTitle();
      }
    });
  }
  _updateSliderVisual(t, e, n) {
    const i = Math.max(0, Math.min(100, Math.round(n)));
    t.value = String(i);
    t.style.setProperty('--slider-pct', `${i}%`);
    e.textContent = `${i}%`;
  }
  _syncSettingsUI() {
    const t = this.settingsStore.get('cameraMode');
    const e = t === 'surface-aligned';
    this.optCameraSurface.classList.toggle('is-active', e);
    this.optCameraSurface.setAttribute('aria-checked', e ? 'true' : 'false');
    this.optCameraHorizon.classList.toggle('is-active', !e);
    this.optCameraHorizon.setAttribute('aria-checked', e ? 'false' : 'true');
    this.cameraBadgeEl.textContent = e ? '360°' : 'COMFORT';
    this.cameraCaptionEl.textContent =
      CAMERA_MODE_CAPTIONS[t] || CAMERA_MODE_CAPTIONS['surface-aligned'];
    const n = Math.round(this.settingsStore.get('masterVolume') * 100);
    const i = Math.round(this.settingsStore.get('ambienceVolume') * 100);
    this._updateSliderVisual(this.sliderMaster, this.valMaster, n);
    this._updateSliderVisual(this.sliderAmbience, this.valAmbience, i);
    const a = this.settingsStore.get('graphicsProfile') === 'high';
    this.optGfxHigh.classList.toggle('is-active', a);
    this.optGfxHigh.setAttribute('aria-checked', a ? 'true' : 'false');
    this.optGfxSmooth.classList.toggle('is-active', !a);
    this.optGfxSmooth.setAttribute('aria-checked', a ? 'false' : 'true');
    this.gfxCaptionEl.textContent = a ? 'Full Detail' : 'Performance';
    const c = this.settingsStore.get('touchLayout') === 'standard';
    this.optTouchStandard.classList.toggle('is-active', c);
    this.optTouchStandard.setAttribute('aria-checked', c ? 'true' : 'false');
    this.optTouchLeft.classList.toggle('is-active', !c);
    this.optTouchLeft.setAttribute('aria-checked', c ? 'false' : 'true');
  }
  beginEntryGlide() {
    if (this._titleFadeTimer) {
      clearTimeout(this._titleFadeTimer);
      this._titleFadeTimer = null;
    }
    this.activeModal = null;
    this.settingsOverlay.hidden = true;
    this.controlsOverlay.hidden = true;
    this.pauseOverlay.hidden = true;
    this.victoryOverlay.hidden = true;
    this.state = 'ENTRY_GLIDE';
    this.titleOverlay.classList.add('is-fading-out');
    this._titleFadeTimer = setTimeout(() => {
      if (this.state !== 'TITLE') {
        this.titleOverlay.hidden = true;
        this.titleOverlay.classList.remove('is-fading-out');
      }
      this._titleFadeTimer = null;
    }, 390);
    if (this.onAscend) {
      this.onAscend();
    }
  }
  completeEntryGlide() {
    if (this.state === 'ENTRY_GLIDE') {
      this.state = 'PLAYING';
    }
  }
  handlePauseOrBack() {
    if (this.activeModal) {
      this.audio.playUiTick();
      this.closeModal();
      return;
    }
    if (this.state === 'PLAYING') {
      this.audio.playUiLatch();
      this.pauseGame();
    } else if (this.state === 'PAUSED') {
      this.audio.playUiTick();
      this.resumeFromPause();
    }
  }
  pauseGame() {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.activeModal = null;
      this.settingsOverlay.hidden = true;
      this.controlsOverlay.hidden = true;
      this.pauseOverlay.hidden = false;
      this.audio.setPaused(true);
      if (this.onPauseChange) {
        this.onPauseChange(true);
      }
    }
  }
  resumeFromPause() {
    if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.activeModal = null;
      this.pauseOverlay.hidden = true;
      this.settingsOverlay.hidden = true;
      this.controlsOverlay.hidden = true;
      this.audio.setPaused(false);
      if (this.onPauseChange) {
        this.onPauseChange(false);
      }
    }
  }
  openModal(t, e) {
    this._modalReturnState = e;
    this.activeModal = t;
    if (e === 'TITLE') {
      this.titleOverlay.hidden = true;
    } else if (e === 'PAUSED') {
      this.pauseOverlay.hidden = true;
    }
    this.settingsOverlay.hidden = t !== 'SETTINGS';
    this.controlsOverlay.hidden = t !== 'CONTROLS';
    if (t === 'SETTINGS') {
      this._syncSettingsUI();
    }
  }
  closeModal() {
    this.activeModal = null;
    this.settingsOverlay.hidden = true;
    this.controlsOverlay.hidden = true;
    if (this._modalReturnState === 'TITLE') {
      this.titleOverlay.classList.remove('is-fading-out');
      this.titleOverlay.hidden = false;
    } else if (this._modalReturnState === 'PAUSED') {
      this.pauseOverlay.hidden = false;
    }
  }
  showTitle() {
    if (this._titleFadeTimer) {
      clearTimeout(this._titleFadeTimer);
      this._titleFadeTimer = null;
    }
    this.state = 'TITLE';
    this.activeModal = null;
    this.pauseOverlay.hidden = true;
    this.settingsOverlay.hidden = true;
    this.controlsOverlay.hidden = true;
    this.victoryOverlay.hidden = true;
    this.titleOverlay.classList.remove('is-fading-out');
    this.titleOverlay.hidden = false;
    this.audio.setPaused(false);
  }
  showVictory({ elapsedSec, echoesCollected = 0, totalEchoes = 3, falls = 0 }) {
    this.state = 'VICTORY';
    this.activeModal = null;
    this.pauseOverlay.hidden = true;
    this.settingsOverlay.hidden = true;
    this.controlsOverlay.hidden = true;
    this.titleOverlay.hidden = true;
    const formatted = formatRunTime(elapsedSec);
    const isBest = this.settingsStore.recordAscentTime(elapsedSec);
    const flawless = falls === 0;
    const safeEchoes = Math.max(0, Math.floor(echoesCollected));
    const safeTotal = Math.max(1, Math.floor(totalEchoes));
    this.victoryTimeEl.textContent = formatted;
    this.victorySilkEl.textContent = `${safeEchoes} / ${safeTotal}`;
    this.victoryFallsEl.textContent = String(Math.max(0, Math.floor(falls)));
    this.victoryBadgeBest.hidden = !isBest;
    this.victoryBadgeFlawless.hidden = !flawless;
    this._lastShareText = `SPINDLE — I escaped The Clockmaker's Workbench (${safeEchoes}/${safeTotal} Echoes) in ${formatted}.`;
    this._resetShareButton();
    this.victoryOverlay.hidden = false;
  }
  _resetShareButton() {
    if (this._shareResetTimer) {
      clearTimeout(this._shareResetTimer);
      this._shareResetTimer = null;
    }
    this.victoryShareLabel.textContent = 'SHARE RUN';
    this.btnVictoryShare.classList.remove('is-confirmed');
  }
  async _shareRun() {
    const t = this._lastShareText;
    if (document.body.classList.contains('is-touch') && typeof navigator.share == 'function') {
      try {
        await navigator.share({
          title: "SPINDLE — The Clockmaker's Workbench",
          text: t,
        });
        return;
      } catch (i) {
        if (i && i.name === 'AbortError') {
          return;
        }
      }
    }
    let n = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText == 'function') {
      try {
        await navigator.clipboard.writeText(t);
        n = true;
      } catch {
        n = false;
      }
    }
    if (!n) {
      try {
        const i = document.createElement('textarea');
        i.value = t;
        i.setAttribute('readonly', '');
        i.style.position = 'fixed';
        i.style.opacity = '0';
        i.style.pointerEvents = 'none';
        document.body.appendChild(i);
        i.select();
        n = document.execCommand('copy');
        document.body.removeChild(i);
      } catch {
        n = false;
      }
    }
    this.victoryShareLabel.textContent = n ? 'COPIED TO CLIPBOARD' : 'RUN READY TO SHARE';
    this.btnVictoryShare.classList.add('is-confirmed');
    if (this._shareResetTimer) {
      clearTimeout(this._shareResetTimer);
    }
    this._shareResetTimer = setTimeout(() => {
      this._resetShareButton();
    }, 2400);
  }
}
