const SETTINGS_STORAGE_KEY = 'spindle_demo_settings_v1';

const DEFAULT_SETTINGS = {
  cameraMode: 'surface-aligned',
  masterVolume: 0.78,
  ambienceVolume: 0.75,
  graphicsProfile: 'high',
  touchLayout: 'standard',
  bestTimeSec: null,
};

function createEmptyProgress() {
  return {
    towerCompleted: false,
    campaignCompleted: false,
    onboardingCompleted: false,
    unlockedZones: ['zone1_workbench'],
    zoneBestTimes: {},
    zoneMemories: {},
    wingsCompleted: [],
    leversPulled: [],
    mainspringsCollected: [],
    sparksCollected: [],
    zoneEchoes: {},
  };
}

function getStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

export class SettingsStore {
  constructor(storage = null) {
    this._storage = storage || getStorage();
    this.data = {
      ...DEFAULT_SETTINGS,
      worldProgress: createEmptyProgress(),
    };
    this._load();
  }

  _load() {
    if (!this._storage) return;
    try {
      const raw = this._storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      if (parsed.cameraMode === 'surface-aligned' || parsed.cameraMode === 'world-horizon') {
        this.data.cameraMode = parsed.cameraMode;
      }
      if (typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)) {
        this.data.masterVolume = Math.max(0, Math.min(1, parsed.masterVolume));
      }
      if (typeof parsed.ambienceVolume === 'number' && Number.isFinite(parsed.ambienceVolume)) {
        this.data.ambienceVolume = Math.max(0, Math.min(1, parsed.ambienceVolume));
      }
      if (parsed.graphicsProfile === 'high' || parsed.graphicsProfile === 'smooth') {
        this.data.graphicsProfile = parsed.graphicsProfile;
      }
      if (parsed.touchLayout === 'standard' || parsed.touchLayout === 'left-handed') {
        this.data.touchLayout = parsed.touchLayout;
      }
      if (
        typeof parsed.bestTimeSec === 'number' &&
        Number.isFinite(parsed.bestTimeSec) &&
        parsed.bestTimeSec > 0
      ) {
        this.data.bestTimeSec = parsed.bestTimeSec;
      }
      if (parsed.worldProgress && typeof parsed.worldProgress === 'object') {
        const wp = parsed.worldProgress;
        const unlocked = Array.isArray(wp.unlockedZones)
          ? wp.unlockedZones.filter((item) => typeof item === 'string')
          : [];
        if (!unlocked.includes('zone1_workbench')) unlocked.unshift('zone1_workbench');
        // Backwards compatibility: players who previously beat Zone 1 get Zone 2 unlocked automatically
        if (wp.towerCompleted && !unlocked.includes('zone2_garden')) {
          unlocked.push('zone2_garden');
        }
        this.data.worldProgress = {
          towerCompleted: Boolean(wp.towerCompleted),
          campaignCompleted: Boolean(wp.campaignCompleted),
          onboardingCompleted: Boolean(wp.onboardingCompleted),
          unlockedZones: unlocked,
          zoneBestTimes:
            wp.zoneBestTimes && typeof wp.zoneBestTimes === 'object' ? { ...wp.zoneBestTimes } : {},
          zoneMemories:
            wp.zoneMemories && typeof wp.zoneMemories === 'object' ? { ...wp.zoneMemories } : {},
          wingsCompleted: Array.isArray(wp.wingsCompleted)
            ? wp.wingsCompleted.filter((item) => typeof item === 'string')
            : [],
          leversPulled: Array.isArray(wp.leversPulled)
            ? wp.leversPulled.filter((item) => typeof item === 'string')
            : [],
          mainspringsCollected: Array.isArray(wp.mainspringsCollected)
            ? wp.mainspringsCollected.filter((item) => typeof item === 'string')
            : [],
          sparksCollected: Array.isArray(wp.sparksCollected)
            ? wp.sparksCollected.filter((item) => typeof item === 'string')
            : [],
          zoneEchoes:
            wp.zoneEchoes && typeof wp.zoneEchoes === 'object' ? { ...wp.zoneEchoes } : {},
        };
      }
    } catch {
      // Ignore malformed persisted settings and fall back to defaults
    }
  }

  _save() {
    if (!this._storage) return;
    try {
      this._storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
    this._save();
  }

  getProgress() {
    return this.data.worldProgress;
  }

  markTowerCompleted() {
    if (!this.data.worldProgress.towerCompleted) {
      this.data.worldProgress.towerCompleted = true;
      this._save();
    }
  }

  markCampaignCompleted() {
    this.data.worldProgress.towerCompleted = true;
    this.data.worldProgress.campaignCompleted = true;
    this._save();
  }

  unlockZone(zoneId) {
    if (!zoneId) return false;
    const list = this.data.worldProgress.unlockedZones;
    if (!list.includes(zoneId)) {
      list.push(zoneId);
      this._save();
      return true;
    }
    return false;
  }

  isZoneUnlocked(zoneId) {
    if (zoneId === 'zone1_workbench') return true;
    return this.data.worldProgress.unlockedZones.includes(zoneId);
  }

  recordZoneTime(zoneId, elapsedSec) {
    if (!zoneId || !Number.isFinite(elapsedSec) || elapsedSec <= 0) return false;
    const map = this.data.worldProgress.zoneBestTimes;
    const current = map[zoneId];
    if (zoneId === 'zone1_workbench') {
      this.recordAscentTime(elapsedSec);
    }
    if (typeof current !== 'number' || elapsedSec < current) {
      map[zoneId] = Number(elapsedSec.toFixed(2));
      this._save();
      return true;
    }
    return false;
  }

  markZoneMemoryUnlocked(zoneId, memoryId) {
    if (!zoneId || !memoryId) return false;
    const map = this.data.worldProgress.zoneMemories;
    const list = Array.isArray(map[zoneId]) ? map[zoneId] : (map[zoneId] = []);
    if (!list.includes(memoryId)) {
      list.push(memoryId);
      this._save();
      return true;
    }
    return false;
  }

  getTotalSpoolsCollected() {
    const map = this.data.worldProgress.zoneEchoes || {};
    const unique = new Set();
    for (const [zoneKey, list] of Object.entries(map)) {
      if (!Array.isArray(list)) continue;
      for (const id of list) {
        if (typeof id === 'string') unique.add(`${zoneKey}:${id}`);
      }
    }
    return unique.size;
  }

  getTotalMemoriesUnlocked() {
    const map = this.data.worldProgress.zoneMemories || {};
    const unique = new Set();
    for (const [zoneKey, list] of Object.entries(map)) {
      if (!Array.isArray(list)) continue;
      for (const id of list) {
        if (typeof id === 'string') unique.add(`${zoneKey}:${id}`);
      }
    }
    return unique.size;
  }

  markOnboardingCompleted() {
    if (!this.data.worldProgress.onboardingCompleted) {
      this.data.worldProgress.onboardingCompleted = true;
      this._save();
    }
  }

  markWingCompleted(wingId) {
    if (!this.data.worldProgress.wingsCompleted.includes(wingId)) {
      this.data.worldProgress.wingsCompleted.push(wingId);
      this._save();
    }
  }

  markLeverPulled(leverId) {
    if (!this.data.worldProgress.leversPulled.includes(leverId)) {
      this.data.worldProgress.leversPulled.push(leverId);
      this._save();
    }
  }

  markMainspringCollected(id) {
    if (!this.data.worldProgress.mainspringsCollected.includes(id)) {
      this.data.worldProgress.mainspringsCollected.push(id);
      this._save();
      return true;
    }
    return false;
  }

  markSparkCollected(id) {
    if (!this.data.worldProgress.sparksCollected.includes(id)) {
      this.data.worldProgress.sparksCollected.push(id);
      this._save();
      return true;
    }
    return false;
  }

  markZoneEchoCollected(zoneKey, echoId) {
    if (!zoneKey || !echoId) return false;
    if (!this.data.worldProgress.zoneEchoes) {
      this.data.worldProgress.zoneEchoes = {};
    }
    const list = Array.isArray(this.data.worldProgress.zoneEchoes[zoneKey])
      ? this.data.worldProgress.zoneEchoes[zoneKey]
      : (this.data.worldProgress.zoneEchoes[zoneKey] = []);
    if (!list.includes(echoId)) {
      list.push(echoId);
      this._save();
      return true;
    }
    return false;
  }

  getZoneEchoes(zoneKey) {
    const map = this.data.worldProgress.zoneEchoes;
    return map && Array.isArray(map[zoneKey]) ? map[zoneKey] : [];
  }

  resetProgress() {
    this.data.worldProgress = createEmptyProgress();
    this._save();
  }

  recordAscentTime(elapsedSec) {
    if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) {
      return false;
    }
    const currentBest = this.data.bestTimeSec;
    if (currentBest === null || elapsedSec < currentBest) {
      this.data.bestTimeSec = Number(elapsedSec.toFixed(2));
      this._save();
      return true;
    }
    return false;
  }
}
