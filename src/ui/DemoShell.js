import { formatRunTime } from './formatTime.js';

const CAMERA_MODE_CAPTIONS = {
  'surface-aligned': 'Aligns smoothly with ledges, walls, and undersides for full 360° crawling.',
  'world-horizon': 'Keeps the workshop upright while climbing vertical or inverted surfaces.',
};

export class DemoShell {
  constructor({
    settingsStore,
    audio,
    initialZoneId = 'zone1_workbench',
    onAscend,
    onSelectZone,
    onNextZone,
    onPhotoModeToggle,
    onPauseChange,
    onLastCheckpoint,
    onRestartAscent,
    onReturnToTitle,
    onSettingsChange,
  }) {
    this.settingsStore = settingsStore;
    this.audio = audio;
    this.selectedZoneId = initialZoneId;
    this.onAscend = onAscend;
    this.onSelectZone = onSelectZone || null;
    this.onNextZone = onNextZone || null;
    this.onPhotoModeToggle = onPhotoModeToggle || null;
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
    this._lastNextZoneId = null;
    this._lastShareText = 'SPINDLE — I completed the Clockmaker’s Journey in 00:00.0.';

    this._cacheElements();
    this._syncSettingsUI();
    this.syncZoneSelector(this.selectedZoneId);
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
    this.zoneChips = Array.from(document.querySelectorAll('#zone-select-strip .zone-chip'));

    this.pauseKickerEl = document.getElementById('pause-kicker');
    this.pauseMemoriesEl = document.getElementById('pause-memories');
    this.pauseMemoriesListEl = document.getElementById('pause-memories-list');
    this.btnPauseResume = document.getElementById('btn-pause-resume');
    this.btnPauseCheckpoint = document.getElementById('btn-pause-checkpoint');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseRestartLabel = document.getElementById('btn-pause-restart-label');
    this.btnPausePhoto = document.getElementById('btn-pause-photo');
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

    this.victoryCrestNumeral = document.getElementById('victory-crest-numeral');
    this.victoryKickerEl = document.getElementById('victory-kicker');
    this.victoryHeadingEl = document.getElementById('victory-heading');
    this.victoryTimeEl = document.getElementById('victory-stat-time');
    this.victorySilkEl = document.getElementById('victory-stat-silk');
    this.victoryFallsEl = document.getElementById('victory-stat-falls');
    this.victoryBadgeBest = document.getElementById('victory-badge-best');
    this.victoryBadgeSpools = document.getElementById('victory-badge-spools');
    this.victoryBadgeFlawless = document.getElementById('victory-badge-flawless');
    this.victoryCampaignRow = document.getElementById('victory-campaign-row');
    this.victoryCampaignSpools = document.getElementById('victory-campaign-spools');
    this.victoryCampaignMemories = document.getElementById('victory-campaign-memories');
    this.btnVictoryNext = document.getElementById('btn-victory-next');
    this.victoryNextLabel = document.getElementById('victory-next-label');
    this.btnVictoryShare = document.getElementById('btn-victory-share');
    this.victoryShareLabel = document.getElementById('victory-share-label');
    this.btnVictoryAgain = document.getElementById('btn-victory-again');
    this.btnVictoryTitle = document.getElementById('btn-victory-title');
  }

  syncZoneSelector(activeZoneId = this.selectedZoneId) {
    this.selectedZoneId = activeZoneId;
    for (const chip of this.zoneChips) {
      const zId = chip.getAttribute('data-zone-id');
      chip.classList.toggle('is-selected', zId === activeZoneId);
    }
  }

  setActiveZoneMeta(meta) {
    if (!meta) return;
    if (this.pauseKickerEl) {
      this.pauseKickerEl.textContent = `ZONE ${meta.numeral} • ${meta.shortTitle}`;
    }
    if (this.btnPauseRestartLabel) {
      this.btnPauseRestartLabel.textContent = meta.restartLabel || 'RESTART ZONE';
    }
    this.syncZoneSelector(meta.id);
  }

