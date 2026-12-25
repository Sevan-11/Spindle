import './styles.css';
import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PMREMGenerator,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FocusSystem } from './abilities/FocusSystem.js';
import { GrappleSystem } from './abilities/GrappleSystem.js';
import { SilkSystem } from './abilities/SilkSystem.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { FollowCamera } from './camera/FollowCamera.js';
import { SPAWN_POSITION } from './config/constants.js';
import { ImpactParticles } from './fx/ImpactParticles.js';
import { CollisionWorld } from './physics/CollisionWorld.js';
import { createMaterialPalette } from './render/materials.js';
import { getStorybookMaterials } from './render/watercolorToolkit.js';
import { FocusPounce } from './spider/FocusPounce.js';
import { HeroSpindle } from './spider/HeroSpindle.js';
import { SpiderController } from './spider/SpiderController.js';
import { SettingsStore } from './state/SettingsStore.js';
import { DemoShell } from './ui/DemoShell.js';
import { Hud } from './ui/Hud.js';
import { createDebugHud } from './ui/debugHud.js';
import { MEMORY_QUOTE_DELAY_MS, MEMORY_TOAST_DURATION_MS } from './ui/memoryReveal.js';
import { PuzzleSystem } from './world/PuzzleSystem.js';
import { disposeWorldRoot } from './world/zoneKit.js';
import {
  CAMPAIGN_TOTAL_MEMORIES,
  CAMPAIGN_TOTAL_SPOOLS,
  getZoneMeta,
  resolveInitialZoneFromQuery,
} from './world/zoneRegistry.js';

const params = new URLSearchParams(window.location.search);
const DEBUG_MODE = import.meta.env.DEV || params.get('debug') === '1';
const INITIAL_IS_GYM = import.meta.env.DEV && params.get('gym') === '1';
const INITIAL_ZONE_ID = resolveInitialZoneFromQuery(window.location.search);

function isCompactMobileViewport() {
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarsePointer || Math.min(window.innerWidth, window.innerHeight) <= 768;
}

async function loadWorld(zoneId, scene, collisionWorld, puzzleSystem, renderer) {
  if (INITIAL_IS_GYM) {
    const { buildMechanicsGym } = await import('./world/mechanicsGym.js');
    return buildMechanicsGym(scene, collisionWorld, puzzleSystem);
  }
  const meta = getZoneMeta(zoneId);
  return meta.load(scene, collisionWorld, puzzleSystem, renderer);
}

