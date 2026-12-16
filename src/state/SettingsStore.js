const SETTINGS_STORAGE_KEY = 'spindle_demo_settings_v1';
const DEFAULT_SETTINGS = {
  cameraMode: 'surface-aligned',
  masterVolume: 0.78,
  ambienceVolume: 0.75,
  graphicsProfile: 'high',
  touchLayout: 'standard',
  bestTimeSec: null,
  worldProgress: {
    towerCompleted: false,
    onboardingCompleted: false,
    wingsCompleted: [],
    leversPulled: [],
    mainspringsCollected: [],
    sparksCollected: [],
    zoneEchoes: {},
  },
};
export class SettingsStore {
  constructor() {
    this.data = {
      ...DEFAULT_SETTINGS,
      worldProgress: {
        towerCompleted: false,
        onboardingCompleted: false,
        wingsCompleted: [],
        leversPulled: [],
        mainspringsCollected: [],
        sparksCollected: [],
        zoneEchoes: {},
      },
    };
    this._load();
  }
  _load() {
    try {
      const t = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!t) {
        return;
      }
      const e = JSON.parse(t);
      if (!e || typeof e != 'object') {
        return;
      }
      if (e.cameraMode === 'surface-aligned' || e.cameraMode === 'world-horizon') {
        this.data.cameraMode = e.cameraMode;
      }
      if (typeof e.masterVolume == 'number' && Number.isFinite(e.masterVolume)) {
        this.data.masterVolume = Math.max(0, Math.min(1, e.masterVolume));
      }
      if (typeof e.ambienceVolume == 'number' && Number.isFinite(e.ambienceVolume)) {
        this.data.ambienceVolume = Math.max(0, Math.min(1, e.ambienceVolume));
      }
      if (e.graphicsProfile === 'high' || e.graphicsProfile === 'smooth') {
        this.data.graphicsProfile = e.graphicsProfile;
      }
      if (e.touchLayout === 'standard' || e.touchLayout === 'left-handed') {
        this.data.touchLayout = e.touchLayout;
      }
      if (typeof e.bestTimeSec == 'number' && Number.isFinite(e.bestTimeSec) && e.bestTimeSec > 0) {
        this.data.bestTimeSec = e.bestTimeSec;
      }
      if (e.worldProgress && typeof e.worldProgress == 'object') {
        this.data.worldProgress = {
          towerCompleted: !!e.worldProgress.towerCompleted,
          onboardingCompleted: !!e.worldProgress.onboardingCompleted,
          wingsCompleted: Array.isArray(e.worldProgress.wingsCompleted)
            ? e.worldProgress.wingsCompleted.filter((n) => typeof n == 'string')
            : [],
          leversPulled: Array.isArray(e.worldProgress.leversPulled)
            ? e.worldProgress.leversPulled.filter((n) => typeof n == 'string')
            : [],
          mainspringsCollected: Array.isArray(e.worldProgress.mainspringsCollected)
            ? e.worldProgress.mainspringsCollected.filter((n) => typeof n == 'string')
            : [],
          sparksCollected: Array.isArray(e.worldProgress.sparksCollected)
            ? e.worldProgress.sparksCollected.filter((n) => typeof n == 'string')
            : [],
          zoneEchoes:
            e.worldProgress.zoneEchoes && typeof e.worldProgress.zoneEchoes === 'object'
              ? { ...e.worldProgress.zoneEchoes }
              : {},
        };
      }
    } catch {}
  }
  _save() {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.data));
    } catch {}
  }
  get(t) {
    return this.data[t];
  }
  set(t, e) {
    this.data[t] = e;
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
  markOnboardingCompleted() {
    if (!this.data.worldProgress.onboardingCompleted) {
      this.data.worldProgress.onboardingCompleted = true;
      this._save();
    }
  }
  markWingCompleted(t) {
    if (!this.data.worldProgress.wingsCompleted.includes(t)) {
      this.data.worldProgress.wingsCompleted.push(t);
      this._save();
    }
  }
  markLeverPulled(t) {
    if (!this.data.worldProgress.leversPulled.includes(t)) {
      this.data.worldProgress.leversPulled.push(t);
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
    if (!this.data.worldProgress.zoneEchoes) this.data.worldProgress.zoneEchoes = {};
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
    this.data.worldProgress = {
      towerCompleted: false,
      onboardingCompleted: false,
      wingsCompleted: [],
      leversPulled: [],
      mainspringsCollected: [],
      sparksCollected: [],
      zoneEchoes: {},
    };
    this._save();
  }
  recordAscentTime(t) {
    if (!Number.isFinite(t) || t <= 0) {
      return false;
    }
    const e = this.data.bestTimeSec;
    return e === null || t < e
      ? ((this.data.bestTimeSec = Number(t.toFixed(2))), this._save(), true)
      : false;
  }
}
