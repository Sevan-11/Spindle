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
import { FocusPounce } from './spider/FocusPounce.js';
import { HeroSpindle } from './spider/HeroSpindle.js';
import { SpiderController } from './spider/SpiderController.js';
import { SettingsStore } from './state/SettingsStore.js';
import { DemoShell } from './ui/DemoShell.js';
import { Hud } from './ui/Hud.js';
import { createDebugHud } from './ui/debugHud.js';
import { PuzzleSystem } from './world/PuzzleSystem.js';
import { buildZone1Workbench } from './world/zone1Workbench.js';

const params = new URLSearchParams(window.location.search);
const DEBUG_MODE = import.meta.env.DEV || params.get('debug') === '1';
const ACTIVE_SCENE = import.meta.env.DEV && params.get('gym') === '1' ? 'gym' : 'workbench';

function isCompactMobileViewport() {
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarsePointer || Math.min(window.innerWidth, window.innerHeight) <= 768;
}

async function loadWorld(scene, collisionWorld, puzzleSystem, renderer) {
  if (import.meta.env.DEV && params.get('gym') === '1') {
    const { buildMechanicsGym } = await import('./world/mechanicsGym.js');
    return buildMechanicsGym(scene, collisionWorld, puzzleSystem);
  }
  return buildZone1Workbench(scene, collisionWorld, puzzleSystem, renderer);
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
  const world = await loadWorld(scene, collisionWorld, puzzleSystem, renderer);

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
        settingsStore.markZoneEchoCollected(ACTIVE_SCENE, item.id);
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

  function resetSession() {
    hideWorldToast();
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

  demoShell = new DemoShell({
    settingsStore,
    audio,
    onAscend: () => {
      resetSession();
      hudShownAfterGlide = false;
      hud.setGameplayVisible(false);
      hud.setEnabled(false);
      followCamera.startEntryGlide(spider.pos, spider.surfaceNormal, spider.forward, {
        cinematicPan: false,
        beaconPos: null,
      });
    },
    onPauseChange: (paused) => {
      if (paused) {
        focusPounce.cancel();
        grappleSystem.detach();
        silkSystem.cancelPending();
        hud.setEnabled(false);
      } else {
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
      resetSession();
      followCamera.snapToStart(spider.pos, spider.surfaceNormal, spider.forward);
      hud.setGameplayVisible(true);
      hud.setEnabled(true);
    },
    onReturnToTitle: () => {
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

  function handleZoneEvents(events) {
    if (typeof world.getScaleProgress === 'function') {
      const sp = world.getScaleProgress();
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
        showWorldToast(
          `MEMORY ${ev.unlockedCount} / ${ev.totalMemories}`,
          `${ev.title} — WEIGHT FREED`,
          true,
          3200,
        );
        if (ev.line) {
          hud.showMemoryLine(ev.line);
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
      } else if (ev === 'pocket_watch_chime') {
        audio.playUiTick();
        particles.emitBurst(spider.pos, 'brass', 6, 1.8);
      } else if (ev === 'zone_complete' && demoShell && demoShell.state === 'PLAYING') {
        focusPounce.cancel();
        grappleSystem.detach();
        silkSystem.cancelPending();
        hud.setGameplayVisible(false);
        hud.setEnabled(false);
        settingsStore.markTowerCompleted();
        audio.playSummitBell();
        demoShell.showVictory({
          elapsedSec: runElapsedSec,
          echoesCollected: puzzleSystem.collectedCount,
          totalEchoes: puzzleSystem.collectibles.length || 10,
          falls: spider.fallCount,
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
      getRunElapsedSec: () => runElapsedSec,
    };
  }

  let lastFrameMs = performance.now();
  function tick(nowMs) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const shellState = demoShell.state;
    const isActivePlay = shellState === 'PLAYING' && !demoShell.activeModal;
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
        showWorldToast('ZONE I', "THE CLOCKMAKER'S WORKBENCH", false, 3000);
      }
    } else if (shellState === 'PLAYING') {
      const rawDt = Math.min(dt, 0.05);
      const effectiveScale = Math.min(focusPounce.timeScale, spider.hangtimeTimeScale || 1);
      const scaledDt = rawDt * effectiveScale;
      runElapsedSec += rawDt;

      collisionWorld.stepGears(scaledDt);
      world.update(scaledDt);
      spider.update(rawDt, scaledDt, hud.input, followCamera);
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
