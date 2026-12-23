import { formatRunTime } from './formatTime.js';

const CAMERA_MODE_CAPTIONS = {
  'surface-aligned': 'Aligns smoothly with ledges, walls, and undersides for full 360° crawling.',
  'world-horizon': 'Keeps the workshop upright while climbing vertical or inverted surfaces.',
};

export class DemoShell {
  constructor({
    settingsStore,
    audio,
    onAscend,
    onPauseChange,
    onLastCheckpoint,
    onRestartAscent,
    onReturnToTitle,
    onSettingsChange,
  }) {
    this.settingsStore = settingsStore;
    this.audio = audio;
    this.onAscend = onAscend;
    this.onPauseChange = onPauseChange;
    this.onLastCheckpoint = onLastCheckpoint;
    this.onRestartAscent = onRestartAscent;
    this.onReturnToTitle = onReturnToTitle;
    this.onSettingsChange = onSettingsChange;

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
    this.victoryBadgeSpools = document.getElementById('victory-badge-spools');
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

    const selectCameraMode = (mode) => {
      this.audio.unlock();
      this.audio.playUiLatch();
      this.settingsStore.set('cameraMode', mode);
      this._syncSettingsUI();
      if (this.onSettingsChange) {
        this.onSettingsChange('cameraMode', mode);
      }
    };
    this.optCameraSurface.addEventListener('click', () => selectCameraMode('surface-aligned'));
    this.optCameraHorizon.addEventListener('click', () => selectCameraMode('world-horizon'));

    this.sliderMaster.addEventListener('input', () => {
      const pct = Number(this.sliderMaster.value);
      const level = Math.max(0, Math.min(1, pct / 100));
      this.settingsStore.set('masterVolume', level);
      this._updateSliderVisual(this.sliderMaster, this.valMaster, pct);
      if (level > 0 && this.audio.isMuted) {
        this.audio.setMuted(false);
      }
      if (this.onSettingsChange) {
        this.onSettingsChange('masterVolume', level);
      }
    });

    this.sliderAmbience.addEventListener('input', () => {
      const pct = Number(this.sliderAmbience.value);
      const level = Math.max(0, Math.min(1, pct / 100));
      this.settingsStore.set('ambienceVolume', level);
      this._updateSliderVisual(this.sliderAmbience, this.valAmbience, pct);
      if (this.onSettingsChange) {
        this.onSettingsChange('ambienceVolume', level);
      }
    });

    const selectGraphicsProfile = (profile) => {
      this.audio.unlock();
      this.audio.playUiLatch();
      this.settingsStore.set('graphicsProfile', profile);
      this._syncSettingsUI();
      if (this.onSettingsChange) {
        this.onSettingsChange('graphicsProfile', profile);
      }
    };
    this.optGfxHigh.addEventListener('click', () => selectGraphicsProfile('high'));
    this.optGfxSmooth.addEventListener('click', () => selectGraphicsProfile('smooth'));

    const selectTouchLayout = (layout) => {
      this.audio.unlock();
      this.audio.playUiLatch();
      this.settingsStore.set('touchLayout', layout);
      this._syncSettingsUI();
      if (this.onSettingsChange) {
        this.onSettingsChange('touchLayout', layout);
      }
    };
    this.optTouchStandard.addEventListener('click', () => selectTouchLayout('standard'));
    this.optTouchLeft.addEventListener('click', () => selectTouchLayout('left-handed'));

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

  _updateSliderVisual(sliderEl, valueEl, pct) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    sliderEl.value = String(clamped);
    sliderEl.style.setProperty('--slider-pct', `${clamped}%`);
    valueEl.textContent = `${clamped}%`;
  }