  _bindEvents() {
    for (const chip of this.zoneChips) {
      chip.addEventListener('click', () => {
        const zId = chip.getAttribute('data-zone-id');
        if (!zId || this.state !== 'TITLE') return;
        this.audio.unlock();
        this.audio.playUiTick();
        this.syncZoneSelector(zId);
        if (this.onSelectZone) {
          this.onSelectZone(zId);
        }
      });
    }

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
    if (this.btnPausePhoto) {
      this.btnPausePhoto.addEventListener('click', () => {
        this.audio.playUiTick();
        this.resumeFromPause();
        if (this.onPhotoModeToggle) {
          this.onPhotoModeToggle(true);
        }
      });
    }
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

    if (this.btnVictoryNext) {
      this.btnVictoryNext.addEventListener('click', () => {
        if (!this._lastNextZoneId) return;
        this.audio.playAscendSwell();
        this.victoryOverlay.hidden = true;
        this.activeModal = null;
        if (this.onNextZone) {
          this.onNextZone(this._lastNextZoneId);
        }
      });
    }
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

  showVictory({
    elapsedSec,
    echoesCollected = 0,
    totalEchoes = 10,
    falls = 0,
    zoneMeta = null,
    campaignTotals = null,
  }) {
    this.state = 'VICTORY';
    this.activeModal = null;
    this.pauseOverlay.hidden = true;
    this.settingsOverlay.hidden = true;
    this.controlsOverlay.hidden = true;
    this.titleOverlay.hidden = true;

    const formatted = formatRunTime(elapsedSec);
    const zId = zoneMeta ? zoneMeta.id : 'zone1_workbench';
    const isBest =
      typeof this.settingsStore.recordZoneTime === 'function'
        ? this.settingsStore.recordZoneTime(zId, elapsedSec)
        : this.settingsStore.recordAscentTime(elapsedSec);
    const isFlawless = falls === 0;
    const safeSpools = Math.max(0, Math.floor(echoesCollected));
    const safeTotal = Math.max(1, Math.floor(totalEchoes));

    if (this.victoryCrestNumeral) {
      this.victoryCrestNumeral.textContent = zoneMeta ? zoneMeta.numeral : 'I';
    }
    if (this.victoryKickerEl) {
      this.victoryKickerEl.textContent = zoneMeta
        ? zoneMeta.victoryKicker
        : 'ZONE I COMPLETE • THE WORKBENCH';
    }
    if (this.victoryHeadingEl) {
      this.victoryHeadingEl.textContent = zoneMeta ? zoneMeta.victoryTitle : 'BEYOND THE CASEMENT';
    }
    this.victoryTimeEl.textContent = formatted;
    this.victorySilkEl.textContent = `${safeSpools} / ${safeTotal}`;
    this.victoryFallsEl.textContent = String(Math.max(0, Math.floor(falls)));
    this.victoryBadgeBest.hidden = !isBest;
    if (this.victoryBadgeSpools) {
      this.victoryBadgeSpools.hidden = safeSpools < safeTotal;
    }
    this.victoryBadgeFlawless.hidden = !isFlawless;

    this._lastNextZoneId = zoneMeta ? zoneMeta.nextZoneId : null;
    if (this.btnVictoryNext) {
      if (this._lastNextZoneId && zoneMeta?.nextZoneLabel) {
        this.btnVictoryNext.hidden = false;
        if (this.victoryNextLabel) {
          this.victoryNextLabel.textContent = `CONTINUE • ${zoneMeta.nextZoneLabel}`;
        }
      } else {
        this.btnVictoryNext.hidden = true;
      }
    }

    if (this.victoryCampaignRow) {
      if (campaignTotals && !this._lastNextZoneId) {
        this.victoryCampaignRow.hidden = false;
        if (this.victoryCampaignSpools) {
          this.victoryCampaignSpools.textContent = `TOTAL SPOOLS: ${campaignTotals.spools} / ${campaignTotals.totalSpools}`;
        }
        if (this.victoryCampaignMemories) {
          this.victoryCampaignMemories.textContent = `MEMORIES: ${campaignTotals.memories} / ${campaignTotals.totalMemories}`;
        }
      } else {
        this.victoryCampaignRow.hidden = true;
      }
    }

    const zoneLabel = zoneMeta ? zoneMeta.title : "The Clockmaker's Workbench";
    this._lastShareText = this._lastNextZoneId
      ? `SPINDLE — I cleared ${zoneLabel} (${safeSpools}/${safeTotal} Golden Spools) in ${formatted}.`
      : `SPINDLE — Noon Restored! Completed all 4 zones (${campaignTotals ? campaignTotals.spools : safeSpools}/40 Spools) in ${formatted}.`;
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

  setPauseMemories(memories = []) {
    if (!this.pauseMemoriesEl || !this.pauseMemoriesListEl) return;
    const list = Array.isArray(memories) ? memories.filter((m) => m && m.line) : [];
    this.pauseMemoriesListEl.textContent = '';
    if (list.length === 0) {
      this.pauseMemoriesEl.hidden = true;
      return;
    }
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const item = document.createElement('li');
      item.className = 'pause-memories__item';

      const label = document.createElement('span');
      label.className = 'pause-memories__label';
      const numPart =
        Number.isFinite(m.unlockedCount) && Number.isFinite(m.totalMemories)
          ? `MEMORY ${m.unlockedCount}/${m.totalMemories}`
          : `MEMORY ${i + 1}`;
      label.textContent = m.title ? `${numPart} · ${m.title}` : numPart;

      const quote = document.createElement('p');
      quote.className = 'pause-memories__quote';
      quote.textContent = m.line;

      item.appendChild(label);
      item.appendChild(quote);
      this.pauseMemoriesListEl.appendChild(item);
    }
    this.pauseMemoriesEl.hidden = false;
  }
}