async function bootstrap() {
  document.body.classList.add('scene-gym');

  const canvas = document.getElementById('game-canvas');
  const respawnOverlay = document.getElementById('respawn-overlay');
  const worldToastEl = document.getElementById('world-toast');
  const worldToastKickerEl = document.getElementById('world-toast-kicker');
  const worldToastTitleEl = document.getElementById('world-toast-title');

  const settingsStore = new SettingsStore();
  const getTargetDpr = () => {
    if (settingsStore.get('graphicsProfile') === 'smooth') return 1;
    return isCompactMobileViewport() ? 1.25 : 1.5;
  };

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getTargetDpr()));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.info.autoReset = false;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();

  const camera = new PerspectiveCamera(
    68,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.12,
    420,
  );
  const renderTarget = new WebGLRenderTarget(
    Math.max(1, window.innerWidth),
    Math.max(1, window.innerHeight),
    { type: HalfFloatType },
  );
  const composer = new EffectComposer(renderer, renderTarget);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new Vector2(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight)),
    0.34,
    0.3,
    1.04,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  let useBloom = settingsStore.get('graphicsProfile') !== 'smooth';

  const palette = createMaterialPalette();
  const collisionWorld = new CollisionWorld();
  const puzzleSystem = new PuzzleSystem(scene, collisionWorld);
  let activeZoneId = INITIAL_ZONE_ID;
  let activeZoneMeta = getZoneMeta(activeZoneId);
  let world = await loadWorld(activeZoneId, scene, collisionWorld, puzzleSystem, renderer);

  if (world && world.spawnPoint) {
    SPAWN_POSITION.copy(world.spawnPoint);
  }
  if (typeof world.setDustDensity === 'function') {
    world.setDustDensity(settingsStore.get('graphicsProfile') === 'smooth' ? 0.5 : 1);
  }

  const hero = new HeroSpindle();
  scene.add(hero.root);
  scene.add(hero.shadowMesh);

  const focusPounce = new FocusPounce(scene, collisionWorld);
  const silkSystem = new SilkSystem(scene, palette, collisionWorld);
  const grappleSystem = new GrappleSystem(scene, palette, collisionWorld);
  const focusSystem = new FocusSystem(scene);
  const spider = new SpiderController(hero, collisionWorld, focusPounce, silkSystem, grappleSystem);
  spider.puzzleSystem = puzzleSystem;

  const applyWorldSpawnForward = () => {
    if (world && world.spawnForward) {
      spider.forward.copy(world.spawnForward).normalize();
      spider.lastCheckpointForward.copy(spider.forward);
      spider._orthogonalizeForward();
      spider._syncRigTransform(1);
    }
  };
  applyWorldSpawnForward();

  const audio = new AudioEngine();
  audio.setMasterVolume(settingsStore.get('masterVolume'));
  audio.setAmbienceVolume(settingsStore.get('ambienceVolume'));

  const followCamera = new FollowCamera(camera, collisionWorld, {
    cameraMode: settingsStore.get('cameraMode'),
  });
  followCamera.setOcclusionRoot(world.root);

  const particles = new ImpactParticles(scene);
  spider.onScuttleStep = (mat) => audio.playScuttleStep(mat);
  spider.onPounceLaunch = () => {
    audio.playPounceLaunch();
    particles.emitBurst(spider.pos, 'stone', 6, 1.8, spider.surfaceNormal);
    followCamera.triggerLaunchPulse(3.8, 0.08);
    followCamera.addTrauma(0.1);
  };
  spider.onLand = (mat, intensity) => {
    audio.playLand(mat, intensity);
    particles.emitBurst(
      spider.pos,
      mat,
      Math.round(6 + intensity * 6),
      2 + intensity * 1.4,
      spider.surfaceNormal,
    );
    const clampedIntensity = Math.max(0, Math.min(1, Number(intensity) || 0));
    followCamera.addTrauma(0.14 + clampedIntensity * 0.24, 0.06 + clampedIntensity * 0.11);
  };
  spider.onNonStickSlip = () => audio.playNonStickSlip();
  spider.onSilkWeave = () => {
    audio.playSilkWeave();
    particles.emitBurst(spider.pos, 'silk', 8, 2.2);
  };
  spider.onSwingLaunch = () => {
    audio.playSwingLaunch();
    particles.emitBurst(spider.pos, 'brass', 6, 3.2, null, 0.3);
    followCamera.triggerLaunchPulse(5.5, 0.14);
    followCamera.addTrauma(0.12);
  };
  spider.onCheckpointActivated = () => audio.playCheckpointChime();

  spider.onRespawnVisual = (kind) => {
    if (respawnOverlay) {
      respawnOverlay.classList.toggle('is-fade', kind === 'fade');
      respawnOverlay.classList.toggle('is-impact', kind === 'impact');
    }
  };
  spider.onCameraReset = (pos, normal, forward) => {
    followCamera.snapToStart(pos, normal, forward);
  };

  let worldToastTimer = null;
  function showWorldToast(kicker, title, isHighlight = false, durationMs = 3000) {
    if (!worldToastEl) return;
    if (worldToastTimer) {
      clearTimeout(worldToastTimer);
      worldToastTimer = null;
    }
    if (worldToastKickerEl) worldToastKickerEl.textContent = kicker;
    if (worldToastTitleEl) worldToastTitleEl.textContent = title;
    worldToastEl.classList.toggle('is-restored', Boolean(isHighlight));
    worldToastEl.classList.remove('is-hidden');
    worldToastTimer = setTimeout(() => {
      worldToastEl.classList.add('is-hidden');
      worldToastTimer = null;
    }, durationMs);
  }
  function hideWorldToast() {
    if (worldToastTimer) {
      clearTimeout(worldToastTimer);
      worldToastTimer = null;
    }
    if (worldToastEl) {
      worldToastEl.classList.add('is-hidden');
    }
  }

  let runElapsedSec = 0;
  let titleElapsedSec = 0;
  let victoryElapsedSec = 0;
  let hudShownAfterGlide = false;
  let demoShell = null;

  const debugHud = DEBUG_MODE
    ? createDebugHud({
        spider,
        grappleSystem,
        renderer,
        scene,
        walkables: world.walkables || [],
        onReset: () => {
          resetSession();
          followCamera.snapToStart(spider.pos, spider.surfaceNormal, spider.forward);
        },
      })
    : null;

  const hud = new Hud({
    canvas,
    spider,
    camera,
    grappleSystem,
    onPounceDown: () => spider.triggerJump(),
    onPounceUp: () => spider.releasePounce(),
    onPounceCancel: () => spider.cancelPounceAim(),
    onTargetedPounceDown: () => spider.beginTargetedPounce(),
    onTargetedPounceUp: () => spider.releaseTargetedPounce(),
    onTargetedPounceCancel: () => spider.cancelTargetedPounce(),
    onSilkTap: () => spider.triggerSilk(),
    onSilkHold: () => silkSystem.cancelOrDissolve(),
    onSwingTap: () => spider.triggerSwing(),
    onSwingDown: () => spider.beginSwing(),
    onSwingUp: () => spider.endSwing(),
    onWebZip: () => spider.triggerWebZip(),
    onFocusToggle: () => {
      const active = focusSystem.toggle(spider.pos);
      hud.setFocusActive(active);
    },
    onOrbitDelta: (dx, dy) => followCamera.orbitBy(dx, dy),
    onToggleMute: () => audio.toggleMute(),
    onPauseTap: () => {
      if (demoShell) demoShell.handlePauseOrBack();
    },
  });

  hud.setMutedState(audio.isMuted);
  hud.setTouchLayout(settingsStore.get('touchLayout'));
  hud.setObjectiveIcon(activeZoneMeta.objectiveIcon);
  hud.setGameplayVisible(false);
  hud.setEnabled(false);
  if (typeof world.getScaleProgress === 'function') {
    const sp = world.getScaleProgress();
    hud.setScaleProgress(sp.seated, sp.required, false);
  }
  hud.setCollectibleCount(puzzleSystem.collectedCount, puzzleSystem.collectibles.length, false);
  let lastHudSeatedWeights = 0;

  puzzleSystem.onCollect = (collected, total, item) => {
    hud.setCollectibleCount(collected, total, collected > 0);
    if (collected > 0 && item) {
      audio.playCheckpointChime();
      particles.emitBurst(spider.pos, 'silk', 10, 2.6);
      if (item.id && typeof settingsStore.markZoneEchoCollected === 'function') {
        settingsStore.markZoneEchoCollected(activeZoneId, item.id);
      }
      if (collected === total && total >= 10) {
        showWorldToast('ALL SPOOLS GATHERED', 'MASTER WEAVER (10 / 10)', true, 3200);
      }
    }
  };
  audio._onMuteSync = (muted) => hud.setMutedState(muted);

  const gameRoot = document.getElementById('game-root');
  const handleResize = () => {
    const width = Math.max(1, gameRoot ? gameRoot.clientWidth : window.innerWidth);
    const height = Math.max(1, gameRoot ? gameRoot.clientHeight : window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, getTargetDpr()));
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloomPass.resolution.set(width, height);
    followCamera.applyViewport(width, height);
  };

  let zoneUnlockedMemories = [];
  function resetSession() {
    hideWorldToast();
    zoneUnlockedMemories = [];
    if (demoShell && typeof demoShell.setPauseMemories === 'function') {
      demoShell.setPauseMemories(zoneUnlockedMemories);
    }
    spider.reset();
    applyWorldSpawnForward();
    puzzleSystem.reset();
    focusSystem.reset();
    if (typeof world.resetProgress === 'function') {
      world.resetProgress();
    }
    lastHudSeatedWeights = 0;
    if (typeof world.getScaleProgress === 'function') {
      const sp = world.getScaleProgress();
      hud.setScaleProgress(sp.seated, sp.required, false);
    }
    hud.setFocusActive(false);
    hud.hideMemoryLine();
    hud.clearInputs();
    runElapsedSec = 0;
    victoryElapsedSec = 0;
    hud.update({
      elevation: spider.pos.y,
      elapsedSec: 0,
      silkCount: silkSystem.activeCount,
      silkReady: silkSystem.isReady,
      swingReady: grappleSystem.isReady,
      focusActive: false,
    });
  }

  let photoMode = false;
  let isSwitchingZone = false;
  const photoModeExitBtn = document.getElementById('photo-mode-exit');

  function setPhotoMode(active) {
    const next = Boolean(active);
    if (photoMode === next) return;
    photoMode = next;
    if (photoModeExitBtn) photoModeExitBtn.hidden = !photoMode;
    if (photoMode) {
      focusPounce.cancel();
      grappleSystem.detach();
      silkSystem.cancelPending();
      hud.clearInputs();
      hud.setGameplayVisible(false);
      hud.setEnabled(false);
      hideWorldToast();
      hud.hideMemoryLine();
    } else if (demoShell && demoShell.state === 'PLAYING' && !demoShell.activeModal) {
      hud.setGameplayVisible(true);
      hud.setEnabled(true);
    }
  }
  if (photoModeExitBtn) {
    photoModeExitBtn.addEventListener('click', () => setPhotoMode(false));
  }
  let photoPointerId = null;
  let photoLastX = 0;
  let photoLastY = 0;
  canvas.addEventListener('pointerdown', (ev) => {
    if (!photoMode) return;
    photoPointerId = ev.pointerId;
    photoLastX = ev.clientX;
    photoLastY = ev.clientY;
  });
  window.addEventListener('pointermove', (ev) => {
    if (!photoMode || ev.pointerId !== photoPointerId) return;
    const dx = ev.clientX - photoLastX;
    const dy = ev.clientY - photoLastY;
    photoLastX = ev.clientX;
    photoLastY = ev.clientY;
    followCamera.orbitBy(-dx * 0.007, dy * 0.0058);
  });
  const endPhotoDrag = (ev) => {
    if (ev.pointerId === photoPointerId) photoPointerId = null;
  };
  window.addEventListener('pointerup', endPhotoDrag);
  window.addEventListener('pointercancel', endPhotoDrag);
  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' && demoShell && demoShell.state === 'PLAYING' && !demoShell.activeModal) {
      ev.preventDefault();
      setPhotoMode(!photoMode);
    } else if (
      ev.code === 'KeyM' &&
      !photoMode &&
      demoShell &&
      demoShell.state === 'PLAYING' &&
      !demoShell.activeModal
    ) {
      ev.preventDefault();
      const latest = zoneUnlockedMemories[zoneUnlockedMemories.length - 1];
      if (latest) {
        hideWorldToast();
        hud.replayMemoryLine(latest, { onShow: () => audio.playUiTick() });
      }
    } else if (ev.code === 'Escape' && photoMode) {
      ev.preventDefault();
      setPhotoMode(false);
    }
  });

  async function switchToZone(nextZoneId, { beginGlide = true, previewOnTitle = false } = {}) {
    if (isSwitchingZone) return;
    isSwitchingZone = true;
    try {
      setPhotoMode(false);
      hideWorldToast();
      hud.hideMemoryLine();
      focusSystem.reset();
      focusPounce.cancel();
      grappleSystem.detach();
      silkSystem.cancelPending();
      followCamera.clearOcclusionFade();
      puzzleSystem.clear();
      collisionWorld.clear();
      if (world && world.root) {
        disposeWorldRoot(world.root, scene, getStorybookMaterials());
      }
      activeZoneId = nextZoneId;
      activeZoneMeta = getZoneMeta(nextZoneId);
      world = await activeZoneMeta.load(scene, collisionWorld, puzzleSystem, renderer);
      followCamera.setOcclusionRoot(world.root);
      if (world && world.spawnPoint) {
        SPAWN_POSITION.copy(world.spawnPoint);
      }
      if (typeof world.setDustDensity === 'function') {
        world.setDustDensity(settingsStore.get('graphicsProfile') === 'smooth' ? 0.5 : 1);
      }
      audio.setZoneAmbience(activeZoneId);
      hud.setObjectiveIcon(activeZoneMeta.objectiveIcon);
      hud.setCollectibleCount(puzzleSystem.collectedCount, puzzleSystem.collectibles.length, false);
      if (demoShell) demoShell.setActiveZoneMeta(activeZoneMeta);
      resetSession();
      followCamera.snapToStart(spider.pos, spider.surfaceNormal, spider.forward);
      if (DEBUG_MODE && window.__SPINDLE__) {
        window.__SPINDLE__.world = world;
      }

      if (previewOnTitle) {
        titleElapsedSec = 0;
        hud.setGameplayVisible(false);
        hud.setEnabled(false);
        if (typeof world.updateTitleCamera === 'function') {
          world.updateTitleCamera(0, followCamera);
        }
      } else if (beginGlide) {
        hudShownAfterGlide = false;
        hud.setGameplayVisible(false);
        hud.setEnabled(false);
        demoShell.beginEntryGlide();
      } else {
        hud.setGameplayVisible(true);
        hud.setEnabled(true);
      }
    } finally {
      isSwitchingZone = false;
    }
  }

  demoShell = new DemoShell({
    settingsStore,
    audio,
    initialZoneId: activeZoneId,
    onAscend: () => {
      audio.setZoneAmbience(activeZoneId);
      resetSession();
      hudShownAfterGlide = false;
      hud.setGameplayVisible(false);
      hud.setEnabled(false);
      followCamera.startEntryGlide(spider.pos, spider.surfaceNormal, spider.forward, {
        cinematicPan: false,
        beaconPos: null,
      });
    },
    onSelectZone: (zoneId) => {
      if (zoneId && zoneId !== activeZoneId) {
        void switchToZone(zoneId, { beginGlide: false, previewOnTitle: true });
      }
    },
    onNextZone: (zoneId) => {
      if (zoneId) {
        void switchToZone(zoneId, { beginGlide: true, previewOnTitle: false });
      }
    },
    onPhotoModeToggle: (enabled) => setPhotoMode(enabled),
    onPauseChange: (paused) => {
      if (paused) {
        setPhotoMode(false);
        hideWorldToast();
        hud.hideMemoryLine();
        focusPounce.cancel();
        grappleSystem.detach();
        silkSystem.cancelPending();
        hud.setEnabled(false);
      } else if (!photoMode) {
        hud.setGameplayVisible(true);
        hud.setEnabled(true);
      }
    },
    onLastCheckpoint: () => {
      spider.respawnAtLastCheckpoint();
      hud.setGameplayVisible(true);
      hud.setEnabled(true);
    },
    onRestartAscent: () => {
      setPhotoMode(false);
      resetSession();
      followCamera.snapToStart(spider.pos, spider.surfaceNormal, spider.forward);
      hud.setGameplayVisible(true);
      hud.setEnabled(true);
    },
    onReturnToTitle: () => {
      setPhotoMode(false);
      resetSession();
      hud.setGameplayVisible(false);
      hud.setEnabled(false);
      titleElapsedSec = 0;
      if (typeof world.updateTitleCamera === 'function') {
        world.updateTitleCamera(0, followCamera);
      } else {
        followCamera.updateTitleOrbit(0);
      }
    },
    onSettingsChange: (key, value) => {
      if (key === 'cameraMode') {
        followCamera.setMode(value);
        hud.setRollComfort(followCamera.rollComfortIntensity);
      } else if (key === 'masterVolume') {
        audio.setMasterVolume(value);
      } else if (key === 'ambienceVolume') {
        audio.setAmbienceVolume(value);
      } else if (key === 'graphicsProfile') {
        useBloom = value !== 'smooth';
        if (typeof world.setDustDensity === 'function') {
          world.setDustDensity(value === 'smooth' ? 0.5 : 1);
        }
        handleResize();
      } else if (key === 'touchLayout') {
        hud.setTouchLayout(value);
      }
    },
  });
  demoShell.setActiveZoneMeta(activeZoneMeta);

  function handleZoneEvents(events) {
    const progressFn =
      typeof world.getObjectiveProgress === 'function'
        ? () => world.getObjectiveProgress()
        : typeof world.getScaleProgress === 'function'
          ? () => world.getScaleProgress()
          : null;
    if (progressFn) {
      const sp = progressFn();
      if (sp.seated !== lastHudSeatedWeights) {
        hud.setScaleProgress(sp.seated, sp.required, sp.seated > lastHudSeatedWeights);
        lastHudSeatedWeights = sp.seated;
      }
    }
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev && typeof ev === 'object' && ev.type === 'story_memory') {
        audio.playCheckpointChime();
        particles.emitBurst(spider.pos, 'brass', 10, 2.8);
        if (typeof settingsStore.markZoneMemoryUnlocked === 'function') {
          settingsStore.markZoneMemoryUnlocked(activeZoneId, `${activeZoneId}_${ev.wingId}`);
        }
        const memoryEntry = {
          wingId: ev.wingId,
          unlockedCount: ev.unlockedCount,
          totalMemories: ev.totalMemories,
          title: ev.title,
          line: ev.line || '',
        };
        if (
          memoryEntry.line &&
          !zoneUnlockedMemories.some((m) => m.wingId === memoryEntry.wingId)
        ) {
          zoneUnlockedMemories.push(memoryEntry);
          if (demoShell && typeof demoShell.setPauseMemories === 'function') {
            demoShell.setPauseMemories(zoneUnlockedMemories);
          }
        }
        // Beat 1: short unlock toast at top
        showWorldToast(
          `MEMORY ${ev.unlockedCount} / ${ev.totalMemories}`,
          `${ev.title} — UNLOCKED`,
          true,
          MEMORY_TOAST_DURATION_MS,
        );
        // Beat 2: full quote card arrives after Beat 1 clears in its own subtitle band
        if (ev.line) {
          hud.showMemoryLine(memoryEntry, {
            delayMs: MEMORY_QUOTE_DELAY_MS,
            onShow: () => audio.playUiTick(),
          });
        }
      } else if (ev === 'weight_1') {
        audio.playCheckpointChime();
        showWorldToast('COUNTERWEIGHT 1 / 3', 'TWO WEIGHTS REMAIN', false, 2800);
      } else if (ev === 'weight_2') {
        audio.playCheckpointChime();
        showWorldToast('COUNTERWEIGHT 2 / 3', 'ONE WEIGHT REMAINS', false, 2800);
      } else if (ev === 'lock_retracted') {
        audio.playCheckpointChime();
        showWorldToast('SCALE BALANCED (3 / 3)', 'CASEMENT LATCH UNLOCKED', true, 3400);
      } else if (ev === 'window_opened') {
        audio.playCheckpointChime();
        showWorldToast('WINDOW OPEN', 'STEP ONTO THE SUNLIT SILL', true, 3400);
      } else if (ev === 'latch_1' || ev === 'latch_2') {
        audio.playWindChime(ev === 'latch_2' ? 1.15 : 1.0);
        showWorldToast(`GARDEN LATCH ${ev.slice(-1)} / 3`, 'KEEP EXPLORING THE TRELLIS', false, 2600);
      } else if (ev === 'gate_opened') {
        audio.playCheckpointChime();
        showWorldToast('MILLPATH GATE OPEN', 'STEP ONTO THE VALLEY PATH', true, 3400);
      } else if (ev === 'wind_chime') {
        audio.playWindChime();
      } else if (ev === 'brake_1' || ev === 'brake_2') {
        audio.playCheckpointChime();
        showWorldToast(`MILL BRAKE ${ev.slice(-1)} / 3`, 'UPDRAFTS GROW STRONGER', false, 2600);
      } else if (ev === 'shutter_opened') {
        audio.playCheckpointChime();
        showWorldToast('SKYWAY OPEN', 'STEP ONTO THE BRIDGE PERCH', true, 3400);
      } else if (ev === 'ring_1' || ev === 'ring_2') {
        audio.playWindChime(ev === 'ring_2' ? 1.25 : 0.9);
        showWorldToast(`ESCAPEMENT RING ${ev.slice(-1)} / 3`, 'THE TOWER STIRS TO LIFE', false, 2800);
      } else if (ev === 'bell_unlocked') {
        audio.playCheckpointChime();
        showWorldToast('ALL RINGS LIT (3 / 3)', 'PULL THE GREAT BELL LEVER', true, 3600);
      } else if (ev === 'noon_restored') {
        audio.playNoonFinale();
        followCamera.triggerLaunchPulse(8.0, 0.2);
        followCamera.addTrauma(0.45, 0.14);
        particles.emitBurst(spider.pos, 'brass', 28, 4.8);
        showWorldToast('XII • NOON RESTORED', 'THE GREAT BELL TOLLS', true, 4200);
      } else if (ev === 'pocket_watch_chime') {
        audio.playUiTick();
        particles.emitBurst(spider.pos, 'brass', 6, 1.8);
      } else if (ev === 'zone_complete' && demoShell && demoShell.state === 'PLAYING') {
        setPhotoMode(false);
        hideWorldToast();
        hud.hideMemoryLine();
        focusPounce.cancel();
        grappleSystem.detach();
        silkSystem.cancelPending();
        hud.setGameplayVisible(false);
        hud.setEnabled(false);
        settingsStore.markTowerCompleted();
        if (activeZoneMeta.nextZoneId) {
          settingsStore.unlockZone(activeZoneMeta.nextZoneId);
          audio.playSummitBell();
        } else {
          settingsStore.markCampaignCompleted();
        }
        demoShell.showVictory({
          elapsedSec: runElapsedSec,
          echoesCollected: puzzleSystem.collectedCount,
          totalEchoes: puzzleSystem.collectibles.length || 10,
          falls: spider.fallCount,
          zoneMeta: activeZoneMeta,
          campaignTotals: {
            spools: settingsStore.getTotalSpoolsCollected(),
            totalSpools: CAMPAIGN_TOTAL_SPOOLS,
            memories: settingsStore.getTotalMemoriesUnlocked(),
            totalMemories: CAMPAIGN_TOTAL_MEMORIES,
          },
        });
      }
    }
  }

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => setTimeout(handleResize, 80));
  if (typeof ResizeObserver !== 'undefined' && gameRoot) {
    new ResizeObserver(handleResize).observe(gameRoot);
  }
  handleResize();
  if (typeof world.updateTitleCamera === 'function') {
    world.updateTitleCamera(0, followCamera);
  } else {
    followCamera.updateTitleOrbit(0);
  }

  // Dev/QA inspection handle (read-only by convention; game logic never depends on this global)
  if (DEBUG_MODE) {
    window.__SPINDLE__ = {
      scene,
      camera,
      renderer,
      spider,
      collisionWorld,
      focusPounce,
      focusSystem,
      puzzleSystem,
      silkSystem,
      grappleSystem,
      followCamera,
      hud,
      debugHud,
      world,
      audio,
      settingsStore,
      demoShell,
      switchToZone,
      setPhotoMode,
      getRunElapsedSec: () => runElapsedSec,
    };
  }

  let lastFrameMs = performance.now();
  function tick(nowMs) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const shellState = demoShell.state;
    const isActivePlay = shellState === 'PLAYING' && !demoShell.activeModal && !photoMode;
    grappleSystem.setCrosshairVisible(isActivePlay);
    if (debugHud) {
      debugHud.setVisible(isActivePlay);
    }

    if (shellState === 'TITLE') {
      titleElapsedSec += dt;
      collisionWorld.stepGears(dt);
      world.update(dt);
      if (typeof world.updateTitleCamera === 'function') {
        world.updateTitleCamera(titleElapsedSec, followCamera);
      } else {
        followCamera.updateTitleOrbit(titleElapsedSec);
      }
      audio.update(dt, { timeScale: 1, focusActive: false, pendulumDist: 99, pendulumSpeed: 0 });
    } else if (shellState === 'ENTRY_GLIDE') {
      collisionWorld.stepGears(dt);
      world.update(dt);
      const glideDone = followCamera.stepEntryGlide(dt);
      if (!hudShownAfterGlide && followCamera._entryElapsed >= 0.7) {
        hudShownAfterGlide = true;
        hud.setGameplayVisible(true);
      }
      audio.update(dt, { timeScale: 1, focusActive: false, pendulumDist: 99, pendulumSpeed: 0 });
      hud.update({
        elevation: spider.pos.y,
        elapsedSec: 0,
        silkCount: silkSystem.activeCount,
        silkReady: silkSystem.isReady,
        swingReady: grappleSystem.isReady,
        focusActive: false,
      });
      if (glideDone) {
        demoShell.completeEntryGlide();
        hud.setGameplayVisible(true);
        hud.setEnabled(true);
        showWorldToast(activeZoneMeta.toastKicker, activeZoneMeta.toastTitle, false, 3000);
      }
    } else if (shellState === 'PLAYING' && photoMode) {
      // Photo Mode freezes simulation timer/physics while keeping subtle ambient motion & free orbit alive
      followCamera.update(dt, spider, false, true);
    } else if (shellState === 'PLAYING') {
      const rawDt = Math.min(dt, 0.05);
      const effectiveScale = Math.min(focusPounce.timeScale, spider.hangtimeTimeScale || 1);
      const scaledDt = rawDt * effectiveScale;
      runElapsedSec += rawDt;

      collisionWorld.stepGears(scaledDt);
      world.update(scaledDt);
      spider.update(rawDt, scaledDt, hud.input, followCamera);
      if (typeof world.applyEnvironmentForces === 'function') {
        world.applyEnvironmentForces(spider, scaledDt);
      }
      if (typeof world.checkBoundary === 'function') {
        world.checkBoundary(spider, grappleSystem);
      }
      puzzleSystem.update(scaledDt, spider.pos, grappleSystem);
      focusSystem.update(scaledDt, spider.pos, puzzleSystem, camera);
      if (typeof world.evaluateProgress === 'function') {
        handleZoneEvents(world.evaluateProgress(spider.pos));
      }
      particles.update(rawDt);
      followCamera.update(rawDt, spider, focusPounce, hud.isOrbiting);
      audio.update(dt, {
        timeScale: focusPounce.timeScale,
        focusActive: focusPounce.isActive,
        pendulumDist: 99,
        pendulumSpeed: 0,
      });
      hud.update({
        elevation: spider.pos.y,
        elapsedSec: runElapsedSec,
        silkCount: silkSystem.activeCount,
        silkReady: silkSystem.isReady,
        swingReady: grappleSystem.isReady,
        focusActive: focusPounce.isActive,
        isSprinting: spider.isSprinting,
        rollComfort: followCamera.rollComfortIntensity,
      });
    } else if (shellState === 'VICTORY') {
      victoryElapsedSec += dt;
      collisionWorld.stepGears(dt);
      world.update(dt);
      followCamera.updateVictoryOrbit(dt, victoryElapsedSec, spider.pos);
      audio.update(dt, { timeScale: 1, focusActive: false, pendulumDist: 99, pendulumSpeed: 0 });
    }

    renderer.info.reset();
    if (useBloom) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
    if (debugHud) {
      debugHud.update();
    }
  }
  requestAnimationFrame(tick);
}

bootstrap();