  _syncSettingsUI() {
    const cameraMode = this.settingsStore.get('cameraMode');
    const isSurfaceAligned = cameraMode === 'surface-aligned';
    this.optCameraSurface.classList.toggle('is-active', isSurfaceAligned);
    this.optCameraSurface.setAttribute('aria-checked', isSurfaceAligned ? 'true' : 'false');
    this.optCameraHorizon.classList.toggle('is-active', !isSurfaceAligned);
    this.optCameraHorizon.setAttribute('aria-checked', isSurfaceAligned ? 'false' : 'true');
    this.cameraBadgeEl.textContent = isSurfaceAligned ? '360°' : 'COMFORT';
    this.cameraCaptionEl.textContent =
      CAMERA_MODE_CAPTIONS[cameraMode] || CAMERA_MODE_CAPTIONS['surface-aligned'];

    const masterPct = Math.round(this.settingsStore.get('masterVolume') * 100);
    const ambiencePct = Math.round(this.settingsStore.get('ambienceVolume') * 100);
    this._updateSliderVisual(this.sliderMaster, this.valMaster, masterPct);
    this._updateSliderVisual(this.sliderAmbience, this.valAmbience, ambiencePct);

    const isHighGfx = this.settingsStore.get('graphicsProfile') === 'high';
    this.optGfxHigh.classList.toggle('is-active', isHighGfx);
    this.optGfxHigh.setAttribute('aria-checked', isHighGfx ? 'true' : 'false');
    this.optGfxSmooth.classList.toggle('is-active', !isHighGfx);
    this.optGfxSmooth.setAttribute('aria-checked', isHighGfx ? 'false' : 'true');
    this.gfxCaptionEl.textContent = isHighGfx ? 'Full Detail' : 'Performance';

    const isStandardTouch = this.settingsStore.get('touchLayout') === 'standard';
    this.optTouchStandard.classList.toggle('is-active', isStandardTouch);
    this.optTouchStandard.setAttribute('aria-checked', isStandardTouch ? 'true' : 'false');
    this.optTouchLeft.classList.toggle('is-active', !isStandardTouch);
    this.optTouchLeft.setAttribute('aria-checked', isStandardTouch ? 'false' : 'true');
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
    if (this.state !== 'PLAYING') return;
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

  resumeFromPause() {
    if (this.state !== 'PAUSED') return;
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

  openModal(modalName, returnState) {
    this._modalReturnState = returnState;
    this.activeModal = modalName;
    if (returnState === 'TITLE') {
      this.titleOverlay.hidden = true;
    } else if (returnState === 'PAUSED') {
      this.pauseOverlay.hidden = true;
    }
    this.settingsOverlay.hidden = modalName !== 'SETTINGS';
    this.controlsOverlay.hidden = modalName !== 'CONTROLS';
    if (modalName === 'SETTINGS') {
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

  showVictory({ elapsedSec, echoesCollected = 0, totalEchoes = 10, falls = 0 }) {
    this.state = 'VICTORY';
    this.activeModal = null;
    this.pauseOverlay.hidden = true;
    this.settingsOverlay.hidden = true;
    this.controlsOverlay.hidden = true;
    this.titleOverlay.hidden = true;

    const formatted = formatRunTime(elapsedSec);
    const isBest = this.settingsStore.recordAscentTime(elapsedSec);
    const isFlawless = falls === 0;
    const safeSpools = Math.max(0, Math.floor(echoesCollected));
    const safeTotal = Math.max(1, Math.floor(totalEchoes));

    this.victoryTimeEl.textContent = formatted;
    this.victorySilkEl.textContent = `${safeSpools} / ${safeTotal}`;
    this.victoryFallsEl.textContent = String(Math.max(0, Math.floor(falls)));
    this.victoryBadgeBest.hidden = !isBest;
    if (this.victoryBadgeSpools) {
      this.victoryBadgeSpools.hidden = safeSpools < safeTotal;
    }
    this.victoryBadgeFlawless.hidden = !isFlawless;
    this._lastShareText = `SPINDLE — I escaped The Clockmaker's Workbench (${safeSpools}/${safeTotal} Golden Spools) in ${formatted}.`;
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
    const shareText = this._lastShareText;
    if (document.body.classList.contains('is-touch') && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: "SPINDLE — The Clockmaker's Workbench",
          text: shareText,
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(shareText);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const tempInput = document.createElement('textarea');
        tempInput.value = shareText;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        tempInput.style.pointerEvents = 'none';
        document.body.appendChild(tempInput);
        tempInput.select();
        copied = document.execCommand('copy');
        document.body.removeChild(tempInput);
      } catch {
        copied = false;
      }
    }

    this.victoryShareLabel.textContent = copied ? 'COPIED TO CLIPBOARD' : 'RUN READY TO SHARE';
    this.btnVictoryShare.classList.add('is-confirmed');
    if (this._shareResetTimer) {
      clearTimeout(this._shareResetTimer);
    }
    this._shareResetTimer = setTimeout(() => {
      this._resetShareButton();
    }, 2400);
  }
}
